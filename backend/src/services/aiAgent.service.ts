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
import jwt from 'jsonwebtoken';
import { addVitalSign, updateVitalSign, deleteVitalSign } from '../controllers/vitalSign.controller';
import { createReminder, updateReminder, deleteReminder } from '../controllers/reminder.controller';
import { addMedicalExpense, deleteMedicalExpense } from '../controllers/expense.controller';
import { createMedicalRecord, updateMedicalRecord, deleteMedicalRecord } from '../controllers/medicalRecord.controller';
import { recordVaccineShot } from '../controllers/vaccine.controller';
import { assignRole, checkMemberOperationPermission, createDependentProfile } from '../controllers/family.controller';

export interface AgentAction {
  tool: string;
  ok: boolean;
  message: string;
  /** Tab trong app để người dùng mở xem kết quả */
  screen?: 'VitalsTab' | 'RemindersTab' | 'RecordsTab' | 'HomeTab' | 'VaccineSchedule';
  memberId?: string;
  /** Thao tác xoá chờ người dùng bấm xác nhận trong chat */
  pending?: boolean;
  confirmToken?: string;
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
  /(xem (lại )?(chi tiết|bệnh án|đơn thuốc|lần khám)|chi tiết (lần khám|bệnh án)|sửa|chỉnh|đổi|xoá|xóa|huỷ|hủy|tạm dừng|dừng nhắc|tắt nhắc|bật lại|liệt kê|danh sách|thêm|ghi|lưu|cập nhật|nhập|tạo|đặt|nhắc|hẹn|đo được|vừa đo|mới đo|đo lúc|đã tiêm|vừa tiêm|tiêm xong|chi phí|tốn|mất \d|\d+\s*(k|nghìn|ngàn|triệu|đồng|vnđ)\b|hết \d|trả \d|mua thuốc hết|phân quyền|chỉ định|làm phó nhóm|hồ sơ phụ thuộc|(huyết áp|đường huyết|nhịp tim|nhiệt độ|spo2|cân nặng|chiều cao)[^0-9?]{0,25}\d|\d{2,3}\s*\/\s*\d{2,3})/i;

/** Chỉ gọi agent khi câu nói có dấu hiệu yêu cầu thao tác, câu hỏi thông thường đi thẳng tới trợ lý tư vấn. */
const EXPLICIT_ACTION =
  /(xem (lại )?(chi tiết|bệnh án|đơn thuốc|lần khám)|chi tiết (lần khám|bệnh án)|sửa|chỉnh|đổi|xoá|xóa|huỷ|hủy|tạm dừng|dừng nhắc|tắt nhắc|bật lại|liệt kê|danh sách|thêm|ghi|lưu|cập nhật|nhập|tạo|đặt lịch|nhắc|hẹn|đánh dấu|vừa đo|mới đo|đo được|đo lúc|đo sáng|đo tối|(^|\s)đo\s|đã tiêm|vừa tiêm|tiêm xong|tốn|mất \d|hết \d|trả \d|\d+\s*(k|nghìn|ngàn|triệu|đồng|vnđ)\b|phân quyền|chỉ định)/i;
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
const MEDICATION_LIST = (description: string) => ({
  type: Type.ARRAY,
  description,
  items: {
    type: Type.OBJECT,
    properties: {
      name: S('Tên thuốc kèm hàm lượng, ví dụ "Omeprazole 20mg"'),
      dosage: S('Liều mỗi lần, ví dụ "1 viên"'),
      times: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Buổi uống: sáng | trưa | tối' },
      instructions: S('before_meal (trước ăn) | after_meal (sau ăn) | with_meal (trong bữa ăn)'),
      days: N('Số ngày dùng nếu biết'),
      quantity: S('Tổng số lượng kê, ví dụ "28 viên"'),
      usage: S('Cách dùng ghi trong đơn'),
    },
    required: ['name'],
  },
});
const LAB_LIST = {
  type: Type.ARRAY,
  description: 'Chỉ số xét nghiệm (nếu người dùng cung cấp)',
  items: {
    type: Type.OBJECT,
    properties: {
      test_name: S('Tên chỉ số, ví dụ "Glucose"'),
      value: S('Giá trị'),
      unit: S('Đơn vị'),
      reference_range: S('Khoảng tham chiếu, ví dụ "3.9-6.4"'),
    },
    required: ['test_name', 'value'],
  },
};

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
        medications: MEDICATION_LIST('Đơn thuốc bác sĩ kê trong lần khám này'),
        lab_results: LAB_LIST,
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
  find_items: {
    name: 'find_items',
    description:
      'Tìm dữ liệu đã lưu để xem hoặc để lấy id trước khi sửa, xoá. Luôn gọi công cụ này trước update_* hoặc delete_item nếu chưa biết id.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: S('vital (sinh hiệu) | reminder (lịch nhắc) | expense (chi phí) | record (bệnh án)'),
        member_id: MEMBER_ID,
        keyword: S('Từ khoá lọc theo tiêu đề, tên thuốc, nơi khám, ghi chú (không bắt buộc)'),
        from_date: S('YYYY-MM-DD (không bắt buộc)'),
        to_date: S('YYYY-MM-DD (không bắt buộc)'),
        limit: N('Số dòng tối đa, mặc định 8'),
      },
      required: ['kind'],
    },
  },
  view_medical_record: {
    name: 'view_medical_record',
    description: 'Xem chi tiết đầy đủ một lần khám (id lấy từ find_items kind=record): chẩn đoán, kết luận, đơn thuốc, chỉ số xét nghiệm, chi phí, ngày tái khám.',
    parameters: {
      type: Type.OBJECT,
      properties: { id: S('id bệnh án') },
      required: ['id'],
    },
  },
  update_vital_sign: {
    name: 'update_vital_sign',
    description: 'Sửa một lần đo sinh hiệu đã lưu (id lấy từ find_items). Chỉ điền các giá trị cần đổi.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: S('id lần đo'),
        blood_pressure: S('Huyết áp mới dạng "tâm thu/tâm trương"'),
        heart_rate: N('Nhịp tim mới'),
        blood_glucose: N('Đường huyết mới, mmol/L'),
        temperature: N('Nhiệt độ mới'),
        spo2: N('SpO2 mới'),
        weight: N('Cân nặng mới'),
        height: N('Chiều cao mới'),
        measured_at: S('Thời điểm đo mới YYYY-MM-DDTHH:mm'),
        notes: S('Ghi chú mới'),
      },
      required: ['id'],
    },
  },
  update_reminder: {
    name: 'update_reminder',
    description: 'Sửa lịch nhắc đã lưu: đổi giờ, tiêu đề, tần suất, ngày; tạm dừng (is_active=false) hoặc bật lại (is_active=true).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: S('id lịch nhắc'),
        title: S('Tiêu đề mới'),
        reminder_times: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Giờ nhắc mới dạng HH:mm' },
        frequency_type: S('none | daily | weekly | monthly | custom'),
        start_date: S('YYYY-MM-DD'),
        end_date: S('YYYY-MM-DD'),
        notes: S('Ghi chú mới'),
        is_active: { type: Type.BOOLEAN, description: 'false để tạm dừng, true để bật lại' },
      },
      required: ['id'],
    },
  },
  update_medical_expense: {
    name: 'update_medical_expense',
    description: 'Sửa một khoản chi phí đã lưu.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: S('id khoản chi'),
        amount: N('Số tiền mới, VND'),
        category: S('Khám bệnh | Mua thuốc | Xét nghiệm | Khác'),
        expense_date: S('YYYY-MM-DD'),
        notes: S('Ghi chú mới'),
      },
      required: ['id'],
    },
  },
  update_medical_record: {
    name: 'update_medical_record',
    description: 'Sửa thông tin một lần khám đã lưu, kể cả thêm hoặc bớt thuốc trong đơn. Chỉ điền các trường cần đổi.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: S('id bệnh án'),
        record_type: S('new_exam | re_exam | periodic_exam | lab_test | inpatient'),
        add_medications: MEDICATION_LIST('Thuốc cần thêm vào đơn (thuốc cùng tên sẽ được thay bằng thông tin mới)'),
        remove_medications: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Tên các thuốc cần bỏ khỏi đơn' },
        medical_facility: S('Nơi khám'),
        reason_for_visit: S('Lý do khám'),
        examination_date: S('YYYY-MM-DD'),
        department: S('Khoa'),
        doctor_name: S('Bác sĩ'),
        preliminary_diagnosis: S('Chẩn đoán'),
        doctor_conclusion: S('Kết luận'),
        follow_up_date: S('Ngày tái khám YYYY-MM-DD'),
      },
      required: ['id'],
    },
  },
  delete_item: {
    name: 'delete_item',
    description: 'Yêu cầu xoá một mục đã lưu. Hệ thống sẽ hỏi người dùng xác nhận trước khi xoá thật.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: S('vital | reminder | expense | record'),
        id: S('id mục cần xoá (lấy từ find_items)'),
      },
      required: ['kind', 'id'],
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
  find_items: 'Tìm dữ liệu',
  view_medical_record: 'Xem bệnh án',
  update_vital_sign: 'Sửa sinh hiệu',
  update_reminder: 'Sửa lịch nhắc',
  update_medical_expense: 'Sửa chi phí',
  update_medical_record: 'Sửa bệnh án',
  delete_item: 'Xoá dữ liệu',
};

