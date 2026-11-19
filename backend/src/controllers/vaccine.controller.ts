import { Response } from 'express';
import { randomUUID } from 'crypto';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';
import { checkMemberOperationPermission } from './family.controller';
import { checkDoseInterval, findVaccineIntervalRule, formatIntervalDays } from '../utils/vaccineIntervalRules';

// TCMR Việt Nam; Thông tư 52/2025/TT-BYT (hiệu lực 15/02/2026).
export const VACCINE_SCHEDULE_SOURCE = { name: 'Bộ Y tế Việt Nam — Thông tư 52/2025/TT-BYT', url: 'https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=185600', version: '2026-02-15' };


/**
 * Tính toán ngày tiêm dự kiến dựa theo Ngày sinh + Số tháng tuổi
 */
function addMonthsToDate(baseDate: Date, months: number, days = 0): string {
  const targetMonth = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)).getUTCDate();
  const dayOfMonth = Math.min(baseDate.getUTCDate(), lastDay);
  const result = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth(), dayOfMonth + days));
  return result.toISOString().slice(0, 10);
}

function addMonthsToIsoDate(dateValue: string, months: number): string {
  const [year, month, day] = dateValue.slice(0, 10).split('-').map(Number);
  return addMonthsToDate(new Date(Date.UTC(year, month - 1, day)), months);
}

/**
 * Tính trạng thái động cho mũi chưa tiêm (không thay đổi mũi đã completed)
 */
