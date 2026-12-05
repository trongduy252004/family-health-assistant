/**
 * AI Agent trong màn chat: hiểu yêu cầu bằng lời ("tôi vừa đo huyết áp 130/85", "nhắc bố uống thuốc 8h sáng mỗi ngày")
 * rồi tự thực hiện thao tác tương ứng trong app bằng Gemini function calling.
 *
 * Không có đường đi riêng vào cơ sở dữ liệu: mỗi thao tác gọi lại đúng controller mà màn hình dùng,
 * nên toàn bộ kiểm tra dữ liệu và phân quyền theo vai trò (Trưởng nhóm / Phó nhóm / Thành viên) được giữ nguyên.
 * Agent không có công cụ xoá dữ liệu.
 */
import { Type } from '@google/genai';
import { pool } from '../config/db';
import { callGemini } from './ai.service';
import { vnDatesInText } from '../utils/vnDate';
import { addVitalSign } from '../controllers/vitalSign.controller';
import { createReminder } from '../controllers/reminder.controller';
import { addMedicalExpense } from '../controllers/expense.controller';
import { createMedicalRecord } from '../controllers/medicalRecord.controller';
import { recordVaccineShot } from '../controllers/vaccine.controller';
import { assignRole, checkMemberOperationPermission, createDependentProfile } from '../controllers/family.controller';

export interface AgentAction {
  tool: string;
  ok: boolean;
  message: string;
  /** Tab trong app để người dùng mở xem kết quả */
  screen?: 'VitalsTab' | 'RemindersTab' | 'RecordsTab' | 'HomeTab' | 'VaccineSchedule';
  memberId?: string;
}

export interface AgentResult {
  answer: string;
  intent: 'agent_action';
  isAiGenerated: true;
  actions: AgentAction[];
  sources: string[];
}

type MemberRow = {
  member_id: string;
  family_id: string;
  user_id: string | null;
  display_name: string;
  role: string;
  is_dependent: boolean;
  relationship: string | null;
};

const ACTION_PATTERN =
  /(thêm|ghi|lưu|cập nhật|nhập|tạo|đặt|nhắc|hẹn|đo được|vừa đo|mới đo|đo lúc|đã tiêm|vừa tiêm|tiêm xong|chi phí|tốn|mất \d|\d+\s*(k|nghìn|ngàn|triệu|đồng|vnđ)\b|hết \d|trả \d|mua thuốc hết|phân quyền|chỉ định|làm phó nhóm|hồ sơ phụ thuộc|(huyết áp|đường huyết|nhịp tim|nhiệt độ|spo2|cân nặng|chiều cao)[^0-9?]{0,25}\d|\d{2,3}\s*\/\s*\d{2,3})/i;

/** Chỉ gọi agent khi câu nói có dấu hiệu yêu cầu thao tác, câu hỏi thông thường đi thẳng tới trợ lý tư vấn. */
const EXPLICIT_ACTION =
  /(thêm|ghi|lưu|cập nhật|nhập|tạo|đặt lịch|nhắc|hẹn|đánh dấu|vừa đo|mới đo|đo được|đo lúc|đo sáng|đo tối|(^|\s)đo\s|đã tiêm|vừa tiêm|tiêm xong|tốn|mất \d|hết \d|trả \d|\d+\s*(k|nghìn|ngàn|triệu|đồng|vnđ)\b|phân quyền|chỉ định)/i;
const QUESTION_ONLY =
  /(có (cao|thấp|sao|ổn|nguy hiểm|bình thường|bị)[^?]*không|là (gì|sao|bao nhiêu)|(như )?thế nào|có nên|nên làm gì|bao nhiêu là|\?\s*$)/i;

export const looksLikeAgentRequest = (q: string): boolean => {
  if (!ACTION_PATTERN.test(q)) return false;
  // "Huyết áp 128/82 có cao không?" là câu hỏi, không phải yêu cầu ghi
  if (QUESTION_ONLY.test(q) && !EXPLICIT_ACTION.test(q)) return false;
  return true;
};