const SCREEN: Record<string, AgentAction['screen']> = {
  add_vital_sign: 'VitalsTab',
  create_reminder: 'RemindersTab',
  add_medical_expense: 'HomeTab',
  create_medical_record: 'RecordsTab',
  record_vaccination: 'VaccineSchedule',
  create_dependent_profile: undefined,
  assign_role: undefined,
  update_vital_sign: 'VitalsTab',
  update_reminder: 'RemindersTab',
  update_medical_expense: 'HomeTab',
  update_medical_record: 'RecordsTab',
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
// Xem, sửa, xoá dữ liệu đã lưu
// ---------------------------------------------------------------------------
type ItemKind = 'vital' | 'reminder' | 'expense' | 'record';
const KIND_TABLE: Record<ItemKind, string> = {
  vital: 'vital_signs',
  reminder: 'reminders',
  expense: 'medical_expenses',
  record: 'medical_records',
};
const KIND_VI: Record<ItemKind, string> = { vital: 'lần đo sinh hiệu', reminder: 'lịch nhắc', expense: 'khoản chi phí', record: 'lần khám' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AGENT_CONFIRM_SECRET = () => `${process.env.JWT_SECRET || 'family_health_secret_key_2026_jwt'}:agent-confirm`;

const vnDateTime = (v: any, withTime = true) => {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
  }).format(d);
};