function computeDynamicStatus(scheduledDate?: string | null): 'overdue' | 'upcoming' | 'scheduled' {
  if (!scheduledDate) return 'scheduled';
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sched = new Date(scheduledDate);
  if (isNaN(sched.getTime())) return 'scheduled';
  sched.setHours(0, 0, 0, 0);
  if (sched < now) return 'overdue';
  const diffDays = Math.floor((sched.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) return 'upcoming';
  return 'scheduled';
}

function isNonFixedAgeDisease(diseaseName?: string, vaccineName?: string, ageGroup?: string): boolean {
  const d = (diseaseName || '').toLowerCase();
  const v = (vaccineName || '').toLowerCase();
  const g = (ageGroup || '').toLowerCase();
  return (
    d.includes('dại') ||
    v.includes('dại') ||
    d.includes('thương hàn') ||
    v.includes('thương hàn') ||
    d.includes('bệnh tả') ||
    v.includes('tả') ||
    g.includes('phơi nhiễm') ||
    g.includes('chỉ định')
  );
}

// In-memory server-side cache for static vaccine medical catalogs
let cachedTemplates: any[] | null = null;
let cachedDiseaseInfoRes: any[] | null = null;
let cachedCatalogRes: any[] | null = null;

export function invalidateVaccineCache(): void {
  cachedTemplates = null;
  cachedDiseaseInfoRes = null;
  cachedCatalogRes = null;
}

async function loadVaccineScheduleTemplates() {
  if (cachedTemplates) {
    return cachedTemplates;
  }
  const result = await pool.query(
    `SELECT id AS catalog_template_id, disease_name AS disease, dose_order AS "doseOrder",
            dose_name AS "doseName", target_age_months AS "ageMonths", target_age_days AS "ageDays",
            target_age_group AS "ageGroup", advance_alert_days AS "advanceAlertDays",
            recurrence_months AS "recurrenceMonths"
     FROM vaccine_schedule_catalog WHERE is_active = TRUE AND is_deprecated = FALSE
     ORDER BY target_age_months, target_age_days, disease_name, dose_order`
  );
  cachedTemplates = result.rows;
  return result.rows;
}

/**
 * Kiểm tra user có quyền truy cập thành viên trong gia đình không
 */
async function checkMemberAccess(memberId: string, userId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT fm.id FROM family_members fm
     WHERE fm.id = $1
     AND (
       fm.user_id = $2
       OR fm.managed_by = $2
       OR (fm.family_id IS NOT NULL AND fm.family_id IN (
         SELECT family_id FROM family_members WHERE (user_id = $2 OR managed_by = $2) AND family_id IS NOT NULL
       ))
     )`,
    [memberId, userId]
  );
  return res.rows.length > 0;
}

/**
 * 1. Lấy danh sách lộ trình tiêm chủng của thành viên.
 * Chỉ sinh lịch sau khi người dùng xác nhận ngày sinh — trả về ngày sinh có sẵn
 * từ hồ sơ tài khoản hoặc hồ sơ người phụ thuộc để giao diện cho phép kiểm tra/chỉnh sửa.
 * KHÔNG tự đánh dấu mũi là completed.
 */
export const getMemberVaccineSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  const memberId = String(req.params.memberId);
  const userId = req.user?.userId;

  try {
    // Kiểm tra quyền truy cập
    if (!(await checkMemberAccess(memberId, userId!))) {
      res.status(403).json({ message: 'Bạn không có quyền xem lịch tiêm chủng của thành viên này.' });
      return;
    }

    // Lấy thông tin thành viên (ưu tiên date_of_birth của family_members, fallback users)
    const memberRes = await pool.query(
      `SELECT
         fm.id,
         fm.display_name,
         fm.relationship,
         fm.is_dependent,
         COALESCE(fm.date_of_birth, u.date_of_birth) AS date_of_birth
       FROM family_members fm
       LEFT JOIN users u ON fm.user_id = u.id
       WHERE fm.id = $1`,
      [memberId]
    );

    if (memberRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy thành viên.' });
      return;
    }

    const member = memberRes.rows[0];
    const birthDate = member.date_of_birth
      ? new Date(member.date_of_birth).toISOString().slice(0, 10)
      : undefined;

    // Kiểm tra xem đã có lịch tiêm trong DB chưa
    const existing = await pool.query(
      `SELECT vs.*, fm.display_name AS member_name
       FROM vaccine_schedules vs
       JOIN family_members fm ON vs.family_member_id = fm.id
       WHERE vs.family_member_id = $1
       ORDER BY vs.target_age_months ASC, vs.scheduled_date ASC`,
      [memberId]
    );

    // 1. Nếu thành viên đã có lịch tiêm trong DB -> Trả về ngay lập tức (siêu tốc, không query lặp)
    if (existing.rows.length > 0) {
      const items = existing.rows.map((row) => {
        if (row.status !== 'completed' && row.status !== 'skipped') {
          row.status = computeDynamicStatus(row.scheduled_date);
        }
        return row;
      });

      res.status(200).json({ vaccines: items, hasProfile: true, needsBirthDate: false, birthDate, memberName: member.display_name });
      return;
    }

    // 2. Chưa có hồ sơ tiêm chủng trong DB:
    // KHÔNG tự động khởi tạo ngầm khi chưa có xác nhận từ người dùng.
    // Trả về hasProfile = false để ứng dụng hiển thị nút "Tạo hồ sơ tiêm chủng",
    // đồng thời mang theo ngày sinh có sẵn (nếu người dùng đã nhập trước đó) để yêu cầu xác nhận.
    res.status(200).json({
      vaccines: [],
      hasProfile: false,
      needsBirthDate: !birthDate,
      memberName: member.display_name,
      birthDate,
      message: `Thành viên ${member.display_name} chưa tạo hồ sơ tiêm chủng.`,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi truy vấn lộ trình tiêm chủng.', error: (error as Error).message });
  }
};

/**
 * 2. Sinh lại lộ trình tiêm chủng theo ngày sinh.
 * BẢO TOÀN các mũi đã completed — chỉ tạo lại các mũi chưa ghi nhận.
 * Yêu cầu birthDate trong body (không dùng fallback giả).
 */
export const generateVaccineSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  const memberId = String(req.params.memberId);
  const { birthDate } = req.body;
  const userId = req.user?.userId;

  if (!birthDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp ngày sinh (birthDate) để tạo lịch tiêm chủng.' });
    return;
  }

  const baseDob = new Date(birthDate);
  if (isNaN(baseDob.getTime())) {
    res.status(400).json({ message: 'Ngày sinh không hợp lệ. Vui lòng nhập định dạng YYYY-MM-DD.' });
    return;
  }

  try {
    // Kiểm tra quyền truy cập
    if (!(await checkMemberAccess(memberId, userId!))) {
      res.status(403).json({ message: 'Bạn không có quyền tạo lịch tiêm chủng cho thành viên này.' });
      return;
    }

    // Lấy danh sách mũi đã completed hoặc skipped — cần bảo toàn
    const preservedRes = await pool.query(
      `SELECT vaccine_name, disease_prevented, dose_order, target_age_group FROM vaccine_schedules
       WHERE family_member_id = $1 AND (status = 'completed' OR status = 'skipped')`,
      [memberId]
    );
    const preservedSet = new Set(
      preservedRes.rows.flatMap((r: any) => [
        `${r.vaccine_name}__${r.dose_order}__${r.target_age_group || ''}`,
        `${r.disease_prevented}__${r.dose_order}__${r.target_age_group || ''}`,
      ])
    );

    // Chỉ xóa các mũi CHƯA ghi nhận (status != 'completed' AND status != 'skipped')
    await pool.query(
      `DELETE FROM vaccine_schedules WHERE family_member_id = $1 AND status != 'completed' AND status != 'skipped'`,
      [memberId]
    );

    // Cập nhật date_of_birth trong family_members và tự động đồng bộ sang users nếu là tài khoản người dùng
    const fmRes = await pool.query(
      `UPDATE family_members SET date_of_birth = $1 WHERE id = $2 RETURNING user_id`,
      [birthDate, memberId]
    );
    const linkedUserId = fmRes.rows[0]?.user_id;
    if (linkedUserId) {
      await pool.query(`UPDATE users SET date_of_birth = $1 WHERE id = $2`, [birthDate, linkedUserId]);
    }

    const items = [];
    const templates = await loadVaccineScheduleTemplates();
    if (!templates.length) throw new Error('Danh mục lịch tiêm chuẩn trong database chưa được khởi tạo.');
    for (const t of templates) {
      const key = `${t.disease}__${t.doseOrder}__${t.ageGroup}`;
      // Bỏ qua nếu mũi này đã được ghi nhận completed hoặc skipped
      if (preservedSet.has(key)) continue;

      const isNonRoutine = isNonFixedAgeDisease(t.disease, t.disease, t.ageGroup);
      const isSubsequentDose = Number(t.doseOrder) > 1;
      // Quy tắc y tế: Chỉ mũi đầu tiên (dose 1) mới có ngày khuyến nghị cố định ban đầu.
      // Các mũi tiếp theo (dose > 1) chỉ có ngày khuyến nghị khi người dùng tiêm mũi đầu tiên.
      const scheduledDate = (isNonRoutine || isSubsequentDose) ? null : addMonthsToDate(baseDob, t.ageMonths, t.ageDays || 0);
      const status = (isNonRoutine || isSubsequentDose) ? 'scheduled' : computeDynamicStatus(scheduledDate);

      const resInsert = await pool.query(
        `INSERT INTO vaccine_schedules (
          family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
          target_age_months, target_age_group, scheduled_date, status, advance_alert_days, recurrence_months, catalog_template_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *`,
        [
          memberId,
          t.disease,
          t.disease,
          t.doseOrder,
          t.doseName,
          t.ageMonths,
          t.ageGroup,
          scheduledDate,
          status,
          t.advanceAlertDays,
          t.recurrenceMonths || null,
          t.catalog_template_id,
        ]
      );
      items.push(resInsert.rows[0]);
    }

    res.status(201).json({
      message: `Đã sinh lộ trình tiêm chủng thành công! ${preservedSet.size} mũi đã ghi nhận được giữ nguyên.`,
      vaccines: items,
      preservedCount: preservedSet.size,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi sinh lộ trình tiêm chủng.', error: (error as Error).message });
  }
};

/**
 * 3. Ghi nhận mũi tiêm thực tế (Cập nhật Đã tiêm).
 * Có kiểm tra quyền truy cập.
 */
export const recordVaccineShot = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  const { administeredDate, administeredLocation, batchNumber, notes, status, vaccineName } = req.body;
  const userId = req.user?.userId;

  try {
    // Lấy family_member_id của mũi tiêm để kiểm tra quyền
    const shotRes = await pool.query(
      `SELECT * FROM vaccine_schedules WHERE id = $1`,
      [id]
    );
    if (shotRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy mũi tiêm.' });
      return;
    }

    const memberId = shotRes.rows[0].family_member_id;
    const perm = await checkMemberOperationPermission(userId!, memberId);
    if (!perm.allowed) {
      res.status(403).json({ message: perm.reason || 'Bạn không có quyền ghi nhận mũi tiêm này.' });
      return;
    }

    const newStatus = status || 'completed';
    const actualAdministeredDate = newStatus === 'completed'
      ? (administeredDate || new Date().toISOString().slice(0, 10))
      : null;

    const result = await pool.query(
      `UPDATE vaccine_schedules SET
        status = $1,
        administered_date = $2,
        administered_location = $3,
        batch_number = $4,
        notes = $5,
        vaccine_name = COALESCE($6, vaccine_name),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $7
       RETURNING *`,
      [
        newStatus,
        actualAdministeredDate,
        newStatus === 'completed' ? (administeredLocation || shotRes.rows[0].administered_location || null) : null,
        newStatus === 'completed' ? (batchNumber || shotRes.rows[0].batch_number || null) : null,
        newStatus === 'completed' ? (notes || shotRes.rows[0].notes || null) : null,
        vaccineName || null,
        id,
      ]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy mũi tiêm để cập nhật.' });
      return;
    }

    const currentShot = shotRes.rows[0];
    const nextDoseOrder = Number(currentShot.dose_order) + 1;

    // Khi người dùng tiêm xong 1 mũi -> Tự động tính và cập nhật ngày khuyến nghị cho mũi tiếp theo
    if (newStatus === 'completed' && actualAdministeredDate) {
      const nextShotRes = await pool.query(
        `SELECT id, target_age_months, status, scheduled_date
         FROM vaccine_schedules
         WHERE family_member_id = $1
           AND (vaccine_name = $2 OR disease_prevented = $3)
           AND dose_order = $4
           AND status != 'completed'
         ORDER BY id ASC LIMIT 1`,
        [memberId, currentShot.vaccine_name, currentShot.disease_prevented, nextDoseOrder]
      );

      if (nextShotRes.rows.length > 0) {
        const nextShot = nextShotRes.rows[0];
        const currentMonths = Number(currentShot.target_age_months || 0);
        const nextMonths = Number(nextShot.target_age_months || currentMonths + 1);
        const diffMonths = Math.max(1, nextMonths - currentMonths);
        const calculatedNextDate = addMonthsToIsoDate(actualAdministeredDate, diffMonths);

        await pool.query(
          `UPDATE vaccine_schedules
           SET scheduled_date = $1, status = $2, updated_at = CURRENT_TIMESTAMP
           WHERE id = $3`,
          [calculatedNextDate, computeDynamicStatus(calculatedNextDate), nextShot.id]
        );
      }
    }

    if (newStatus === 'completed' && currentShot.recurrence_months > 0) {
      const nextExists = await pool.query(
        `SELECT id FROM vaccine_schedules WHERE family_member_id = $1 AND vaccine_name = $2 AND dose_order = $3 AND target_age_group IS NOT DISTINCT FROM $4 LIMIT 1`,
        [memberId, currentShot.vaccine_name, nextDoseOrder, currentShot.target_age_group]
      );
      if (nextExists.rows.length === 0) {
        const nextDate = addMonthsToIsoDate(actualAdministeredDate || new Date().toISOString().slice(0, 10), Number(currentShot.recurrence_months));
        await pool.query(
          `INSERT INTO vaccine_schedules (
            family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
            target_age_months, target_age_group, scheduled_date, status, advance_alert_days, recurrence_months
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [memberId, currentShot.vaccine_name, currentShot.disease_prevented, nextDoseOrder,
            'Mũi nhắc định kỳ', currentShot.target_age_months, currentShot.target_age_group,
            nextDate, computeDynamicStatus(nextDate), currentShot.advance_alert_days, currentShot.recurrence_months]
        );
      }
    }

    res.status(200).json({
      message: 'Ghi nhận mũi tiêm thành công!',
      vaccine: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi ghi nhận mũi tiêm.', error: (error as Error).message });
  }
};

/**
 * 4. Thêm mũi tiêm chủng tùy chỉnh ngoài phác đồ
 */
export const addCustomVaccine = async (req: AuthRequest, res: Response): Promise<void> => {
  const {
    familyMemberId,
    vaccineName,
    diseasePrevented,
    doseName,
    doseOrder,
    targetAgeGroup,
    scheduledDate,
    administeredDate,
    administeredLocation,
    batchNumber,
    notes,
    status,
    applyToAll,
    checkInterval,
  } = req.body;
  const userId = req.user?.userId;
  const finalScheduledDate = scheduledDate || administeredDate || new Date().toISOString().slice(0, 10);

  if (!familyMemberId || !vaccineName) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên và tên vắc-xin/phác đồ.' });
    return;
  }

  try {
    // Kiểm tra quyền truy cập và phân quyền vai trò
    const perm = await checkMemberOperationPermission(userId!, familyMemberId);
    if (!perm.allowed) {
      res.status(403).json({ message: perm.reason || 'Bạn không có quyền thêm mũi tiêm cho thành viên này.' });
      return;
    }

    // Lấy family_id của thành viên
    const famRes = await pool.query(`SELECT family_id FROM family_members WHERE id = $1`, [familyMemberId]);
    const familyId = famRes.rows[0]?.family_id;

    // Xác định danh sách thành viên cần thêm: nếu applyToAll === true thì chỉ những thành viên mà user có quyền thao tác
    let targetMembers = [{ id: familyMemberId }];
    if (applyToAll === true && familyId) {
      const allMembersRes = await pool.query(`SELECT id FROM family_members WHERE family_id = $1`, [familyId]);
      if (allMembersRes.rows.length > 0) {
        const allowedMembers: { id: string }[] = [];
        for (const m of allMembersRes.rows) {
          const mPerm = await checkMemberOperationPermission(userId!, m.id);
          if (mPerm.allowed) {
            allowedMembers.push(m);
          }
        }
        if (allowedMembers.length > 0) {
          targetMembers = allowedMembers;
        }
      }
    }

    const targetDisease = diseasePrevented ? diseasePrevented.trim() : vaccineName.trim();
    const targetDoseName = doseName ? doseName.trim() : 'Mũi tiêm bổ sung';

    // Kiểm tra thời gian giãn cách tối thiểu giữa các mũi cùng bệnh của thành viên chính
    // (client bật checkInterval khi người dùng THÊM MŨI MỚI; các luồng ghi nhận lịch sử cũ không bị chặn)
    const intervalRule = findVaccineIntervalRule(targetDisease, vaccineName);
    if (checkInterval === true) {
      const existingRes = await pool.query(
        `SELECT id, dose_order, dose_name, status,
                TO_CHAR(COALESCE(administered_date, scheduled_date), 'YYYY-MM-DD') AS dose_date
         FROM vaccine_schedules
         WHERE family_member_id = $1
           AND (disease_prevented ILIKE $2 OR vaccine_name ILIKE $2)
           AND (status = 'completed' OR administered_date IS NOT NULL OR target_age_group IN ('Theo chỉ định', 'Cả gia đình'))`,
        [familyMemberId, `%${targetDisease}%`]
      );
      const newDate = String(administeredDate || finalScheduledDate).slice(0, 10);
      const newOrder = Number(doseOrder) > 0 ? Number(doseOrder) : existingRes.rows.length + 1;
      const check = checkDoseInterval(
        intervalRule,
        existingRes.rows
          .filter((r: any) => r.dose_date)
          .map((r: any) => ({ id: r.id, doseOrder: Number(r.dose_order) || 1, doseName: r.dose_name, date: r.dose_date, status: r.status })),
        newDate,
        newOrder
      );
      if (!check.ok) {
        res.status(409).json({
          code: 'DOSE_INTERVAL_TOO_SHORT',
          message: check.message,
          requiredDays: check.requiredDays,
          earliestValidDate: check.earliestValidDate,
        });
        return;
      }
    }

    let primaryResult: any = null;

    for (const member of targetMembers) {
      const isTargetMember = member.id === familyMemberId;
      const memberStatus = isTargetMember
        ? (status || (administeredDate ? 'completed' : 'scheduled'))
        : computeDynamicStatus(finalScheduledDate);
      const memberAdminDate = isTargetMember ? (administeredDate || null) : null;
      const memberLocation = isTargetMember ? (administeredLocation?.trim() || null) : null;
      const memberBatch = isTargetMember ? (batchNumber?.trim() || null) : null;
      const memberNotes = isTargetMember
        ? (notes?.trim() || null)
        : 'Mũi tiêm đăng ký chung cho gia đình';

      // Tính dose_order phù hợp cho bệnh này nếu chưa có
      let finalDoseOrder = doseOrder ? Number(doseOrder) : 1;
      if (!doseOrder || isNaN(finalDoseOrder) || finalDoseOrder <= 0) {
        const orderRes = await pool.query(
          `SELECT COALESCE(MAX(dose_order), 0) + 1 AS next_order
           FROM vaccine_schedules
           WHERE family_member_id = $1 AND (disease_prevented ILIKE $2 OR vaccine_name ILIKE $2)`,
          [member.id, `%${targetDisease}%`]
        );
        finalDoseOrder = Number(orderRes.rows[0]?.next_order) || 1;
      }

      const finalAgeGroup = targetAgeGroup?.trim() || (applyToAll ? 'Cả gia đình' : 'Theo chỉ định');

      const resInsert = await pool.query(
        `INSERT INTO vaccine_schedules (
          family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
          target_age_group, scheduled_date, status, administered_date, administered_location, batch_number, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *`,
        [
          member.id,
          vaccineName.trim(),
          targetDisease,
          finalDoseOrder,
          targetDoseName,
          finalAgeGroup,
          finalScheduledDate,
          memberStatus,
          memberAdminDate,
          memberLocation,
          memberBatch,
          memberNotes,
        ]
      );

      if (isTargetMember) {
        primaryResult = resInsert.rows[0];
      }
    }

    const successMsg = applyToAll && targetMembers.length > 1
      ? `Đã thêm mũi tiêm thành công cho tất cả ${targetMembers.length} thành viên trong gia đình!`
      : `Đã thêm mũi tiêm ${targetDoseName} (${vaccineName.trim()}) thành công!`;

    res.status(201).json({
      message: successMsg,
      vaccine: primaryResult,
      totalAdded: targetMembers.length,
      protectionInfo: intervalRule
        ? {
            label: intervalRule.label,
            protection: intervalRule.protection,
            boosterText: intervalRule.boosterText,
            minIntervalText: formatIntervalDays(intervalRule.minIntervalsDays[0]),
            scheduleText: intervalRule.scheduleText,
          }
        : null,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi thêm mũi tiêm.', error: (error as Error).message });
  }
};

/**
 * 5. Xóa mũi tiêm — có kiểm tra quyền và không cho xóa mũi đã completed
 */
export const deleteVaccine = async (req: AuthRequest, res: Response): Promise<void> => {
  const id = String(req.params.id);
  const userId = req.user?.userId;

  try {
    const shotRes = await pool.query(
      `SELECT family_member_id, status FROM vaccine_schedules WHERE id = $1`,
      [id]
    );

    if (shotRes.rows.length === 0) {
      res.status(404).json({ message: 'Không tìm thấy mũi tiêm để xóa.' });
      return;
    }

    const { family_member_id, status } = shotRes.rows[0];

    const perm = await checkMemberOperationPermission(userId!, family_member_id);
    if (!perm.allowed) {
      res.status(403).json({ message: perm.reason || 'Bạn không có quyền xóa mũi tiêm này.' });
      return;
    }

    if (status === 'completed') {
      res.status(400).json({ message: 'Không thể xóa mũi tiêm đã được ghi nhận. Vui lòng cập nhật thông tin nếu cần.' });
      return;
    }

    await pool.query(`DELETE FROM vaccine_schedules WHERE id = $1`, [id]);

    res.status(200).json({ message: 'Xóa mũi tiêm thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi xóa mũi tiêm.', error: (error as Error).message });
  }
};

/**
 * 6. Lấy danh sách mũi tiêm sắp đến hạn (upcoming/overdue) của tất cả trẻ trong gia đình
 * Dùng cho widget trang chủ
 */
export const getUpcomingVaccinesForFamily = async (req: AuthRequest, res: Response): Promise<void> => {
  const familyId = String(req.params.familyId);
  const userId = req.user?.userId;

  try {
    // Kiểm tra user thuộc gia đình
    const memberCheck = await pool.query(
      `SELECT id FROM family_members WHERE family_id = $1 AND (user_id = $2 OR managed_by = $2)`,
      [familyId, userId]
    );
    if (memberCheck.rows.length === 0) {
      res.status(403).json({ message: 'Bạn không có quyền xem dữ liệu gia đình này.' });
      return;
    }

    const result = await pool.query(
      `SELECT
         vs.id,
         vs.vaccine_name,
         vs.dose_name,
         vs.scheduled_date,
         vs.status,
         vs.advance_alert_days,
         fm.id AS member_id,
         fm.display_name AS member_name,
         fm.is_dependent
       FROM vaccine_schedules vs
       JOIN family_members fm ON vs.family_member_id = fm.id
       WHERE fm.family_id = $1
         AND vs.status IN ('upcoming', 'overdue', 'scheduled')
         AND vs.scheduled_date <= CURRENT_DATE + INTERVAL '30 days'
       ORDER BY vs.scheduled_date ASC
       LIMIT 10`,
      [familyId]
    );

    // Cập nhật status động
    const items = result.rows.map((row: any) => ({
      ...row,
      status: computeDynamicStatus(row.scheduled_date),
    }));

    res.status(200).json({ upcoming: items });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi lấy danh sách mũi tiêm sắp đến.', error: (error as Error).message });
  }
};

export const getVaccineDiseaseInfo = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (cachedDiseaseInfoRes) {
      res.status(200).json({ diseases: cachedDiseaseInfoRes });
      return;
    }
    const result = await pool.query(
      `SELECT i.disease_key, i.summary, i.transmission, i.concern, i.causative_agent, i.recommended_age,
              i.vaccine_schedule_detail, i.source_url, i.strain_details,
              COALESCE((SELECT json_agg(json_build_object(
                'id', c.id, 'plan_key', c.plan_key, 'disease_name', c.disease_name,
                'vaccine_label', c.vaccine_label, 'dose_order', c.dose_order, 'dose_count', c.dose_count,
                'dose_name', c.dose_name, 'target_age_months', c.target_age_months,
                'target_age_days', c.target_age_days, 'target_age_group', c.target_age_group,
                'route', c.route, 'recurrence_months', c.recurrence_months, 'is_active', c.is_active
              ) ORDER BY c.plan_key, c.dose_order)
              FROM vaccine_schedule_catalog_diseases cd
              JOIN vaccine_schedule_catalog c ON c.id = cd.template_id
              WHERE cd.disease_key = i.disease_key AND c.is_deprecated = FALSE), '[]'::json) AS catalog_templates
       FROM vaccine_disease_info i ORDER BY i.disease_key`
    );
    cachedDiseaseInfoRes = result.rows;
    res.status(200).json({ diseases: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Không thể tải thông tin bệnh.', error: (error as Error).message });
  }
};

export const getVaccineScheduleCatalog = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (cachedCatalogRes) {
      res.status(200).json({ templates: cachedCatalogRes });
      return;
    }
    const result = await pool.query(
      `SELECT c.*,
              COALESCE((SELECT json_agg(json_build_object(
                'disease_key', i.disease_key, 'summary', i.summary, 'causative_agent', i.causative_agent,
                'transmission', i.transmission, 'concern', i.concern, 'source_url', i.source_url
              ) ORDER BY i.disease_key)
              FROM vaccine_schedule_catalog_diseases cd
              JOIN vaccine_disease_info i ON i.disease_key = cd.disease_key
              WHERE cd.template_id = c.id), '[]'::json) AS disease_info
       FROM vaccine_schedule_catalog c
       WHERE c.is_deprecated = FALSE
       ORDER BY c.target_age_months, c.target_age_days, c.disease_name, c.dose_order`
    );
    cachedCatalogRes = result.rows;
    res.status(200).json({ templates: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Không thể tải danh mục lịch tiêm chuẩn.', error: (error as Error).message });
  }
};

export const updateVaccineScheduleCatalog = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { doseCount, doseName, targetAgeMonths, targetAgeDays, targetAgeGroup, route, advanceAlertDays, recurrenceMonths, isActive } = req.body;
  const integers = [doseCount, targetAgeMonths, targetAgeDays ?? 0, advanceAlertDays ?? 1];
  if (integers.some((value) => !Number.isInteger(Number(value))) || Number(doseCount) < 1 || Number(targetAgeMonths) < 0 || Number(targetAgeDays ?? 0) < 0 || !doseName?.trim() || !targetAgeGroup?.trim() || !['injection', 'oral', 'nasal', 'other'].includes(route)) {
    res.status(400).json({ message: 'Thông tin liều, độ tuổi, đường dùng không hợp lệ.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT plan_key FROM vaccine_schedule_catalog WHERE id = $1', [id]);
    if (!current.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ message: 'Không tìm thấy mốc lịch chuẩn.' });
      return;
    }
    await client.query(
      `UPDATE vaccine_schedule_catalog
       SET dose_count = $2, dose_name = $3, target_age_months = $4, target_age_days = $5,
           target_age_group = $6, route = $7, advance_alert_days = $8, recurrence_months = $9,
           is_active = COALESCE($10, is_active), updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [id, Number(doseCount), doseName.trim(), Number(targetAgeMonths), Number(targetAgeDays || 0), targetAgeGroup.trim(), route,
        Number(advanceAlertDays || 1), recurrenceMonths ? Number(recurrenceMonths) : null, typeof isActive === 'boolean' ? isActive : null]
    );
    await client.query('UPDATE vaccine_schedule_catalog SET dose_count = $2, updated_at = CURRENT_TIMESTAMP WHERE plan_key = $1', [current.rows[0].plan_key, Number(doseCount)]);
    const updated = await client.query('SELECT * FROM vaccine_schedule_catalog WHERE id = $1', [id]);
    await client.query('COMMIT');
    res.status(200).json({ template: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: 'Không thể cập nhật mốc lịch chuẩn.', error: (error as Error).message });
  } finally {
    client.release();
  }
};

export const createVaccineScheduleCatalog = async (req: AuthRequest, res: Response): Promise<void> => {
  const { diseaseName, diseaseKeys, planKey, doseOrder, doseCount, doseName, targetAgeMonths, targetAgeDays, targetAgeGroup, route, advanceAlertDays, recurrenceMonths, isActive } = req.body;
  const numeric = [doseOrder, doseCount, targetAgeMonths, targetAgeDays ?? 0, advanceAlertDays ?? 1];
  if (!diseaseName?.trim() || !Array.isArray(diseaseKeys) || !diseaseKeys.length || numeric.some((value) => !Number.isInteger(Number(value))) || Number(doseOrder) < 1 || Number(doseCount) < 1 || Number(targetAgeMonths) < 0 || Number(targetAgeDays ?? 0) < 0 || !doseName?.trim() || !targetAgeGroup?.trim() || !['injection', 'oral', 'nasal', 'other'].includes(route)) {
    res.status(400).json({ message: 'Vui lòng nhập bệnh, liều, tuổi, đường dùng và thông tin map hợp lệ.' });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const info = await client.query('SELECT disease_key FROM vaccine_disease_info WHERE disease_key = ANY($1::varchar[])', [diseaseKeys]);
    if (info.rows.length !== diseaseKeys.length) {
      await client.query('ROLLBACK');
      res.status(400).json({ message: 'Có mã bệnh chưa tồn tại trong danh mục thông tin bệnh.' });
      return;
    }
    const key = `admin::${randomUUID()}`;
    const normalizedPlanKey = planKey?.trim() || `${diseaseName.trim().toLocaleLowerCase('vi')}::custom`;
    const inserted = await client.query(
      `INSERT INTO vaccine_schedule_catalog
       (template_key, plan_key, disease_name, disease_keys, vaccine_label, dose_order, dose_count, dose_name,
        target_age_months, target_age_days, target_age_group, route, advance_alert_days, recurrence_months, is_active)
       VALUES ($1, $2, $3, $4, $3, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [key, normalizedPlanKey, diseaseName.trim(), diseaseKeys, Number(doseOrder), Number(doseCount), doseName.trim(),
        Number(targetAgeMonths), Number(targetAgeDays || 0), targetAgeGroup.trim(), route, Number(advanceAlertDays || 1),
        recurrenceMonths ? Number(recurrenceMonths) : null, isActive !== false]
    );
    for (const diseaseKey of diseaseKeys) {
      await client.query('INSERT INTO vaccine_schedule_catalog_diseases (template_id, disease_key) VALUES ($1, $2)', [inserted.rows[0].id, diseaseKey]);
    }
    await client.query('COMMIT');
    res.status(201).json({ template: inserted.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ message: 'Không thể thêm mốc lịch chuẩn.', error: (error as Error).message });
  } finally {
    client.release();
  }
};

export const createVaccineDiseaseInfo = async (req: AuthRequest, res: Response): Promise<void> => {
  const { diseaseKey, summary, transmission, concern, causativeAgent, recommendedAge, vaccineScheduleDetail, sourceUrl, strainDetails } = req.body;
  if (!diseaseKey?.trim() || !summary?.trim() || !transmission?.trim() || !concern?.trim() || !causativeAgent?.trim() || !recommendedAge?.trim() || !vaccineScheduleDetail?.trim()) {
    res.status(400).json({ message: 'Mã bệnh và các nội dung mô tả chi tiết đều bắt buộc.' });
    return;
  }
  try {
    const result = await pool.query(
      `INSERT INTO vaccine_disease_info
       (disease_key, summary, transmission, concern, causative_agent, recommended_age, vaccine_schedule_detail, source_url, strain_details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING disease_key, summary, transmission, concern, causative_agent, recommended_age, vaccine_schedule_detail, source_url, strain_details`,
      [diseaseKey.trim().toLocaleLowerCase('vi'), summary.trim(), transmission.trim(), concern.trim(), causativeAgent.trim(), recommendedAge.trim(), vaccineScheduleDetail.trim(), sourceUrl?.trim() || null, strainDetails?.trim() || null]
    );
    res.status(201).json({ disease: result.rows[0] });
  } catch (error) {
    const duplicate = (error as any).code === '23505';
    res.status(duplicate ? 409 : 500).json({ message: duplicate ? 'Mã bệnh đã tồn tại.' : 'Không thể thêm thông tin bệnh.' });
  }
};

export const updateVaccineDiseaseInfo = async (req: AuthRequest, res: Response): Promise<void> => {
  const diseaseKey = String(req.params.diseaseKey).toLocaleLowerCase('vi');
  const { summary, transmission, concern, causativeAgent, recommendedAge, vaccineScheduleDetail, sourceUrl, strainDetails } = req.body;
  if (!summary?.trim() || !transmission?.trim() || !concern?.trim() || !causativeAgent?.trim() || !recommendedAge?.trim() || !vaccineScheduleDetail?.trim()) {
    res.status(400).json({ message: 'Các nội dung mô tả chi tiết đều bắt buộc.' });
    return;
  }
  try {
    const result = await pool.query(
      `UPDATE vaccine_disease_info SET summary = $2, transmission = $3, concern = $4,
       causative_agent = $5, recommended_age = $6, vaccine_schedule_detail = $7, source_url = $8, strain_details = $9, updated_at = CURRENT_TIMESTAMP
       WHERE disease_key = $1 RETURNING disease_key, summary, transmission, concern, causative_agent, recommended_age, vaccine_schedule_detail, source_url, strain_details`,
      [diseaseKey, summary.trim(), transmission.trim(), concern.trim(), causativeAgent.trim(), recommendedAge.trim(), vaccineScheduleDetail.trim(), sourceUrl?.trim() || null, strainDetails?.trim() || null]
    );
    if (!result.rows.length) {
      res.status(404).json({ message: 'Không tìm thấy thông tin bệnh.' });
      return;
    }
    res.json({ disease: result.rows[0] });
  } catch {
    res.status(500).json({ message: 'Không thể cập nhật thông tin bệnh.' });
  }
};

export const deleteVaccineDiseaseInfo = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const result = await pool.query('DELETE FROM vaccine_disease_info WHERE disease_key = $1 RETURNING disease_key', [String(req.params.diseaseKey).toLocaleLowerCase('vi')]);
    if (!result.rows.length) {
      res.status(404).json({ message: 'Không tìm thấy thông tin bệnh.' });
      return;
    }
    res.json({ message: 'Đã xóa thông tin bệnh.' });
  } catch {
    res.status(500).json({ message: 'Không thể xóa thông tin bệnh.' });
  }
};
