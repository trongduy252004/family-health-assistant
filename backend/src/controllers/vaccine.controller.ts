import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// TCMR Việt Nam; Thông tư 52/2025/TT-BYT (hiệu lực 15/02/2026).
export const VACCINE_SCHEDULE_SOURCE = { name: 'Bộ Y tế Việt Nam — Thông tư 52/2025/TT-BYT', url: 'https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=185600', version: '2026-02-15' };
export const STANDARD_VACCINE_TEMPLATES = [
  { name: 'Vắc xin lao (BCG)', disease: 'Lao', doseOrder: 1, doseName: 'Mũi duy nhất (trong tháng đầu)', ageMonths: 1, ageGroup: 'Trong tháng đầu', advanceAlertDays: 3 },
  { name: 'Vắc xin viêm gan B sơ sinh', disease: 'Viêm gan B', doseOrder: 1, doseName: 'Liều sơ sinh (trong 24 giờ đầu)', ageMonths: 0, ageGroup: 'Sơ sinh', advanceAlertDays: 1 },
  { name: 'Vắc xin phối hợp 5 trong 1 (DPT-VGB-Hib)', disease: 'Bạch hầu, ho gà, uốn ván, viêm gan B, Hib', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 2, ageGroup: '2 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt uống (OPV)', disease: 'Bại liệt', doseOrder: 1, doseName: 'Uống lần 1', ageMonths: 2, ageGroup: '2 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin Rota (uống)', disease: 'Tiêu chảy do vi rút Rota', doseOrder: 1, doseName: 'Uống lần 1', ageMonths: 2, ageGroup: '2 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin phế cầu (PCV)', disease: 'Bệnh do phế cầu', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 2, ageGroup: '2 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin phối hợp 5 trong 1 (DPT-VGB-Hib)', disease: 'Bạch hầu, ho gà, uốn ván, viêm gan B, Hib', doseOrder: 2, doseName: 'Mũi 2', ageMonths: 3, ageGroup: '3 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt uống (OPV)', disease: 'Bại liệt', doseOrder: 2, doseName: 'Uống lần 2', ageMonths: 3, ageGroup: '3 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin phối hợp 5 trong 1 (DPT-VGB-Hib)', disease: 'Bạch hầu, ho gà, uốn ván, viêm gan B, Hib', doseOrder: 3, doseName: 'Mũi 3', ageMonths: 4, ageGroup: '4 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt uống (OPV)', disease: 'Bại liệt', doseOrder: 3, doseName: 'Uống lần 3', ageMonths: 4, ageGroup: '4 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt tiêm (IPV)', disease: 'Bại liệt', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 5, ageGroup: '5 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin Rota (uống)', disease: 'Tiêu chảy do vi rút Rota', doseOrder: 2, doseName: 'Uống lần 2 (hoàn thành trước 6 tháng)', ageMonths: 3, ageGroup: '3 tháng tuổi', advanceAlertDays: 3 },
  { name: 'Vắc xin sởi', disease: 'Sởi', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 9, ageGroup: '9 tháng tuổi', advanceAlertDays: 7 },
  { name: 'Vắc xin bại liệt tiêm (IPV)', disease: 'Bại liệt', doseOrder: 2, doseName: 'Mũi 2', ageMonths: 9, ageGroup: '9 tháng tuổi', advanceAlertDays: 7 },
  { name: 'Vắc xin viêm não Nhật Bản', disease: 'Viêm não Nhật Bản', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 12, ageGroup: 'Đủ 1 tuổi', advanceAlertDays: 7 },
  { name: 'Vắc xin viêm não Nhật Bản', disease: 'Viêm não Nhật Bản', doseOrder: 2, doseName: 'Mũi 2 (sau mũi 1 từ 1–2 tuần)', ageMonths: 12, ageDays: 14, ageGroup: '1 tuổi + 1–2 tuần', advanceAlertDays: 7 },
  { name: 'Vắc xin phế cầu (PCV)', disease: 'Bệnh do phế cầu', doseOrder: 2, doseName: 'Mũi 2 (ít nhất 2 tháng sau mũi 1)', ageMonths: 4, ageGroup: '4 tháng tuổi hoặc theo lịch cơ sở tiêm', advanceAlertDays: 7 },
  { name: 'Vắc xin phối hợp có thành phần sởi và rubella', disease: 'Sởi, rubella', doseOrder: 2, doseName: 'Mũi nhắc', ageMonths: 18, ageGroup: '18 tháng tuổi', advanceAlertDays: 7 },
  { name: 'Vắc xin phối hợp có thành phần bạch hầu, ho gà, uốn ván', disease: 'Bạch hầu, ho gà, uốn ván', doseOrder: 4, doseName: 'Mũi nhắc', ageMonths: 18, ageGroup: '18 tháng tuổi', advanceAlertDays: 7 },
  { name: 'Vắc xin viêm não Nhật Bản', disease: 'Viêm não Nhật Bản', doseOrder: 3, doseName: 'Mũi 3 (1 năm sau mũi 1)', ageMonths: 24, ageGroup: '2 tuổi', advanceAlertDays: 7 },
  { name: 'Vắc xin phối hợp có thành phần bạch hầu giảm liều', disease: 'Bạch hầu, uốn ván, ho gà (tùy loại vắc xin)', doseOrder: 5, doseName: 'Mũi nhắc lần 2', ageMonths: 84, ageGroup: '7 tuổi', advanceAlertDays: 14 },
  { name: 'Vắc xin phối hợp bạch hầu-ho gà-uốn ván (Tdap)', disease: 'Bạch hầu, ho gà, uốn ván', doseOrder: 6, doseName: 'Mũi nhắc tuổi thiếu niên', ageMonths: 120, ageGroup: '10–13 tuổi', advanceAlertDays: 14, recurrenceMonths: 120 },
  // Các mốc tham khảo theo danh mục bệnh viện người dùng cung cấp.
  // Các dòng có nhãn dịch vụ/tuỳ chọn là lựa chọn thay thế theo sản phẩm, không phải tiêm cộng dồn.
  { name: 'Vắc xin 6 trong 1 (nhắc DTaP-HepB-Hib)', disease: 'Bạch hầu, ho gà, uốn ván, viêm gan B, Hib', doseOrder: 4, doseName: 'Mũi nhắc (lựa chọn phác đồ 6 trong 1)', ageMonths: 18, ageGroup: '18 tháng • phác đồ dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin phối hợp 4 trong 1 (DTaP-IPV)', disease: 'Bạch hầu, ho gà, uốn ván, bại liệt', doseOrder: 5, doseName: 'Mũi nhắc tiền học đường', ageMonths: 48, ageGroup: '4–6 tuổi • phác đồ dịch vụ', advanceAlertDays: 14 },
  { name: 'Vắc xin Hib đơn giá (chỉ khi chưa đủ Hib trong vắc xin phối hợp)', disease: 'Bệnh do Hib', doseOrder: 1, doseName: 'Liều 1', ageMonths: 2, ageGroup: 'Lựa chọn thay thế • 2 đến dưới 12 tháng', advanceAlertDays: 3 },
  { name: 'Vắc xin Hib đơn giá (chỉ khi chưa đủ Hib trong vắc xin phối hợp)', disease: 'Bệnh do Hib', doseOrder: 2, doseName: 'Liều 2 (cách liều trước tối thiểu 8 tuần)', ageMonths: 4, ageGroup: 'Lựa chọn thay thế • 2 đến dưới 12 tháng', advanceAlertDays: 3 },
  { name: 'Vắc xin Hib đơn giá (chỉ khi chưa đủ Hib trong vắc xin phối hợp)', disease: 'Bệnh do Hib', doseOrder: 3, doseName: 'Liều 3 (cách liều trước tối thiểu 8 tuần)', ageMonths: 6, ageGroup: 'Lựa chọn thay thế • 2 đến dưới 12 tháng', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt tiêm (IPV, phác đồ dịch vụ)', disease: 'Bại liệt', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 2, ageGroup: 'Lựa chọn dịch vụ thay OPV/IPV của TCMR', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt tiêm (IPV, phác đồ dịch vụ)', disease: 'Bại liệt', doseOrder: 2, doseName: 'Mũi 2', ageMonths: 3, ageGroup: 'Lựa chọn dịch vụ thay OPV/IPV của TCMR', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt tiêm (IPV, phác đồ dịch vụ)', disease: 'Bại liệt', doseOrder: 3, doseName: 'Mũi 3', ageMonths: 4, ageGroup: 'Lựa chọn dịch vụ thay OPV/IPV của TCMR', advanceAlertDays: 3 },
  { name: 'Vắc xin bại liệt tiêm (IPV, phác đồ dịch vụ)', disease: 'Bại liệt', doseOrder: 4, doseName: 'Mũi nhắc', ageMonths: 18, ageGroup: 'Lựa chọn dịch vụ thay OPV/IPV của TCMR', advanceAlertDays: 7 },
  { name: 'Vắc xin Rotarix (uống)', disease: 'Tiêu chảy do Rotavirus', doseOrder: 1, doseName: 'Liều 1 (từ 6 tuần tuổi)', ageMonths: 0, ageDays: 42, ageGroup: 'Phác đồ Rotarix • lựa chọn dịch vụ', advanceAlertDays: 3 },
  { name: 'Vắc xin Rotarix (uống)', disease: 'Tiêu chảy do Rotavirus', doseOrder: 2, doseName: 'Liều 2 (cách liều 1 ít nhất 4 tuần)', ageMonths: 2, ageGroup: 'Phác đồ Rotarix • hoàn tất trước 24 tuần', advanceAlertDays: 3 },
  { name: 'Vắc xin Rota (Rotateq, uống)', disease: 'Tiêu chảy do Rotavirus', doseOrder: 1, doseName: 'Liều 1 (7–12 tuần tuổi)', ageMonths: 2, ageGroup: 'Phác đồ Rotateq • lựa chọn dịch vụ', advanceAlertDays: 3 },
  { name: 'Vắc xin Rota (Rotateq, uống)', disease: 'Tiêu chảy do Rotavirus', doseOrder: 2, doseName: 'Liều 2 (cách liều trước ít nhất 1 tháng)', ageMonths: 3, ageGroup: 'Phác đồ Rotateq • hoàn tất trước 32 tuần', advanceAlertDays: 3 },
  { name: 'Vắc xin Rota (Rotateq, uống)', disease: 'Tiêu chảy do Rotavirus', doseOrder: 3, doseName: 'Liều 3 (cách liều trước ít nhất 1 tháng)', ageMonths: 4, ageGroup: 'Phác đồ Rotateq • hoàn tất trước 32 tuần', advanceAlertDays: 3 },
  { name: 'Vắc xin phế cầu (PCV, phác đồ 3+1 tham khảo)', disease: 'Bệnh do phế cầu', doseOrder: 3, doseName: 'Mũi 3 (cách mũi 2 tối thiểu 1 tháng)', ageMonths: 4, ageGroup: 'Lựa chọn dịch vụ • theo sản phẩm', advanceAlertDays: 3 },
  { name: 'Vắc xin phế cầu (PCV, phác đồ 3+1 tham khảo)', disease: 'Bệnh do phế cầu', doseOrder: 4, doseName: 'Mũi nhắc (ít nhất 6 tháng sau mũi 3)', ageMonths: 12, ageGroup: 'Lựa chọn dịch vụ • theo sản phẩm', advanceAlertDays: 7 },
  { name: 'Vắc xin cúm mùa', disease: 'Cúm mùa', doseOrder: 1, doseName: 'Liều đầu tiên', ageMonths: 6, ageGroup: 'Từ 6 tháng • nhắc hằng năm theo cơ sở tiêm', advanceAlertDays: 7 },
  { name: 'Vắc xin cúm mùa', disease: 'Cúm mùa', doseOrder: 2, doseName: 'Liều 2 (nếu là lần đầu tiêm, cách liều 1 ít nhất 1 tháng)', ageMonths: 7, ageGroup: 'Lần đầu tiêm khi trẻ dưới 9 tuổi', advanceAlertDays: 7, recurrenceMonths: 12 },
  { name: 'Vắc xin não mô cầu BC', disease: 'Bệnh do não mô cầu nhóm B và C', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 6, ageGroup: 'Từ 6 tháng • phác đồ dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin não mô cầu BC', disease: 'Bệnh do não mô cầu nhóm B và C', doseOrder: 2, doseName: 'Mũi 2 (sau 6–8 tuần)', ageMonths: 8, ageGroup: 'Phác đồ dịch vụ', advanceAlertDays: 7, recurrenceMonths: 36 },
  { name: 'Vắc xin sởi-quai bị-rubella (MMR)', disease: 'Sởi, quai bị, rubella', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 15, ageGroup: 'Từ 12 tháng • lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin sởi-quai bị-rubella (MMR)', disease: 'Sởi, quai bị, rubella', doseOrder: 2, doseName: 'Mũi nhắc (sau khoảng 4 năm)', ageMonths: 63, ageGroup: 'Lựa chọn dịch vụ • 4–6 tuổi', advanceAlertDays: 14 },
  { name: 'Vắc xin viêm não Nhật Bản (Imojev)', disease: 'Viêm não Nhật Bản', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 9, ageGroup: 'Phác đồ Imojev • lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin viêm não Nhật Bản (Imojev)', disease: 'Viêm não Nhật Bản', doseOrder: 2, doseName: 'Mũi 2 (sau 1–2 năm)', ageMonths: 21, ageGroup: 'Phác đồ Imojev • lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin thủy đậu', disease: 'Thủy đậu', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 12, ageGroup: 'Từ 12 tháng • phác đồ tùy sản phẩm', advanceAlertDays: 7 },
  { name: 'Vắc xin thủy đậu', disease: 'Thủy đậu', doseOrder: 2, doseName: 'Mũi 2 (nếu sản phẩm/độ tuổi yêu cầu)', ageMonths: 15, ageGroup: 'Phác đồ tùy sản phẩm', advanceAlertDays: 7 },
  { name: 'Vắc xin viêm gan A', disease: 'Viêm gan A', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 12, ageGroup: 'Từ 12 tháng • lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin viêm gan A', disease: 'Viêm gan A', doseOrder: 2, doseName: 'Mũi 2 (theo khoảng cách của sản phẩm)', ageMonths: 18, ageGroup: 'Lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin phối hợp viêm gan A+B', disease: 'Viêm gan A và B', doseOrder: 1, doseName: 'Liều 1', ageMonths: 12, ageGroup: 'Từ 12 tháng • lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin phối hợp viêm gan A+B', disease: 'Viêm gan A và B', doseOrder: 2, doseName: 'Liều 2 (sau 6 tháng)', ageMonths: 18, ageGroup: 'Lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin não mô cầu ACWY', disease: 'Bệnh do não mô cầu A, C, W, Y', doseOrder: 1, doseName: 'Mũi 1', ageMonths: 24, ageGroup: 'Từ 2 tuổi • lựa chọn dịch vụ', advanceAlertDays: 7 },
  { name: 'Vắc xin thương hàn', disease: 'Thương hàn', doseOrder: 1, doseName: 'Mũi 1 (khi có chỉ định/nguy cơ)', ageMonths: 24, ageGroup: 'Từ 2 tuổi • không phải lịch thường quy', advanceAlertDays: 7 },
  { name: 'Vắc xin HPV (Gardasil, phác đồ 3 liều tham khảo)', disease: 'Bệnh do HPV', doseOrder: 1, doseName: 'Liều 1', ageMonths: 108, ageGroup: 'Từ 9 tuổi • cần xác nhận loại vắc xin', advanceAlertDays: 14 },
  { name: 'Vắc xin HPV (Gardasil, phác đồ 3 liều tham khảo)', disease: 'Bệnh do HPV', doseOrder: 2, doseName: 'Liều 2 (sau 2 tháng)', ageMonths: 110, ageGroup: 'Phác đồ tham khảo', advanceAlertDays: 14 },
  { name: 'Vắc xin HPV (Gardasil, phác đồ 3 liều tham khảo)', disease: 'Bệnh do HPV', doseOrder: 3, doseName: 'Liều 3 (sau liều 2 khoảng 4 tháng)', ageMonths: 114, ageGroup: 'Phác đồ tham khảo', advanceAlertDays: 14 },
];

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
function computeDynamicStatus(scheduledDate: string): 'overdue' | 'upcoming' | 'scheduled' {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sched = new Date(scheduledDate);
  sched.setHours(0, 0, 0, 0);
  if (sched < now) return 'overdue';
  const diffDays = Math.floor((sched.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) return 'upcoming';
  return 'scheduled';
}

/**
 * Kiểm tra user có quyền truy cập thành viên trong gia đình không
 */
async function checkMemberAccess(memberId: string, userId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT fm.id FROM family_members fm
     WHERE fm.id = $1
     AND fm.family_id IN (
       SELECT family_id FROM family_members WHERE user_id = $2 OR managed_by = $2
     )`,
    [memberId, userId]
  );
  return res.rows.length > 0;
}

/**
 * 1. Lấy danh sách lộ trình tiêm chủng của thành viên.
 * KHÔNG tự sinh lịch khi chưa có — trả về needsBirthDate nếu thiếu DOB.
 * KHÔNG tự đánh dấu mũi là completed.
 */
export const getMemberVaccineSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  const { memberId } = req.params;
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

    // Kiểm tra xem đã có lịch tiêm trong DB chưa
    const existing = await pool.query(
      `SELECT vs.*, fm.display_name AS member_name
       FROM vaccine_schedules vs
       JOIN family_members fm ON vs.family_member_id = fm.id
       WHERE vs.family_member_id = $1
       ORDER BY vs.scheduled_date ASC, vs.target_age_months ASC`,
      [memberId]
    );

    if (existing.rows.length > 0) {
      // Cập nhật trạng thái động cho các mũi chưa tiêm — KHÔNG thay đổi mũi completed
      const items = existing.rows.map((row) => {
        if (row.status !== 'completed') {
          row.status = computeDynamicStatus(row.scheduled_date);
        }
        return row;
      });

      res.status(200).json({ vaccines: items, needsBirthDate: false });
      return;
    }

    // Chưa có lịch — kiểm tra DOB trước khi cho phép tạo
    const dob = member.date_of_birth ? new Date(member.date_of_birth) : null;
    if (!dob || isNaN(dob.getTime())) {
      // Thiếu DOB — yêu cầu FE hỏi phụ huynh nhập ngày sinh
      res.status(200).json({
        vaccines: [],
        needsBirthDate: true,
        memberName: member.display_name,
        message: `Vui lòng nhập ngày sinh của ${member.display_name} để tạo lịch tiêm chủng.`,
      });
      return;
    }

    // Có DOB — tự động sinh lịch lần đầu (không đánh dấu completed giả)
    const items = [];
    for (const t of STANDARD_VACCINE_TEMPLATES) {
      const scheduledDate = addMonthsToDate(dob, t.ageMonths, t.ageDays || 0);
      const status = computeDynamicStatus(scheduledDate);

      const insertRes = await pool.query(
        `INSERT INTO vaccine_schedules (
          family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
          target_age_months, target_age_group, scheduled_date, status, advance_alert_days, recurrence_months
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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
        ]
      );
      items.push(insertRes.rows[0]);
    }

    res.status(200).json({ vaccines: items, needsBirthDate: false });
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
  const { memberId } = req.params;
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

    // Lấy danh sách mũi đã completed — cần bảo toàn
    const completedRes = await pool.query(
      `SELECT vaccine_name, disease_prevented, dose_order, target_age_group FROM vaccine_schedules
       WHERE family_member_id = $1 AND status = 'completed'`,
      [memberId]
    );
    const completedSet = new Set(
      completedRes.rows.flatMap((r: any) => [
        `${r.vaccine_name}__${r.dose_order}__${r.target_age_group || ''}`,
        `${r.disease_prevented}__${r.dose_order}__${r.target_age_group || ''}`,
      ])
    );

    // Chỉ xóa các mũi CHƯA ghi nhận (status != 'completed')
    await pool.query(
      `DELETE FROM vaccine_schedules WHERE family_member_id = $1 AND status != 'completed'`,
      [memberId]
    );

    // Cập nhật date_of_birth trong family_members
    await pool.query(
      `UPDATE family_members SET date_of_birth = $1 WHERE id = $2`,
      [birthDate, memberId]
    );

    const items = [];
    for (const t of STANDARD_VACCINE_TEMPLATES) {
      const key = `${t.disease}__${t.doseOrder}__${t.ageGroup}`;
      // Bỏ qua nếu mũi này đã được ghi nhận completed
      if (completedSet.has(key)) continue;

      const scheduledDate = addMonthsToDate(baseDob, t.ageMonths, t.ageDays || 0);
      const status = computeDynamicStatus(scheduledDate);

      const resInsert = await pool.query(
        `INSERT INTO vaccine_schedules (
          family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
          target_age_months, target_age_group, scheduled_date, status, advance_alert_days, recurrence_months
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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
        ]
      );
      items.push(resInsert.rows[0]);
    }

    res.status(201).json({
      message: `Đã sinh lộ trình tiêm chủng thành công! ${completedSet.size} mũi đã tiêm được giữ nguyên.`,
      vaccines: items,
      preservedCount: completedSet.size,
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
  const { id } = req.params;
  const { administeredDate, administeredLocation, batchNumber, notes, status } = req.body;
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
    if (!(await checkMemberAccess(memberId, userId!))) {
      res.status(403).json({ message: 'Bạn không có quyền ghi nhận mũi tiêm này.' });
      return;
    }

    if (!administeredDate) {
      res.status(400).json({ message: 'Vui lòng nhập ngày tiêm thực tế.' });
      return;
    }

    const newStatus = status || 'completed';

    const result = await pool.query(
      `UPDATE vaccine_schedules SET
        status = $1,
        administered_date = $2,
        administered_location = COALESCE($3, administered_location),
        batch_number = COALESCE($4, batch_number),
        notes = COALESCE($5, notes),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING *`,
      [newStatus, administeredDate, administeredLocation || null, batchNumber || null, notes || null, id]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy mũi tiêm để cập nhật.' });
      return;
    }

    const currentShot = shotRes.rows[0];
    if (newStatus === 'completed' && currentShot.recurrence_months > 0) {
      const nextDoseOrder = Number(currentShot.dose_order) + 1;
      const nextExists = await pool.query(
        `SELECT id FROM vaccine_schedules WHERE family_member_id = $1 AND vaccine_name = $2 AND dose_order = $3 AND target_age_group IS NOT DISTINCT FROM $4 LIMIT 1`,
        [memberId, currentShot.vaccine_name, nextDoseOrder, currentShot.target_age_group]
      );
      if (nextExists.rows.length === 0) {
        const nextDate = addMonthsToIsoDate(administeredDate, Number(currentShot.recurrence_months));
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
    scheduledDate,
    administeredDate,
    administeredLocation,
    batchNumber,
    notes,
    status,
  } = req.body;
  const userId = req.user?.userId;

  if (!familyMemberId || !vaccineName || !scheduledDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên, tên vắc-xin và ngày hẹn tiêm.' });
    return;
  }

  try {
    // Kiểm tra quyền truy cập
    if (!(await checkMemberAccess(familyMemberId, userId!))) {
      res.status(403).json({ message: 'Bạn không có quyền thêm mũi tiêm cho thành viên này.' });
      return;
    }

    const result = await pool.query(
      `INSERT INTO vaccine_schedules (
        family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
        target_age_group, scheduled_date, status, administered_date, administered_location, batch_number, notes
      ) VALUES ($1, $2, $3, 1, $4, 'Tùy chỉnh', $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        familyMemberId,
        vaccineName.trim(),
        diseasePrevented ? diseasePrevented.trim() : 'Phòng bệnh truyền nhiễm',
        doseName ? doseName.trim() : 'Mũi tiêm bổ sung',
        scheduledDate,
        status || (administeredDate ? 'completed' : 'scheduled'),
        administeredDate || null,
        administeredLocation ? administeredLocation.trim() : null,
        batchNumber ? batchNumber.trim() : null,
        notes ? notes.trim() : null,
      ]
    );

    res.status(201).json({
      message: 'Thêm mũi tiêm thành công!',
      vaccine: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi thêm mũi tiêm.', error: (error as Error).message });
  }
};

/**
 * 5. Xóa mũi tiêm — có kiểm tra quyền và không cho xóa mũi đã completed
 */
export const deleteVaccine = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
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

    if (!(await checkMemberAccess(family_member_id, userId!))) {
      res.status(403).json({ message: 'Bạn không có quyền xóa mũi tiêm này.' });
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
  const { familyId } = req.params;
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
    const result = await pool.query(
      `SELECT disease_key, summary, transmission, concern, causative_agent, recommended_age, vaccine_schedule_detail, source_url, strain_details
       FROM vaccine_disease_info ORDER BY disease_key`
    );
    res.status(200).json({ diseases: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Không thể tải thông tin bệnh.', error: (error as Error).message });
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
  const diseaseKey = req.params.diseaseKey.toLocaleLowerCase('vi');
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
    const result = await pool.query('DELETE FROM vaccine_disease_info WHERE disease_key = $1 RETURNING disease_key', [req.params.diseaseKey.toLocaleLowerCase('vi')]);
    if (!result.rows.length) {
      res.status(404).json({ message: 'Không tìm thấy thông tin bệnh.' });
      return;
    }
    res.json({ message: 'Đã xóa thông tin bệnh.' });
  } catch {
    res.status(500).json({ message: 'Không thể xóa thông tin bệnh.' });
  }
};