/** Tách "130/85" trong câu nói khi model chỉ trả về một nửa chỉ số huyết áp. */
const parseBp = (text: string): { sys: number; dia: number } | null => {
  const m = String(text || '').match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (!m) return null;
  const sys = Number(m[1]);
  const dia = Number(m[2]);
  return sys > dia && sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160 ? { sys, dia } : null;
};

const ROLE_VI: Record<string, string> = { owner: 'Trưởng nhóm', deputy: 'Phó nhóm', caregiver: 'Phó nhóm', member: 'Thành viên' };

const vnNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'long',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}`, weekday: get('weekday') };
};

/** "2026-12-05T07:30" (giờ Việt Nam) → ISO có múi giờ. */
const toVnIso = (s?: string): string | undefined => {
  if (!s) return undefined;
  const v = String(s).trim();
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(v)) return v;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${v}T${vnNow().time}:00+07:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v)) return `${v.length === 16 ? `${v}:00` : v}+07:00`;
  return v;
};

// ---------------------------------------------------------------------------
// Gọi controller có sẵn bằng req/res giả để dùng lại kiểm tra dữ liệu và phân quyền
// ---------------------------------------------------------------------------
const runController = (
  fn: (req: any, res: any) => Promise<void> | void,
  userId: string,
  body: Record<string, unknown>,
  params: Record<string, string> = {}
): Promise<{ status: number; data: any }> =>
  new Promise((resolve) => {
    let statusCode = 200;
    const req: any = { user: { userId }, body, params, query: {}, headers: {} };
    const res: any = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(data: any) {
        resolve({ status: statusCode, data });
        return res;
      },
      send(data: any) {
        resolve({ status: statusCode, data });
        return res;
      },
    };
    Promise.resolve(fn(req, res))
      .then(() => resolve({ status: statusCode, data: {} }))
      .catch((e) => resolve({ status: 500, data: { message: (e as Error).message } }));
  });

// ---------------------------------------------------------------------------
// Khai báo công cụ cho Gemini
// ---------------------------------------------------------------------------
const S = (description: string) => ({ type: Type.STRING, description });
const N = (description: string) => ({ type: Type.NUMBER, description });
const MEMBER_ID = S('member_id của thành viên trong DANH SÁCH THÀNH VIÊN. Bỏ trống nếu là hồ sơ đang chọn.');

const TOOL_DECLS: Record<string, any> = {
  add_vital_sign: {
    name: 'add_vital_sign',
    description: 'Ghi một lần đo chỉ số sinh hiệu. Chỉ điền các chỉ số người dùng thật sự nêu.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        member_id: MEMBER_ID,
        blood_pressure: S('Huyết áp dạng "tâm thu/tâm trương", ví dụ "130/85"'),
        systolic_bp: N('Huyết áp tâm thu, mmHg'),
        diastolic_bp: N('Huyết áp tâm trương, mmHg'),
        heart_rate: N('Nhịp tim, lần/phút'),
        blood_glucose: N('Đường huyết, mmol/L (nếu người dùng nói mg/dL thì chia 18)'),
        glucose_state: S('fasting (lúc đói), after_meal (sau ăn) hoặc random'),
        temperature: N('Nhiệt độ, °C'),
        spo2: N('SpO2, %'),
        weight: N('Cân nặng, kg'),
        height: N('Chiều cao, cm'),
        measured_at: S('Thời điểm đo dạng YYYY-MM-DDTHH:mm giờ Việt Nam; bỏ trống nếu là vừa đo'),
        notes: S('Ghi chú ngắn'),
      },
    },
  },
  create_reminder: {
    name: 'create_reminder',
    description: 'Tạo lịch nhắc (uống thuốc, tái khám, xét nghiệm, đo chỉ số, mua thuốc...).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        member_id: MEMBER_ID,
        reminder_type: S('medication | lab_test | appointment | checkup | vital_check | vaccination | buy_medicine | other'),
        title: S('Tiêu đề ngắn, ví dụ "Uống Amlodipin 5mg"'),
        frequency_type: S('none (một lần) | daily | weekly | monthly | custom'),
        reminder_times: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Các giờ nhắc dạng HH:mm' },
        start_date: S('YYYY-MM-DD, mặc định hôm nay'),
        end_date: S('YYYY-MM-DD, nếu có'),
        custom_days: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: 'Với custom: thứ trong tuần, 0 = Chủ nhật ... 6 = Thứ bảy' },
        notes: S('Ghi chú'),
      },
      required: ['title', 'reminder_type', 'frequency_type', 'reminder_times'],
    },
  },
  add_medical_expense: {
    name: 'add_medical_expense',
    description: 'Ghi một khoản chi phí y tế.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        member_id: MEMBER_ID,
        category: S('Khám bệnh | Mua thuốc | Xét nghiệm | Khác'),
        amount: N('Số tiền VND (ví dụ "200k" = 200000)'),
        expense_date: S('YYYY-MM-DD, mặc định hôm nay'),
        notes: S('Ghi chú'),
      },
      required: ['amount'],
    },
  },
  create_medical_record: {
    name: 'create_medical_record',
    description: 'Thêm một lần khám bệnh vào hồ sơ bệnh án. Cần nơi khám và lý do khám; nếu thiếu thì hỏi lại người dùng, không tự bịa.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        member_id: MEMBER_ID,
        medical_facility: S('Nơi khám'),
        record_type: S('new_exam | re_exam | periodic_exam | lab_test | inpatient'),
        reason_for_visit: S('Lý do khám'),
        examination_date: S('YYYY-MM-DD, không được ở tương lai'),
        department: S('Khoa khám'),
        doctor_name: S('Tên bác sĩ'),
        preliminary_diagnosis: S('Chẩn đoán'),
        doctor_conclusion: S('Kết luận hoặc dặn dò của bác sĩ'),
        follow_up_date: S('Ngày tái khám YYYY-MM-DD'),
      },
      required: ['medical_facility', 'reason_for_visit'],
    },
  },
  record_vaccination: {
    name: 'record_vaccination',
    description: 'Đánh dấu đã tiêm một mũi vắc xin trong sổ tiêm chủng của thành viên.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        member_id: MEMBER_ID,
        vaccine_or_disease: S('Tên vắc xin hoặc bệnh phòng ngừa, ví dụ "cúm", "viêm gan B", "Vaxigrip"'),
        administered_date: S('YYYY-MM-DD, mặc định hôm nay'),
        location: S('Nơi tiêm'),
      },
      required: ['vaccine_or_disease'],
    },
  },
  create_dependent_profile: {
    name: 'create_dependent_profile',
    description: 'Tạo hồ sơ người phụ thuộc (trẻ nhỏ, người lớn tuổi không dùng app) trong nhóm gia đình.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        display_name: S('Họ tên'),
        relationship: S('Mối quan hệ với người dùng, ví dụ "Con", "Bà nội"'),
        date_of_birth: S('YYYY-MM-DD nếu biết'),
      },
      required: ['display_name'],
    },
  },
  assign_role: {
    name: 'assign_role',
    description: 'Chỉ định một thành viên có tài khoản làm Phó nhóm hoặc đưa về Thành viên. Chỉ Trưởng nhóm được dùng.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        member_id: S('member_id của thành viên cần đổi vai trò'),
        new_role: S('deputy hoặc member'),
      },
      required: ['member_id', 'new_role'],
    },
  },
};

const TOOL_LABEL: Record<string, string> = {
  add_vital_sign: 'Ghi sinh hiệu',
  create_reminder: 'Tạo lịch nhắc',
  add_medical_expense: 'Ghi chi phí',
  create_medical_record: 'Thêm bệnh án',
  record_vaccination: 'Ghi nhận mũi tiêm',
  create_dependent_profile: 'Tạo hồ sơ phụ thuộc',
  assign_role: 'Phân quyền',
};

const SCREEN: Record<string, AgentAction['screen']> = {
  add_vital_sign: 'VitalsTab',
  create_reminder: 'RemindersTab',
  add_medical_expense: 'HomeTab',
  create_medical_record: 'RecordsTab',
  record_vaccination: 'VaccineSchedule',
  create_dependent_profile: undefined,
  assign_role: undefined,
};

/** Công cụ theo vai trò: chỉ Trưởng nhóm thấy công cụ phân quyền. */
const toolsForRole = (role: string | null) =>
  Object.keys(TOOL_DECLS).filter((name) => {
    if (name === 'assign_role') return role === 'owner';
    if (name === 'create_dependent_profile') return Boolean(role);
    return true;
  });

const fmtNum = (n: unknown) => Number(n).toLocaleString('vi-VN');

// ---------------------------------------------------------------------------
// Thực thi từng lời gọi công cụ
// ---------------------------------------------------------------------------
const executeTool = async (
  name: string,
  args: Record<string, any>,
  ctx: {
    userId: string;
    members: MemberRow[];
    defaultMemberId?: string;
    familyId?: string;
    role: string | null;
    today: string;
    question: string;
  }
): Promise<AgentAction> => {
  const label = TOOL_LABEL[name] || name;
  const fail = (message: string, memberId?: string): AgentAction => ({ tool: name, ok: false, message: `${label}: ${message}`, memberId });

  if (!toolsForRole(ctx.role).includes(name)) {
    return fail(name === 'assign_role' ? 'chỉ Trưởng nhóm mới được phân quyền thành viên.' : 'bạn chưa thuộc nhóm gia đình nào.');
  }

  const pickMember = (id?: string) => {
    const want = String(id || ctx.defaultMemberId || '');
    return ctx.members.find((m) => m.member_id === want) || ctx.members.find((m) => m.user_id === ctx.userId);
  };

  // Công cụ thao tác trên hồ sơ một thành viên: kiểm tra quyền trước để báo lỗi rõ ràng
  const memberScoped = ['add_vital_sign', 'create_reminder', 'add_medical_expense', 'create_medical_record', 'record_vaccination'];
  let member: MemberRow | undefined;
  if (memberScoped.includes(name)) {
    member = pickMember(args.member_id);
    if (!member) return fail('không xác định được thành viên cần cập nhật.');
    const perm = await checkMemberOperationPermission(ctx.userId, member.member_id);
    if (!perm.allowed) return fail(perm.reason || `bạn không có quyền cập nhật hồ sơ của ${member.display_name}.`, member.member_id);
  }
  const who = member ? (member.user_id === ctx.userId ? 'bạn' : member.display_name) : '';

  const finish = (r: { status: number; data: any }, okText: string): AgentAction =>
    r.status >= 200 && r.status < 300
      ? { tool: name, ok: true, message: okText, screen: SCREEN[name], memberId: member?.member_id }
      : fail(r.data?.message || 'không thực hiện được.', member?.member_id);

  switch (name) {
    case 'add_vital_sign': {
      // Model nhẹ đôi khi bỏ mất một nửa huyết áp: lấy lại từ chuỗi "130/85" hoặc từ câu nói gốc
      const bp = parseBp(args.blood_pressure) || ((args.systolic_bp || args.diastolic_bp) && parseBp(ctx.question)) || null;
      if (bp && (!args.systolic_bp || !args.diastolic_bp || Number(args.systolic_bp) === bp.sys)) {
        args.systolic_bp = bp.sys;
        args.diastolic_bp = bp.dia;
      } else if (!args.systolic_bp && !args.diastolic_bp && !args.blood_pressure && /huyết áp/i.test(ctx.question)) {
        const q = parseBp(ctx.question);
        if (q) {
          args.systolic_bp = q.sys;
          args.diastolic_bp = q.dia;
        }
      }
      if (Boolean(args.systolic_bp) !== Boolean(args.diastolic_bp)) {
        return fail('cần đủ cả hai số huyết áp, ví dụ 130/85.', member!.member_id);
      }
      const body = {
        familyMemberId: member!.member_id,
        systolicBp: args.systolic_bp,
        diastolicBp: args.diastolic_bp,
        heartRate: args.heart_rate,
        bloodGlucose: args.blood_glucose,
        glucoseState: args.glucose_state,
        temperature: args.temperature,
        spO2: args.spo2,
        weight: args.weight,
        height: args.height,
        notes: args.notes || 'Ghi qua trợ lý AI',
        measuredAt: toVnIso(args.measured_at),
      };
      const parts: string[] = [];
      if (args.systolic_bp && args.diastolic_bp) parts.push(`huyết áp ${args.systolic_bp}/${args.diastolic_bp} mmHg`);
      if (args.heart_rate) parts.push(`nhịp tim ${args.heart_rate} lần/phút`);
      if (args.blood_glucose) parts.push(`đường huyết ${args.blood_glucose} mmol/L`);
      if (args.temperature) parts.push(`nhiệt độ ${args.temperature} °C`);
      if (args.spo2) parts.push(`SpO2 ${args.spo2}%`);
      if (args.weight) parts.push(`cân nặng ${args.weight} kg`);
      if (args.height) parts.push(`chiều cao ${args.height} cm`);
      if (!parts.length) return fail('chưa có chỉ số nào để ghi.', member!.member_id);
      return finish(await runController(addVitalSign, ctx.userId, body), `Đã ghi sinh hiệu cho ${who}: ${parts.join(', ')}.`);
    }
    case 'create_reminder': {
      const times: string[] = (Array.isArray(args.reminder_times) ? args.reminder_times : [])
        .map((t: string) => String(t).trim())
        .filter((t: string) => /^\d{1,2}:\d{2}$/.test(t))
        .map((t: string) => t.padStart(5, '0'));
      if (!times.length) return fail('cần ít nhất một giờ nhắc.', member!.member_id);
      const body = {
        familyMemberId: member!.member_id,
        reminderType: args.reminder_type || 'other',
        title: args.title,
        notes: args.notes,
        frequencyType: args.frequency_type || 'daily',
        reminderTimes: times,
        startDate: args.start_date || ctx.today,
        endDate: args.end_date,
        customDays: args.custom_days,
      };
      const freq: Record<string, string> = { none: 'một lần', daily: 'hằng ngày', weekly: 'hằng tuần', monthly: 'hằng tháng', custom: 'theo ngày đã chọn' };
      return finish(
        await runController(createReminder, ctx.userId, body),
        `Đã tạo lịch nhắc "${args.title}" cho ${who} lúc ${times.join(', ')} (${freq[body.frequencyType] || body.frequencyType}).`
      );
    }
    case 'add_medical_expense': {
      const amount = Math.round(Number(args.amount));
      if (!(amount > 0)) return fail('số tiền không hợp lệ.', member!.member_id);
      const body = {
        familyMemberId: member!.member_id,
        category: args.category || 'Khác',
        amount,
        expenseDate: args.expense_date || ctx.today,
        notes: args.notes,
      };
      return finish(
        await runController(addMedicalExpense, ctx.userId, body),
        `Đã ghi chi phí ${body.category.toLowerCase()} ${fmtNum(amount)} đ cho ${who}.`
      );
    }
    case 'create_medical_record': {
      const body = {
        familyMemberId: member!.member_id,
        medicalFacility: args.medical_facility,
        recordType: args.record_type || 'new_exam',
        reasonForVisit: args.reason_for_visit,
        examinationDate: args.examination_date || ctx.today,
        department: args.department,
        doctorName: args.doctor_name,
        preliminaryDiagnosis: args.preliminary_diagnosis,
        doctorConclusion: args.doctor_conclusion,
        followUpDate: args.follow_up_date,
      };
      return finish(
        await runController(createMedicalRecord, ctx.userId, body),
        `Đã thêm lần khám tại ${args.medical_facility} cho ${who}.`
      );
    }
    case 'record_vaccination': {
      const term = `%${String(args.vaccine_or_disease || '').trim()}%`;
      const shot = await pool.query(
        `SELECT id, vaccine_name, disease_prevented, dose_order FROM vaccine_schedules
         WHERE family_member_id = $1 AND status NOT IN ('completed', 'skipped')
           AND (vaccine_name ILIKE $2 OR disease_prevented ILIKE $2)
         ORDER BY dose_order ASC NULLS LAST, scheduled_date ASC NULLS LAST LIMIT 1`,
        [member!.member_id, term]
      );
      if (!shot.rows.length) {
        return fail(`không tìm thấy mũi "${args.vaccine_or_disease}" chưa tiêm trong sổ tiêm chủng của ${who}.`, member!.member_id);
      }
      const row = shot.rows[0];
      const r = await runController(
        recordVaccineShot,
        ctx.userId,
        { status: 'completed', administeredDate: args.administered_date || ctx.today, administeredLocation: args.location },
        { id: row.id }
      );
      return finish(r, `Đã ghi nhận ${who} tiêm ${row.vaccine_name || row.disease_prevented}${row.dose_order ? ` mũi ${row.dose_order}` : ''}.`);
    }
    case 'create_dependent_profile': {
      if (!ctx.familyId) return fail('bạn chưa thuộc nhóm gia đình nào.');
      const body = {
        familyId: ctx.familyId,
        displayName: args.display_name,
        relationship: args.relationship,
        dateOfBirth: args.date_of_birth,
      };
      return finish(await runController(createDependentProfile, ctx.userId, body), `Đã tạo hồ sơ người phụ thuộc ${args.display_name}.`);
    }
    case 'assign_role': {
      const target = ctx.members.find((m) => m.member_id === String(args.member_id));
      if (!target) return fail('không tìm thấy thành viên cần đổi vai trò.');
      const body = { familyId: ctx.familyId, targetMemberId: target.member_id, newRole: args.new_role };
      return finish(
        await runController(assignRole, ctx.userId, body),
        `Đã chuyển ${target.display_name} thành ${args.new_role === 'deputy' ? 'Phó nhóm' : 'Thành viên'}.`
      );
    }
    default:
      return fail('thao tác không được hỗ trợ.');
  }
};

// ---------------------------------------------------------------------------
// Điểm vào: trả về null nếu không phải yêu cầu thao tác (để trợ lý tư vấn xử lý như cũ)
// ---------------------------------------------------------------------------
export const runHealthAgent = async ({
  userId,
  question,
  familyMemberId,
}: {
  userId: string;
  question: string;
  familyMemberId?: string;
}): Promise<AgentResult | null> => {
  if (!process.env.GEMINI_API_KEY || !looksLikeAgentRequest(question)) return null;

  // Nhóm gia đình và vai trò của người dùng
  const meRes = await pool.query(
    `SELECT id, family_id, role FROM family_members WHERE user_id = $1 AND family_id IS NOT NULL ORDER BY joined_at ASC LIMIT 1`,
    [userId]
  );
  const me = meRes.rows[0];
  const familyId: string | undefined = me?.family_id;
  const role: string | null = me ? (me.role === 'caregiver' ? 'deputy' : me.role) : null;

  let members: MemberRow[] = [];
  if (familyId) {
    const r = await pool.query(
      `SELECT fm.id AS member_id, fm.family_id, fm.user_id, COALESCE(fm.display_name, u.full_name) AS display_name,
              fm.role, fm.is_dependent, fm.relationship
       FROM family_members fm LEFT JOIN users u ON u.id = fm.user_id
       WHERE fm.family_id = $1 ORDER BY fm.joined_at ASC`,
      [familyId]
    );
    members = r.rows;
  } else {
    const r = await pool.query(
      `SELECT fm.id AS member_id, fm.family_id, fm.user_id, COALESCE(fm.display_name, u.full_name) AS display_name,
              fm.role, fm.is_dependent, fm.relationship
       FROM family_members fm LEFT JOIN users u ON u.id = fm.user_id WHERE fm.user_id = $1 LIMIT 1`,
      [userId]
    );
    members = r.rows;
  }
  if (!members.length) return null;

  const defaultMemberId =
    (familyMemberId && members.find((m) => m.member_id === familyMemberId)?.member_id) ||
    members.find((m) => m.user_id === userId)?.member_id;
  const selected = members.find((m) => m.member_id === defaultMemberId);
  const now = vnNow();
  const allowedTools = toolsForRole(role);

  // Yêu cầu phân quyền từ người không phải Trưởng nhóm: trả lời rõ ràng, không gọi model
  if (role !== 'owner' && /(phân quyền|làm phó nhóm|lên phó nhóm|chỉ định .*phó nhóm|hạ .*thành viên|đổi vai trò)/i.test(question)) {
    const answer = `⚠️ Chỉ Trưởng nhóm mới được phân quyền thành viên. Vai trò của bạn trong nhóm là ${role ? ROLE_VI[role] : 'chưa thuộc nhóm gia đình'}, bạn có thể nhờ Trưởng nhóm thực hiện.`;
    await saveTurn(userId, question, answer);
    return {
      answer,
      intent: 'agent_action',
      isAiGenerated: true,
      actions: [{ tool: 'assign_role', ok: false, message: 'Phân quyền: chỉ Trưởng nhóm mới được thực hiện.' }],
      sources: ['Trợ lý thao tác'],
    };
  }

  const memberLines = members
    .map((m) => {
      const r = m.is_dependent ? 'Phụ thuộc' : ROLE_VI[m.role] || 'Thành viên';
      const self = m.user_id === userId ? ', là NGƯỜI ĐANG CHAT' : '';
      return `- member_id=${m.member_id}: ${m.display_name} (${r}${m.relationship ? `, ${m.relationship}` : ''}${self})`;
    })
    .join('\n');

  const systemInstruction = `Bạn là trợ lý thao tác của ứng dụng quản lý sức khoẻ gia đình. Hôm nay là ${now.date} (${now.weekday}), bây giờ ${now.time} giờ Việt Nam.
