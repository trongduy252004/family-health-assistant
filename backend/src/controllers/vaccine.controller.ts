import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

// Danh mục phác đồ tiêm chủng y tế chuẩn (Bộ Y Tế Việt Nam & WHO)
export const STANDARD_VACCINE_TEMPLATES = [
  // 1. Sơ sinh (0 tháng)
  {
    name: 'Vắc-xin Viêm gan B sơ sinh (HepB)',
    disease: 'Viêm gan B lây truyền mẹ sang con',
    doseOrder: 1,
    doseName: 'Mũi 1 (Trong 24 giờ đầu sau sinh)',
    ageMonths: 0,
    ageGroup: 'Sơ sinh',
    advanceAlertDays: 1,
  },
  {
    name: 'Vắc-xin Lao (BCG)',
    disease: 'Bệnh Lao màng não, Lao phổi',
    doseOrder: 1,
    doseName: 'Mũi duy nhất (Trong tháng đầu)',
    ageMonths: 0,
    ageGroup: 'Sơ sinh',
    advanceAlertDays: 3,
  },

  // 2. Tròn 2 tháng tuổi
  {
    name: 'Vắc-xin 6 trong 1 (Infanrix Hexa / Hexaxim)',
    disease: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 2,
    ageGroup: '2 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin Phế cầu khuẩn (Synflorix / Prevenar 13)',
    disease: 'Viêm phổi, Viêm màng não, Viêm tai giữa do phế cầu',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 2,
    ageGroup: '2 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin phòng Tiêu chảy cấp do Rotavirus (Rotarix / Rotateq)',
    disease: 'Tiêu chảy cấp mất nước do virus Rota',
    doseOrder: 1,
    doseName: 'Liều uống 1',
    ageMonths: 2,
    ageGroup: '2 tháng tuổi',
    advanceAlertDays: 3,
  },

  // 3. Tròn 3 tháng tuổi
  {
    name: 'Vắc-xin 6 trong 1 (Infanrix Hexa / Hexaxim)',
    disease: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B',
    doseOrder: 2,
    doseName: 'Mũi 2',
    ageMonths: 3,
    ageGroup: '3 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin phòng Tiêu chảy cấp do Rotavirus',
    disease: 'Tiêu chảy cấp do virus Rota',
    doseOrder: 2,
    doseName: 'Liều uống 2',
    ageMonths: 3,
    ageGroup: '3 tháng tuổi',
    advanceAlertDays: 3,
  },

  // 4. Tròn 4 tháng tuổi
  {
    name: 'Vắc-xin 6 trong 1 (Infanrix Hexa / Hexaxim)',
    disease: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B',
    doseOrder: 3,
    doseName: 'Mũi 3',
    ageMonths: 4,
    ageGroup: '4 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin Phế cầu khuẩn (Synflorix / Prevenar 13)',
    disease: 'Viêm phổi, Viêm màng não do phế cầu',
    doseOrder: 2,
    doseName: 'Mũi 2',
    ageMonths: 4,
    ageGroup: '4 tháng tuổi',
    advanceAlertDays: 3,
  },

  // 5. Tròn 6 tháng tuổi
  {
    name: 'Vắc-xin Cúm mùa tứ giá (Vaxigrip Tetra / Influvac)',
    disease: 'Cúm mùa các chủng A/H1N1, A/H3N2, B',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 6,
    ageGroup: '6 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin Não mô cầu nhóm B+C (VA-MENGOC-BC)',
    disease: 'Viêm màng não mủ do vi khuẩn não mô cầu B+C',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 6,
    ageGroup: '6 tháng tuổi',
    advanceAlertDays: 3,
  },

  // 6. Tròn 9 tháng tuổi
  {
    name: 'Vắc-xin Sởi - Quai bị - Rubella (MMR II) / Sởi đơn',
    disease: 'Bệnh Sởi, Quai bị, Rubella',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 9,
    ageGroup: '9 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin Viêm não Nhật Bản tái tổ hợp (Imojev)',
    disease: 'Viêm não Nhật Bản',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 9,
    ageGroup: '9 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin Thủy đậu (Varilrix / Varivax)',
    disease: 'Bệnh Trái rạ / Thủy đậu',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 9,
    ageGroup: '9 tháng tuổi',
    advanceAlertDays: 3,
  },

  // 7. Tròn 12 tháng tuổi (1 tuổi)
  {
    name: 'Vắc-xin Phế cầu khuẩn (Synflorix / Prevenar 13)',
    disease: 'Viêm phổi, Viêm màng não phế cầu',
    doseOrder: 3,
    doseName: 'Mũi 3 (Mũi nhắc lại)',
    ageMonths: 12,
    ageGroup: '12 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin Viêm gan A (Avaxim / Hiberix)',
    disease: 'Bệnh Viêm gan siêu vi A',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 12,
    ageGroup: '12 tháng tuổi',
    advanceAlertDays: 3,
  },
  {
    name: 'Vắc-xin Não mô cầu cộng hợp 4 nhóm A, C, Y, W-135 (Menactra)',
    disease: 'Viêm màng não mủ do não mô cầu ACYW',
    doseOrder: 1,
    doseName: 'Mũi 1',
    ageMonths: 12,
    ageGroup: '12 tháng tuổi',
    advanceAlertDays: 3,
  },

  // 8. 18 - 24 tháng tuổi
  {
    name: 'Vắc-xin 6 trong 1 (Infanrix Hexa / Hexaxim)',
    disease: 'Bạch hầu, Ho gà, Uốn ván, Bại liệt, Hib, Viêm gan B',
    doseOrder: 4,
    doseName: 'Mũi 4 (Mũi nhắc lại 18 tháng)',
    ageMonths: 18,
    ageGroup: '18-24 tháng tuổi',
    advanceAlertDays: 7,
  },
  {
    name: 'Vắc-xin Viêm não Nhật Bản (Imojev)',
    disease: 'Viêm não Nhật Bản',
    doseOrder: 2,
    doseName: 'Mũi 2 (Nhắc lại sau 1 năm)',
    ageMonths: 21,
    ageGroup: '18-24 tháng tuổi',
    advanceAlertDays: 7,
  },

  // 9. Tiền học đường (4 - 6 tuổi)
  {
    name: 'Vắc-xin 4 trong 1 Bạch hầu - Ho gà - Uốn ván - Bại liệt (Tetraxim)',
    disease: 'Phòng 4 bệnh truyền nhiễm nguy hiểm',
    doseOrder: 5,
    doseName: 'Mũi nhắc tiền học đường',
    ageMonths: 48,
    ageGroup: '4-6 tuổi',
    advanceAlertDays: 7,
  },
  {
    name: 'Vắc-xin Sởi - Quai bị - Rubella (MMR II)',
    disease: 'Sởi, Quai bị, Rubella',
    doseOrder: 2,
    doseName: 'Mũi 2 (Nhắc lại tiền học đường)',
    ageMonths: 54,
    ageGroup: '4-6 tuổi',
    advanceAlertDays: 7,
  },

  // 10. Thanh thiếu niên & Người lớn (9 - 26 tuổi)
  {
    name: 'Vắc-xin HPV 9 chủng (Gardasil 9)',
    disease: 'Ung thư cổ tử cung, ung thư vòm họng, sùi mào gà',
    doseOrder: 1,
    doseName: 'Mũi 1 (9-26 tuổi)',
    ageMonths: 108, // 9 tuổi
    ageGroup: '9-26 tuổi',
    advanceAlertDays: 7,
  },

  // 11. Người trưởng thành & Người cao tuổi (>= 50 tuổi)
  {
    name: 'Vắc-xin Cúm mùa tứ giá hàng năm',
    disease: 'Phòng biến chứng viêm phổi do Cúm',
    doseOrder: 1,
    doseName: 'Tiêm nhắc định kỳ hàng năm',
    ageMonths: 600, // 50 tuổi
    ageGroup: 'Người lớn & Người già',
    advanceAlertDays: 7,
  },
  {
    name: 'Vắc-xin Phế cầu khuẩn người lớn (Prevenar 13 / Pneumovax 23)',
    disease: 'Viêm phổi phế cầu người lớn tuổi và bệnh nền',
    doseOrder: 1,
    doseName: 'Mũi phòng viêm phổi người cao tuổi',
    ageMonths: 600,
    ageGroup: 'Người lớn & Người già',
    advanceAlertDays: 7,
  },
  {
    name: 'Vắc-xin Uốn ván - Bạch hầu nhắc lại (Td / Adacel)',
    disease: 'Uốn ván, Bạch hầu',
    doseOrder: 1,
    doseName: 'Tiêm nhắc lại mỗi 10 năm',
    ageMonths: 600,
    ageGroup: 'Người lớn & Người già',
    advanceAlertDays: 7,
  },
  {
    name: 'Vắc-xin Zona thần kinh (Shingrix)',
    disease: 'Bệnh Giời leo / Đau dây thần kinh hậu Zona',
    doseOrder: 1,
    doseName: 'Mũi 1 (2 liều cách nhau 2-6 tháng)',
    ageMonths: 600,
    ageGroup: 'Người lớn & Người già',
    advanceAlertDays: 7,
  },
];