/** Mô tả ngắn một dòng dữ liệu để hiện cho người dùng và cho model. */
const describeItem = (kind: ItemKind, r: any): string => {
  if (kind === 'vital') {
    const parts: string[] = [];
    if (r.systolic_bp && r.diastolic_bp) parts.push(`huyết áp ${r.systolic_bp}/${r.diastolic_bp}`);
    if (r.heart_rate) parts.push(`nhịp tim ${r.heart_rate}`);
    if (r.blood_glucose) parts.push(`đường huyết ${Number(r.blood_glucose)}`);
    if (r.temperature) parts.push(`nhiệt độ ${Number(r.temperature)}`);
    if (r.spo2) parts.push(`SpO2 ${r.spo2}%`);
    if (r.weight) parts.push(`cân nặng ${Number(r.weight)} kg`);
    if (r.height) parts.push(`chiều cao ${Number(r.height)} cm`);
    if (r.custom_vital_name) parts.push(`${r.custom_vital_name} ${r.custom_vital_value || ''}`.trim());
    return `${parts.join(', ') || 'lần đo'} lúc ${vnDateTime(r.measured_at)}`;
  }
  if (kind === 'reminder') {
    const times = Array.isArray(r.reminder_times) ? r.reminder_times.map((t: string) => String(t).slice(0, 5)).join(', ') : '';
    const freq: Record<string, string> = { none: 'một lần', daily: 'hằng ngày', weekly: 'hằng tuần', monthly: 'hằng tháng', custom: 'theo ngày chọn' };
    const until = r.end_date && r.frequency_type !== 'none' ? `, đến hết ngày ${vnDateTime(r.end_date, false)}` : '';
    return `"${r.title}" lúc ${times || '—'} (${freq[r.frequency_type] || r.frequency_type}${until}${r.is_active === false ? ', đang tạm dừng' : ''})`;
  }
  if (kind === 'expense') {
    return `${r.category || 'Chi phí'} ${fmtNum(r.total_amount)} đ ngày ${vnDateTime(r.expense_date, false)}${r.notes ? ` (${r.notes})` : ''}`;
  }
  return `khám tại ${r.medical_facility} ngày ${vnDateTime(r.examination_date, false)}: ${r.reason_for_visit || ''}${
    r.preliminary_diagnosis ? `, chẩn đoán ${r.preliminary_diagnosis}` : ''
  }${r.follow_up_date ? `, tái khám ${vnDateTime(r.follow_up_date, false)}` : ''}`;
};

const loadItem = async (kind: ItemKind, id: string) => {
  if (!UUID_RE.test(id)) return null;
  const r = await pool.query(`SELECT * FROM ${KIND_TABLE[kind]} WHERE id = $1`, [id]);
  return r.rows[0] || null;
};