Vai trò của người đang chat trong nhóm: ${role ? ROLE_VI[role] : 'chưa thuộc nhóm gia đình'}.
Quyền theo vai trò: Trưởng nhóm cập nhật được hồ sơ mọi thành viên và phân quyền; Phó nhóm cập nhật được hồ sơ của mình, người phụ thuộc và thành viên được giao quản lý; Thành viên chỉ cập nhật hồ sơ của mình và người phụ thuộc mình quản lý. Hệ thống sẽ tự kiểm tra quyền khi thực hiện.
DANH SÁCH THÀNH VIÊN:
${memberLines}
Hồ sơ đang chọn trên màn hình: ${selected ? `${selected.display_name} (member_id=${selected.member_id})` : 'không có'}.

Quy tắc:
0. Chỉ thực hiện yêu cầu trong TIN NHẮN CUỐI CÙNG của người dùng. Các tin nhắn trước chỉ là ngữ cảnh, thao tác trong đó đã được thực hiện rồi, tuyệt đối không gọi lại.
1. Khi người dùng kể một số đo của bản thân hoặc người thân ("tôi đo được 130/85", "bố sáng nay đường huyết 7.2") hoặc yêu cầu thêm/ghi/tạo/nhắc/đánh dấu, hãy gọi công cụ phù hợp. Có thể gọi nhiều công cụ cùng lúc. Huyết áp luôn điền vào blood_pressure dạng "tâm thu/tâm trương".
2. "Tôi/mình/em" là NGƯỜI ĐANG CHAT. Người thân được nhắc theo tên hoặc mối quan hệ thì đối chiếu với DANH SÁCH THÀNH VIÊN để lấy member_id. Không nhắc ai thì dùng hồ sơ đang chọn.
3. Thiếu thông tin bắt buộc hoặc không chắc là ai thì KHÔNG gọi công cụ, hãy hỏi lại ngắn gọn bằng tiếng Việt.
4. Không bao giờ bịa số liệu. Không có công cụ xoá; nếu người dùng muốn xoá hãy hướng dẫn họ thao tác trong app.
5. Nếu yêu cầu vượt quá quyền của vai trò hoặc không có công cụ phù hợp, trả lời ngắn gọn lý do bằng tiếng Việt, không trả NO_ACTION.
6. Nếu người dùng chỉ hỏi kiến thức hoặc xin lời khuyên mà không yêu cầu lưu gì, trả lời đúng một từ: NO_ACTION.`;

  // Vài lượt chat gần nhất để hiểu câu nối tiếp ("ừ, nhắc lúc 8h nhé")
  let history: any[] = [];
  try {
    const h = await pool.query(
      `SELECT role, content FROM ai_conversations WHERE user_id = $1 ORDER BY created_at DESC LIMIT 6`,
      [userId]
    );
    history = h.rows
      .reverse()
      .map((m: any) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0, 800) }] }));
  } catch {}

  const response: any = await callGemini([...history, { role: 'user', parts: [{ text: question }] }], {
    systemInstruction,
    temperature: 0.1,
    tools: [{ functionDeclarations: allowedTools.map((n) => TOOL_DECLS[n]) }],
  });

  const calls: { name: string; args: Record<string, any> }[] = (response?.functionCalls || []).map((c: any) => ({
    name: c.name,
    args: c.args || {},
  }));
  const modelText = String(response?.text || '').trim();

  if (!calls.length) {
    // Không có thao tác: nếu model đang hỏi lại thông tin thì trả lời luôn, còn lại để trợ lý tư vấn xử lý
    if (!modelText || /NO_ACTION/i.test(modelText)) return null;
    const answer = vnDatesInText(modelText);
    await saveTurn(userId, question, answer);
    return { answer, intent: 'agent_action', isAiGenerated: true, actions: [], sources: ['Trợ lý thao tác'] };
  }

  const actions: AgentAction[] = [];
  for (const c of calls.slice(0, 5)) {
    try {
      actions.push(
        await executeTool(c.name, c.args, { userId, members, defaultMemberId, familyId, role, today: now.date, question })
      );
    } catch (e) {
      actions.push({ tool: c.name, ok: false, message: `${TOOL_LABEL[c.name] || c.name}: ${(e as Error).message}` });
    }
  }

  const lines = actions.map((a) => `${a.ok ? '✅' : '⚠️'} ${a.message}`);
  // Nhắc nhẹ khi chỉ số vừa ghi vượt ngưỡng
  const vital = calls.find((c) => c.name === 'add_vital_sign')?.args;
  if (vital && actions.some((a) => a.tool === 'add_vital_sign' && a.ok)) {
    if (Number(vital.systolic_bp) >= 140 || Number(vital.diastolic_bp) >= 90)
      lines.push('\nHuyết áp đang ở mức cao, nên nghỉ ngơi và đo lại sau 5 phút. Nếu từ 180/120 mmHg trở lên hoặc kèm đau ngực, khó thở, hãy đi khám ngay.');
    if (Number(vital.spo2) > 0 && Number(vital.spo2) < 94) lines.push('\nSpO2 dưới 94% là thấp, nếu kèm khó thở hãy đến cơ sở y tế.');
    if (Number(vital.temperature) >= 39) lines.push('\nSốt cao từ 39 °C, hãy hạ sốt và theo dõi sát, đi khám nếu không đỡ.');
  }
  const answer = vnDatesInText(lines.join('\n'));
  await saveTurn(userId, question, answer);
  return { answer, intent: 'agent_action', isAiGenerated: true, actions, sources: ['Trợ lý thao tác'] };
};

const saveTurn = async (userId: string, question: string, answer: string) => {
  try {
    await pool.query(
      `INSERT INTO ai_conversations (user_id, role, content, intent, created_at)
       VALUES ($1, 'user', $2, 'agent_action', clock_timestamp()),
              ($1, 'assistant', $3, 'agent_action', clock_timestamp() + INTERVAL '1 millisecond')`,
      [userId, question.slice(0, 2000), answer.slice(0, 2000)]
    );
  } catch {}
};