/**
 * Tính toán ngày tiêm dự kiến dựa theo Ngày sinh + Số tháng tuổi
 */
function addMonthsToDate(baseDate: Date, months: number): string {
  const d = new Date(baseDate);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().split('T')[0];
}

/**
 * 1. Lấy danh sách lộ trình tiêm chủng của thành viên
 * Tự động tạo lộ trình nếu thành viên chưa từng có dữ liệu!
 */
export const getMemberVaccineSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  const { memberId } = req.params;

  try {
    // 1. Kiểm tra xem đã có lịch tiêm trong DB chưa
    const existing = await pool.query(
      `SELECT vs.*, fm.display_name AS member_name
       FROM vaccine_schedules vs
       JOIN family_members fm ON vs.family_member_id = fm.id
       WHERE vs.family_member_id = $1
       ORDER BY vs.scheduled_date ASC, vs.target_age_months ASC`,
      [memberId]
    );

    if (existing.rows.length > 0) {
      // Cập nhật trạng thái động cho các mũi chưa tiêm (overdue hoặc upcoming)
      const now = new Date();
      now.setHours(0, 0, 0, 0);

      const items = existing.rows.map((row) => {
        if (row.status !== 'completed') {
          const sched = new Date(row.scheduled_date);
          sched.setHours(0, 0, 0, 0);
          if (sched < now) {
            row.status = 'overdue'; // Đã quá ngày hẹn mà chưa tiêm
          } else {
            const diffDays = Math.floor((sched.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            if (diffDays <= 30) {
              row.status = 'upcoming'; // Đến hẹn trong vòng 30 ngày
            } else {
              row.status = 'scheduled'; // Đã lên lịch trong tương lai
            }
          }
        }
        return row;
      });

      res.status(200).json({ vaccines: items });
      return;
    }

    // 2. Nếu chưa có, tự động sinh lộ trình từ Ngày sinh của thành viên!
    const memberRes = await pool.query(
      `SELECT fm.id, fm.display_name, fm.relationship, u.date_of_birth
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
    let dob = member.date_of_birth ? new Date(member.date_of_birth) : null;

    // Giả lập ngày sinh mặc định nếu không có ngày sinh cụ thể
    if (!dob || isNaN(dob.getTime())) {
      if (member.relationship?.includes('Con') || member.relationship?.includes('Cháu')) {
        dob = new Date(2024, 7, 15); // Bé 2 tuổi
      } else if (member.relationship?.includes('Ông') || member.relationship?.includes('Bà')) {
        dob = new Date(1951, 2, 10); // Người cao tuổi 75 tuổi
      } else {
        dob = new Date(1982, 4, 15); // Người lớn 44 tuổi
      }
    }

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const generatedItems = [];
    for (const t of STANDARD_VACCINE_TEMPLATES) {
      const scheduledDate = addMonthsToDate(dob, t.ageMonths);
      const sched = new Date(scheduledDate);
      sched.setHours(0, 0, 0, 0);

      let status = 'scheduled';
      let administeredDate = null;
      let administeredLocation = null;
      let batchNumber = null;

      // Với các mũi trong quá khứ của trẻ hoặc người lớn, mặc định đã tiêm một số mũi cơ bản
      if (sched < now) {
        // Nếu mũi đã quá xa (> 6 tháng trước), giả lập đã tiêm trong sổ y bạ
        const monthsPassed = Math.floor((now.getTime() - sched.getTime()) / (1000 * 60 * 60 * 24 * 30));
        if (monthsPassed >= 3) {
          status = 'completed';
          administeredDate = scheduledDate;
          administeredLocation = 'Trung tâm Tiêm chủng VNVC';
          batchNumber = `VNVC-${Math.floor(100000 + Math.random() * 900000)}`;
        } else {
          status = 'overdue';
        }
      } else {
        const diffDays = Math.floor((sched.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 30) {
          status = 'upcoming';
        }
      }

      const insertRes = await pool.query(
        `INSERT INTO vaccine_schedules (
          family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
          target_age_months, target_age_group, scheduled_date, status, administered_date,
          administered_location, batch_number, advance_alert_days
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING *`,
        [
          memberId,
          t.name,
          t.disease,
          t.doseOrder,
          t.doseName,
          t.ageMonths,
          t.ageGroup,
          scheduledDate,
          status,
          administeredDate,
          administeredLocation,
          batchNumber,
          t.advanceAlertDays,
        ]
      );
      generatedItems.push(insertRes.rows[0]);
    }

    res.status(200).json({ vaccines: generatedItems });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi truy vấn lộ trình tiêm chủng.', error: (error as Error).message });
  }
};

/**
 * 2. Tự động sinh lại lộ trình tiêm chủng theo ngày sinh
 */
export const generateVaccineSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  const { memberId } = req.params;
  const { birthDate } = req.body;

  try {
    const baseDob = birthDate ? new Date(birthDate) : new Date(2024, 0, 1);
    await pool.query(`DELETE FROM vaccine_schedules WHERE family_member_id = $1`, [memberId]);

    const items = [];
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    for (const t of STANDARD_VACCINE_TEMPLATES) {
      const scheduledDate = addMonthsToDate(baseDob, t.ageMonths);
      const sched = new Date(scheduledDate);
      sched.setHours(0, 0, 0, 0);

      let status = 'scheduled';
      if (sched < now) {
        status = 'overdue';
      } else {
        const diffDays = Math.floor((sched.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 30) status = 'upcoming';
      }

      const resInsert = await pool.query(
        `INSERT INTO vaccine_schedules (
          family_member_id, vaccine_name, disease_prevented, dose_order, dose_name,
          target_age_months, target_age_group, scheduled_date, status, advance_alert_days
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *`,
        [
          memberId,
          t.name,
          t.disease,
          t.doseOrder,
          t.doseName,
          t.ageMonths,
          t.ageGroup,
          scheduledDate,
          status,
          t.advanceAlertDays,
        ]
      );
      items.push(resInsert.rows[0]);
    }

    res.status(201).json({
      message: 'Đã sinh lộ trình tiêm chủng chuẩn y tế thành công!',
      vaccines: items,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi sinh lộ trình tiêm chủng.', error: (error as Error).message });
  }
};

/**
 * 3. Ghi nhận mũi tiêm thực tế (Cập nhật Đã tiêm)
 */
export const recordVaccineShot = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { administeredDate, administeredLocation, batchNumber, notes, status } = req.body;

  try {
    const shotDate = administeredDate || new Date().toISOString().split('T')[0];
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
      [newStatus, shotDate, administeredLocation || null, batchNumber || null, notes || null, id]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy mũi tiêm để cập nhật.' });
      return;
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

  if (!familyMemberId || !vaccineName || !scheduledDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên, tên vắc-xin và ngày hẹn tiêm.' });
    return;
  }

  try {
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
 * 5. Xóa mũi tiêm
 */
export const deleteVaccine = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;

  try {
    const result = await pool.query(`DELETE FROM vaccine_schedules WHERE id = $1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy mũi tiêm để xóa.' });
      return;
    }

    res.status(200).json({ message: 'Xóa mũi tiêm thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi xóa mũi tiêm.', error: (error as Error).message });
  }
};