const TIMES_MAP: Record<string, 'morning' | 'noon' | 'evening'> = { sáng: 'morning', trưa: 'noon', chiều: 'evening', tối: 'evening' };

/** Chuyển thuốc do model gửi sang định dạng của API bệnh án */
const toMedicationPayload = (m: any, startDate: string) => {
  const times: string[] = Array.isArray(m?.times) ? m.times.map((t: any) => String(t).toLowerCase().trim()) : [];
  const timing = { morning: false, noon: false, evening: false };
  times.forEach((t) => {
    const key = Object.keys(TIMES_MAP).find((k) => t.includes(k));
    if (key) timing[TIMES_MAP[key]] = true;
  });
  if (!timing.morning && !timing.noon && !timing.evening) {
    timing.morning = true;
    timing.evening = true;
  }
  const perDay = Number(timing.morning) + Number(timing.noon) + Number(timing.evening);
  const days = Number(m?.days);
  let endDate: string | null = null;
  if (days > 0) {
    const d = new Date(`${startDate}T00:00:00`);
    d.setDate(d.getDate() + Math.round(days) - 1);
    endDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return {
    name: String(m?.name || '').trim().slice(0, 200),
    dosage: String(m?.dosage || '1 viên').slice(0, 50),
    frequency: `${perDay} lần/ngày`,
    timing,
    instructions: ['before_meal', 'after_meal', 'with_meal'].includes(m?.instructions) ? m.instructions : 'after_meal',
    startDate,
    endDate,
    quantity: m?.quantity ? String(m.quantity) : undefined,
    usage: m?.usage ? String(m.usage) : undefined,
  };
};

const normName = (s: string) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

const loadRecordMedications = async (recordId: string) =>
  (
    await pool.query(
      `SELECT m.* FROM medications m JOIN prescriptions p ON p.id = m.prescription_id
       WHERE p.medical_record_id = $1 ORDER BY m.start_date ASC NULLS LAST, m.name ASC`,
      [recordId]
    )
  ).rows;

/** Chi tiết đầy đủ một lần khám để trợ lý trả lời khi người dùng muốn xem */
const recordDetail = async (row: any) => {
  const meds = await loadRecordMedications(row.id);
  const labs = (
    await pool.query(
      `SELECT test_name, result_value, unit, reference_range, flag FROM lab_results WHERE medical_record_id = $1 ORDER BY sort_order ASC NULLS LAST`,
      [row.id]
    )
  ).rows;
  const exp = (
    await pool.query(`SELECT COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS n FROM medical_expenses WHERE medical_record_id = $1`, [row.id])
  ).rows[0];
  const timingVi = (t: any) => {
    const o = typeof t === 'string' ? (() => { try { return JSON.parse(t); } catch { return {}; } })() : t || {};
    return [o.morning && 'sáng', o.noon && 'trưa', o.evening && 'tối'].filter(Boolean).join(', ');
  };
  const instrVi: Record<string, string> = { before_meal: 'trước ăn', after_meal: 'sau ăn', with_meal: 'trong bữa ăn' };
  return {
    loai: row.record_type,
    noi_kham: row.medical_facility,
    ngay_kham: vnDateTime(row.examination_date, false),
    khoa: row.department || undefined,
    bac_si: row.doctor_name || undefined,
    ly_do: row.reason_for_visit || undefined,
    chan_doan: row.preliminary_diagnosis || undefined,
    ket_luan: row.doctor_conclusion || undefined,
    tai_kham: row.follow_up_date ? vnDateTime(row.follow_up_date, false) : undefined,
    don_thuoc: meds.map((m: any) =>
      [m.name, m.dosage, timingVi(m.timing), instrVi[m.instructions] || '', m.total_quantity ? `tổng ${m.total_quantity}` : '', m.usage_instructions || '']
        .filter(Boolean)
        .join(' · ')
    ),
    xet_nghiem: labs.map((l: any) =>
      `${l.test_name}: ${l.result_value}${l.unit ? ` ${l.unit}` : ''}${l.reference_range ? ` (tham chiếu ${l.reference_range})` : ''}${
        l.flag === 'high' ? ' – cao' : l.flag === 'low' ? ' – thấp' : ''
      }`
    ),
    chi_phi: Number(exp.n) > 0 ? `${fmtNum(exp.total)} đ (${exp.n} khoản)` : undefined,
  };
};

const findItems = async (args: Record<string, any>, member: MemberRow): Promise<{ id: string; text: string }[]> => {
  const kind = String(args.kind) as ItemKind;
  if (!KIND_TABLE[kind]) return [];
  const limit = Math.max(1, Math.min(Number(args.limit) || 8, 20));
  const dateCol = { vital: 'measured_at', reminder: 'start_date', expense: 'expense_date', record: 'examination_date' }[kind];
  const textCols = {
    vital: "COALESCE(notes,'') || ' ' || COALESCE(custom_vital_name,'')",
    reminder: "COALESCE(title,'') || ' ' || COALESCE(notes,'')",
    expense: "COALESCE(category,'') || ' ' || COALESCE(notes,'')",
    record: "COALESCE(medical_facility,'') || ' ' || COALESCE(reason_for_visit,'') || ' ' || COALESCE(preliminary_diagnosis,'')",
  }[kind];
  const params: any[] = [member.member_id];
  let where = 'family_member_id = $1';
  if (args.keyword) {
    params.push(`%${String(args.keyword).trim()}%`);
    where += ` AND (${textCols}) ILIKE $${params.length}`;
  }
  if (args.from_date) {
    params.push(args.from_date);
    where += ` AND ${dateCol}::date >= $${params.length}::date`;
  }
  if (args.to_date) {
    params.push(args.to_date);
    where += ` AND ${dateCol}::date <= $${params.length}::date`;
  }
  params.push(limit);
  const order = kind === 'reminder' ? 'created_at DESC' : `${dateCol} DESC`;
  const r = await pool.query(`SELECT * FROM ${KIND_TABLE[kind]} WHERE ${where} ORDER BY ${order} LIMIT $${params.length}`, params);
  return r.rows.map((row: any) => ({ id: row.id, text: describeItem(kind, row) }));
};

/** Thực hiện xoá sau khi người dùng bấm xác nhận trong chat. */
export const confirmAgentDelete = async (userId: string, token: string): Promise<AgentAction> => {
  let payload: any;
  try {
    payload = jwt.verify(token, AGENT_CONFIRM_SECRET());
  } catch {
    return { tool: 'delete_item', ok: false, message: 'Yêu cầu xoá đã hết hạn, hãy nhờ trợ lý tạo lại.' };
  }
  if (!payload || payload.uid !== userId) {
    return { tool: 'delete_item', ok: false, message: 'Yêu cầu xoá không thuộc tài khoản của bạn.' };
  }
  const kind = payload.kind as ItemKind;
  const fn = { vital: deleteVitalSign, reminder: deleteReminder, expense: deleteMedicalExpense, record: deleteMedicalRecord }[kind];
  if (!fn) return { tool: 'delete_item', ok: false, message: 'Loại dữ liệu không hợp lệ.' };
  const params: Record<string, string> = kind === 'reminder' ? { reminderId: String(payload.id) } : { id: String(payload.id) };
  const r = await runController(fn, userId, {}, params);
  const ok = r.status >= 200 && r.status < 300;
  const message = ok ? `Đã xoá ${KIND_VI[kind]}: ${payload.label}.` : `Không xoá được: ${String(r.data?.message || 'lỗi không xác định').replace(/\.+$/, '')}.`;
  await saveTurn(userId, 'Xác nhận xoá', `${ok ? '🗑️' : '⚠️'} ${message}`, false);
  return { tool: 'delete_item', ok, message };
};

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

  // ----- Sửa, xoá: lấy bản ghi, kiểm tra thuộc nhóm và quyền trên thành viên sở hữu -----
  const editKinds: Record<string, ItemKind> = {
    update_vital_sign: 'vital',
    update_reminder: 'reminder',
    update_medical_expense: 'expense',
    update_medical_record: 'record',
  };
  if (editKinds[name] || name === 'delete_item') {
    const kind = (editKinds[name] || String(args.kind)) as ItemKind;
    if (!KIND_TABLE[kind]) return fail('loại dữ liệu không hợp lệ.');
    const row = await loadItem(kind, String(args.id || ''));
    const owner = row && ctx.members.find((m) => m.member_id === row.family_member_id);
    if (!row || !owner) return fail(`không tìm thấy ${KIND_VI[kind]} cần thao tác.`);
    const perm = await checkMemberOperationPermission(ctx.userId, owner.member_id);
    if (!perm.allowed) return fail(perm.reason || `bạn không có quyền thay đổi dữ liệu của ${owner.display_name}.`, owner.member_id);
    const ownerName = owner.user_id === ctx.userId ? 'bạn' : owner.display_name;
    const before = describeItem(kind, row);
    const done = async (r: { status: number; data: any }, note = '') => {
      if (r.status < 200 || r.status >= 300) return fail(r.data?.message || 'không thực hiện được.', owner.member_id);
      const after = await loadItem(kind, row.id);
      return {
        tool: name,
        ok: true,
        message: `Đã sửa ${KIND_VI[kind]} của ${ownerName}: ${after ? describeItem(kind, after) : before}.${note}`,
        screen: SCREEN[name],
        memberId: owner.member_id,
      } as AgentAction;
    };

    if (name === 'delete_item') {
      const confirmToken = jwt.sign({ uid: ctx.userId, kind, id: row.id, label: before }, AGENT_CONFIRM_SECRET(), { expiresIn: '10m' });
      return {
        tool: name,
        ok: true,
        pending: true,
        confirmToken,
        message: `Xoá ${KIND_VI[kind]} của ${ownerName}: ${before}? Bấm "Xác nhận xoá" để xoá, thao tác này không hoàn tác được.`,
        memberId: owner.member_id,
      };
    }
    if (name === 'update_vital_sign') {
      // API sửa sinh hiệu ghi đè toàn bộ dòng: gộp giá trị cũ với phần thay đổi
      const bp = parseBp(args.blood_pressure);
      const pick = (v: any, old: any) => (v !== undefined && v !== null && v !== '' ? v : old);
      const body = {
        systolicBp: bp ? bp.sys : row.systolic_bp,
        diastolicBp: bp ? bp.dia : row.diastolic_bp,
        heartRate: pick(args.heart_rate, row.heart_rate),
        bloodGlucose: pick(args.blood_glucose, row.blood_glucose),
        glucoseState: row.glucose_state,
        temperature: pick(args.temperature, row.temperature),
        spO2: pick(args.spo2, row.spo2),
        weight: pick(args.weight, row.weight),
        height: pick(args.height, row.height),
        customVitalName: row.custom_vital_name,
        customVitalValue: row.custom_vital_value,
        notes: pick(args.notes, row.notes),
        measuredAt: args.measured_at ? toVnIso(args.measured_at) : row.measured_at,
      };
      return done(await runController(updateVitalSign, ctx.userId, body, { id: row.id }));
    }
    if (name === 'update_reminder') {
      const times = Array.isArray(args.reminder_times)
        ? args.reminder_times.map((t: string) => String(t).trim()).filter((t: string) => /^\d{1,2}:\d{2}$/.test(t)).map((t: string) => t.padStart(5, '0'))
        : undefined;
      const body = {
        title: args.title,
        notes: args.notes,
        frequencyType: args.frequency_type,
        reminderTimes: times && times.length ? times : undefined,
        startDate: args.start_date,
        endDate: args.end_date,
        isActive: typeof args.is_active === 'boolean' ? args.is_active : undefined,
      };
      return done(await runController(updateReminder, ctx.userId, body, { reminderId: row.id }));
    }
    if (name === 'update_medical_expense') {
      // Chưa có API sửa chi phí: cập nhật trực tiếp sau khi đã kiểm tra quyền ở trên
      const amount = args.amount !== undefined ? Math.round(Number(args.amount)) : null;
      if (amount !== null && !(amount > 0)) return fail('số tiền không hợp lệ.', owner.member_id);
      await pool.query(
        `UPDATE medical_expenses SET total_amount = COALESCE($1, total_amount), category = COALESCE($2, category),
           expense_date = COALESCE($3::date, expense_date), notes = COALESCE($4, notes) WHERE id = $5`,
        [amount, args.category || null, args.expense_date || null, args.notes || null, row.id]
      );
      return done({ status: 200, data: {} });
    }
    // update_medical_record: API ghi đè chẩn đoán, kết luận và các trường mở rộng nên phải gộp với giá trị cũ
    const ymd = (v: any) => {
      if (!v) return null;
      const d = new Date(v);
      return isNaN(d.getTime()) ? null : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
    };
    const keep = (v: any, old: any) => (v !== undefined && v !== null && v !== '' ? v : old);
    const body: Record<string, any> = {
      medicalFacility: keep(args.medical_facility, row.medical_facility),
      recordType: keep(args.record_type, row.record_type),
      reasonForVisit: keep(args.reason_for_visit, row.reason_for_visit),
      examinationDate: keep(args.examination_date, ymd(row.examination_date)),
      preliminaryDiagnosis: keep(args.preliminary_diagnosis, row.preliminary_diagnosis),
      doctorConclusion: keep(args.doctor_conclusion, row.doctor_conclusion),
      department: keep(args.department, row.department),
      doctorName: keep(args.doctor_name, row.doctor_name),
      icdCode: row.icd_code,
      followUpDate: keep(args.follow_up_date, ymd(row.follow_up_date)),
      admissionDate: ymd(row.admission_date),
      dischargeDate: ymd(row.discharge_date),
      details: row.details,
    };
    let medNote = '';
    // Thêm, bớt thuốc: gộp với đơn hiện có rồi gửi lại cả đơn (API thay toàn bộ danh sách thuốc)
    const addMeds = Array.isArray(args.add_medications) ? args.add_medications : [];
    const removeNames = (Array.isArray(args.remove_medications) ? args.remove_medications : []).map((n: any) => normName(n)).filter(Boolean);
    if (addMeds.length || removeNames.length) {
      const startDate = body.examinationDate || ctx.today;
      const added = addMeds.map((m: any) => toMedicationPayload(m, startDate)).filter((m: any) => m.name);
      const addedKeys = added.map((m: any) => normName(m.name));
      const current = (await loadRecordMedications(row.id))
        .filter((m: any) => {
          const n = normName(m.name);
          const hit = (k: string) => n.includes(k) || k.includes(n);
          return !removeNames.some(hit) && !addedKeys.some(hit);
        })
        .map((m: any) => ({
          name: m.name,
          dosage: m.dosage,
          frequency: m.frequency,
          timing: m.timing,
          instructions: m.instructions,
          startDate: ymd(m.start_date),
          endDate: ymd(m.end_date),
          quantity: m.total_quantity,
          usage: m.usage_instructions,
        }));
      body.prescription = { prescriptionName: `Đơn thuốc ngày ${startDate}`, medications: [...current, ...added] };
      const before = await loadRecordMedications(row.id);
      const removed = before
        .filter((m: any) => !current.some((c: any) => c.name === m.name) && !added.some((a: any) => normName(a.name) === normName(m.name)))
        .map((m: any) => m.name);
      medNote = [
        added.length ? ` Thêm thuốc: ${added.map((m: any) => m.name).join(', ')}.` : '',
        removed.length ? ` Bỏ thuốc: ${removed.join(', ')}.` : '',
        ` Đơn hiện có ${current.length + added.length} thuốc.`,
      ].join('');
    }
    return done(await runController(updateMedicalRecord, ctx.userId, body, { id: row.id }), medNote);
  }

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
        prescription: undefined as any,
        labResults: undefined as any,
      };
      const meds = (Array.isArray(args.medications) ? args.medications : [])
        .map((m: any) => toMedicationPayload(m, body.examinationDate))
        .filter((m: any) => m.name);
      if (meds.length) body.prescription = { prescriptionName: `Đơn thuốc ngày ${body.examinationDate}`, medications: meds };
      if (Array.isArray(args.lab_results) && args.lab_results.length) {
        body.labResults = args.lab_results.map((l: any) => ({
          testName: l.test_name,
          value: l.value,
          unit: l.unit,
          referenceRange: l.reference_range,
        }));
      }
      const extra = [meds.length ? `${meds.length} thuốc` : '', body.labResults ? `${body.labResults.length} chỉ số xét nghiệm` : '']
        .filter(Boolean)
        .join(', ');
      return finish(
        await runController(createMedicalRecord, ctx.userId, body),
        `Đã thêm lần khám tại ${args.medical_facility} cho ${who}${extra ? ` kèm ${extra}` : ''}.`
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
4. Không bao giờ bịa số liệu. Muốn sửa hoặc xoá thì gọi find_items để lấy đúng id trước; nếu có nhiều mục khớp và không rõ mục nào thì liệt kê ra và hỏi lại. Xoá luôn dùng delete_item, hệ thống sẽ hỏi người dùng xác nhận.
4b. Khi người dùng chỉ muốn xem hoặc liệt kê dữ liệu, gọi find_items rồi trả lời bằng danh sách ngắn gọn, dễ đọc, không hiển thị id.
4c. Bệnh án: thêm lần khám dùng create_medical_record (ghi luôn đơn thuốc vào medications nếu người dùng kể). Muốn xem chi tiết một lần khám thì gọi find_items kind=record để lấy id rồi gọi view_medical_record và trình bày gọn: nơi khám, ngày, chẩn đoán, đơn thuốc, xét nghiệm, tái khám, chỉ dùng đúng dữ liệu view_medical_record trả về (không lấy từ các tin nhắn trước). Nếu find_items trả về nhiều lần khám, chọn lần khớp nhất với mô tả (bác sĩ, ngày, khoa) hoặc hỏi lại. Thêm hoặc bỏ thuốc trong đơn dùng update_medical_record với add_medications hoặc remove_medications.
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

  // Vòng gọi công cụ: model có thể tìm dữ liệu trước (find_items) rồi mới sửa, xoá.
  // Sau khi đã có thao tác thay đổi dữ liệu thì dừng, không gọi model thêm để tránh làm lặp.
  const toolConfig = {
    systemInstruction,
    temperature: 0.1,
    tools: [{ functionDeclarations: allowedTools.map((n) => TOOL_DECLS[n]) }],
  };
  const contents: any[] = [...history, { role: 'user', parts: [{ text: question }] }];
  const actions: AgentAction[] = [];
  const calls: { name: string; args: Record<string, any> }[] = [];
  let modelText = '';
  const ctx = { userId, members, defaultMemberId, familyId, role, today: now.date, question };

  for (let step = 0; step < 4; step++) {
    const response: any = await callGemini(contents, toolConfig);
    const stepCalls: { name: string; args: Record<string, any> }[] = (response?.functionCalls || []).map((c: any) => ({
      name: c.name,
      args: c.args || {},
    }));
    if (!stepCalls.length) {
      modelText = String(response?.text || '').trim();
      break;
    }
    const modelParts = response?.candidates?.[0]?.content?.parts || stepCalls.map((c) => ({ functionCall: c }));
    contents.push({ role: 'model', parts: modelParts });
    const responseParts: any[] = [];
    let mutated = false;
    for (const c of stepCalls.slice(0, 5)) {
      calls.push(c);
      if (c.name === 'find_items') {
        const member = (c.args.member_id && members.find((m) => m.member_id === c.args.member_id)) || members.find((m) => m.member_id === defaultMemberId);
        let result: any = { items: [] };
        if (member) {
          const { canViewMember } = await import('../controllers/insights.controller');
          result = (await canViewMember(member.member_id, userId))
            ? { member: member.display_name, items: await findItems(c.args, member) }
            : { error: `Bạn không có quyền xem hồ sơ của ${member.display_name}.` };
        }
        responseParts.push({ functionResponse: { name: c.name, response: result } });
        continue;
      }
      if (c.name === 'view_medical_record') {
        let result: any = { error: 'Không tìm thấy bệnh án.' };
        const row = await loadItem('record', String(c.args.id || ''));
        const owner = row && members.find((m) => m.member_id === row.family_member_id);
        if (row && owner) {
          const { canViewMember } = await import('../controllers/insights.controller');
          result = (await canViewMember(owner.member_id, userId))
            ? { member: owner.display_name, record: await recordDetail(row) }
            : { error: `Bạn không có quyền xem hồ sơ của ${owner.display_name}.` };
        }
        responseParts.push({ functionResponse: { name: c.name, response: result } });
        continue;
      }
      mutated = true;
      let action: AgentAction;
      try {
        action = await executeTool(c.name, c.args, ctx);
      } catch (e) {
        action = { tool: c.name, ok: false, message: `${TOOL_LABEL[c.name] || c.name}: ${(e as Error).message}` };
      }
      actions.push(action);
      responseParts.push({ functionResponse: { name: c.name, response: { ok: action.ok, message: action.message } } });
    }
    if (mutated) break;
    contents.push({ role: 'user', parts: responseParts });
  }

  if (!actions.length) {
    // Không có thao tác: nếu model đang trả lời (danh sách, hỏi lại) thì trả về, còn lại để trợ lý tư vấn xử lý
    if (!modelText || /NO_ACTION/i.test(modelText)) return null;
    const answer = vnDatesInText(modelText);
    await saveTurn(userId, question, answer);
    return { answer, intent: 'agent_action', isAiGenerated: true, actions: [], sources: ['Trợ lý thao tác'] };
  }

  const lines = actions.map((a) => `${a.pending ? '🗑️' : a.ok ? '✅' : '⚠️'} ${a.message}`);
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

async function saveTurn(userId: string, question: string, answer: string, withQuestion = true) {
  try {
    if (!withQuestion) {
      await pool.query(
        `INSERT INTO ai_conversations (user_id, role, content, intent, created_at) VALUES ($1, 'assistant', $2, 'agent_action', clock_timestamp())`,
        [userId, answer.slice(0, 2000)]
      );
      return;
    }
    await pool.query(
      `INSERT INTO ai_conversations (user_id, role, content, intent, created_at)
       VALUES ($1, 'user', $2, 'agent_action', clock_timestamp()),
              ($1, 'assistant', $3, 'agent_action', clock_timestamp() + INTERVAL '1 millisecond')`,
      [userId, question.slice(0, 2000), answer.slice(0, 2000)]
    );
  } catch {}
}
