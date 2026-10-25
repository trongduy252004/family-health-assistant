import { Response } from 'express';
import { pool } from '../config/db';
import { AuthRequest } from '../middlewares/auth.middleware';

/**
 * 1. Lấy danh sách lộ trình đợt điều trị thuốc theo thành viên
 */
export const getMemberRoadmaps = async (req: AuthRequest, res: Response): Promise<void> => {
  const { memberId } = req.params;

  try {
    const roadmapRes = await pool.query(
      `SELECT tr.*, u.full_name AS creator_name
       FROM treatment_roadmaps tr
       JOIN users u ON tr.created_by = u.id
       WHERE tr.family_member_id = $1
       ORDER BY tr.start_date DESC, tr.created_at DESC`,
      [memberId]
    );

    const roadmaps = roadmapRes.rows;

    // Lấy thuốc cho từng lộ trình
    for (const rm of roadmaps) {
      const medRes = await pool.query(
        `SELECT * FROM treatment_medications WHERE roadmap_id = $1 ORDER BY created_at ASC`,
        [rm.id]
      );
      rm.medications = medRes.rows;

      // Tính toán trạng thái chu kỳ hôm nay (nếu có chu kỳ uống/nghỉ ngắt quãng)
      const now = new Date();
      const start = new Date(rm.start_date);
      const end = new Date(rm.end_date);
      
      const diffDays = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      
      let cycleStatus = {
        hasCycle: Boolean(rm.cycle_days_on && rm.cycle_days_on > 0 && rm.cycle_days_off && rm.cycle_days_off > 0),
        isTodayActiveDosing: true,
        currentDayInCycle: 1,
        totalCycleDays: (rm.cycle_days_on || 0) + (rm.cycle_days_off || 0),
        phase: 'regular', // 'on' | 'off' | 'regular' | 'completed' | 'not_started'
        message: 'Uống thuốc hàng ngày theo đơn',
      };

      if (now < start) {
        cycleStatus.phase = 'not_started';
        cycleStatus.message = `Lộ trình sẽ bắt đầu vào ngày ${start.toLocaleDateString('vi-VN')}`;
        cycleStatus.isTodayActiveDosing = false;
      } else if (now > end) {
        cycleStatus.phase = 'completed';
        cycleStatus.message = 'Lộ trình điều trị đã hoàn tất';
        cycleStatus.isTodayActiveDosing = false;
      } else if (cycleStatus.hasCycle) {
        const total = cycleStatus.totalCycleDays;
        const mod = (diffDays % total + total) % total; // 0-indexed day in cycle
        cycleStatus.currentDayInCycle = mod + 1;
        if (mod < rm.cycle_days_on) {
          cycleStatus.isTodayActiveDosing = true;
          cycleStatus.phase = 'on';
          cycleStatus.message = `Ngày ${mod + 1}/${rm.cycle_days_on} trong đợt uống (${rm.cycle_days_off} ngày nghỉ tiếp theo)`;
        } else {
          cycleStatus.isTodayActiveDosing = false;
          cycleStatus.phase = 'off';
          const restDay = mod - rm.cycle_days_on + 1;
          cycleStatus.message = `Hôm nay là ngày NGHỈ ${restDay}/${rm.cycle_days_off} theo chu kỳ điều trị`;
        }
      }

      rm.cycleStatus = cycleStatus;

      // Tính toán tiến độ ngày đã qua
      const totalDurationDays = Math.max(1, Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
      const daysPassed = Math.max(0, Math.min(totalDurationDays, diffDays + 1));
      rm.progressPercent = Math.min(100, Math.round((daysPassed / totalDurationDays) * 100));
    }

    res.status(200).json({ roadmaps });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi truy vấn lộ trình điều trị.', error: (error as Error).message });
  }
};

/**
 * 2. Tạo lộ trình điều trị thuốc mới kèm danh mục thuốc
 */
export const createTreatmentRoadmap = async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user?.userId;
  const {
    familyMemberId,
    title,
    diagnosis,
    startDate,
    endDate,
    cycleDaysOn,
    cycleDaysOff,
    notes,
    medications,
  } = req.body;

  if (!familyMemberId || !title || !startDate || !endDate) {
    res.status(400).json({ message: 'Vui lòng cung cấp mã thành viên, tên lộ trình, ngày bắt đầu và kết thúc.' });
    return;
  }

  try {
    const rmRes = await pool.query(
      `INSERT INTO treatment_roadmaps (
        family_member_id, created_by, title, diagnosis, start_date, end_date,
        cycle_days_on, cycle_days_off, status, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9)
      RETURNING *`,
      [
        familyMemberId,
        userId,
        title.trim(),
        diagnosis ? diagnosis.trim() : null,
        startDate,
        endDate,
        cycleDaysOn ? parseInt(cycleDaysOn, 10) : 0,
        cycleDaysOff ? parseInt(cycleDaysOff, 10) : 0,
        notes ? notes.trim() : null,
      ]
    );

    const roadmap = rmRes.rows[0];

    // Thêm danh mục thuốc
    const insertedMeds = [];
    if (Array.isArray(medications) && medications.length > 0) {
      for (const m of medications) {
        if (!m.name) continue;
        const timingObj = typeof m.timing === 'object' && m.timing !== null ? m.timing : { morning: '08:00', evening: '18:00' };
        const medRes = await pool.query(
          `INSERT INTO treatment_medications (
            roadmap_id, name, dosage, timing, instructions, advance_alert_minutes
          ) VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING *`,
          [
            roadmap.id,
            m.name.trim(),
            m.dosage ? m.dosage.trim() : '1 viên',
            JSON.stringify(timingObj),
            m.instructions || 'after_meal',
            m.advanceAlertMinutes ? parseInt(m.advanceAlertMinutes, 10) : 15,
          ]
        );
        insertedMeds.push(medRes.rows[0]);
      }
    }

    roadmap.medications = insertedMeds;

    res.status(201).json({
      message: 'Khởi tạo lộ trình điều trị thành công!',
      roadmap,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khởi tạo lộ trình điều trị.', error: (error as Error).message });
  }
};

/**
 * 3. Cập nhật thông tin / trạng thái lộ trình điều trị
 */
export const updateTreatmentRoadmap = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { title, diagnosis, startDate, endDate, cycleDaysOn, cycleDaysOff, status, notes } = req.body;

  try {
    const result = await pool.query(
      `UPDATE treatment_roadmaps SET
        title = COALESCE($1, title),
        diagnosis = COALESCE($2, diagnosis),
        start_date = COALESCE($3, start_date),
        end_date = COALESCE($4, end_date),
        cycle_days_on = COALESCE($5, cycle_days_on),
        cycle_days_off = COALESCE($6, cycle_days_off),
        status = COALESCE($7, status),
        notes = COALESCE($8, notes),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $9
       RETURNING *`,
      [
        title || null,
        diagnosis || null,
        startDate || null,
        endDate || null,
        cycleDaysOn !== undefined ? parseInt(cycleDaysOn, 10) : null,
        cycleDaysOff !== undefined ? parseInt(cycleDaysOff, 10) : null,
        status || null,
        notes || null,
        id,
      ]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy lộ trình điều trị.' });
      return;
    }

    res.status(200).json({
      message: 'Cập nhật lộ trình điều trị thành công.',
      roadmap: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi cập nhật lộ trình.', error: (error as Error).message });
  }
};

/**
 * 4. Xóa lộ trình điều trị
 */
export const deleteTreatmentRoadmap = async (req: AuthRequest, res: Response): Promise<void> => {
  const { id } = req.params;

  try {
    const result = await pool.query(`DELETE FROM treatment_roadmaps WHERE id = $1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      res.status(404).json({ message: 'Không tìm thấy lộ trình để xóa.' });
      return;
    }

    res.status(200).json({ message: 'Xóa lộ trình điều trị thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi xóa lộ trình.', error: (error as Error).message });
  }
};

/**
 * 5. Điểm danh uống thuốc (Log Dose)
 */
export const logTreatmentDose = async (req: AuthRequest, res: Response): Promise<void> => {
  const { roadmapId, medicationId, logDate, timeSlot, status } = req.body;

  if (!roadmapId || !logDate || !timeSlot) {
    res.status(400).json({ message: 'Thiếu thông tin điểm danh uống thuốc.' });
    return;
  }

  try {
    const existing = await pool.query(
      `SELECT id FROM treatment_dose_logs
       WHERE roadmap_id = $1
         AND (medication_id = $2 OR ($2 IS NULL AND medication_id IS NULL))
         AND log_date = $3
         AND time_slot = $4`,
      [roadmapId, medicationId || null, logDate, timeSlot]
    );

    let result;
    if (existing.rows.length > 0) {
      result = await pool.query(
        `UPDATE treatment_dose_logs
         SET status = $1, logged_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING *`,
        [status || 'taken', existing.rows[0].id]
      );
    } else {
      result = await pool.query(
        `INSERT INTO treatment_dose_logs (
          roadmap_id, medication_id, log_date, time_slot, status
        ) VALUES ($1, $2, $3, $4, $5)
        RETURNING *`,
        [roadmapId, medicationId || null, logDate, timeSlot, status || 'taken']
      );
    }

    res.status(201).json({
      message: 'Ghi nhận tuân thủ liều thuốc thành công.',
      log: result.rows[0],
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi ghi nhận liều thuốc.', error: (error as Error).message });
  }
};

/**
 * 6. Lấy lịch sử điểm danh liều thuốc của lộ trình
 */
export const getTreatmentDoseLogs = async (req: AuthRequest, res: Response): Promise<void> => {
  const { roadmapId } = req.params;

  try {
    const result = await pool.query(
      `SELECT * FROM treatment_dose_logs WHERE roadmap_id = $1 ORDER BY log_date DESC, logged_at DESC LIMIT 100`,
      [roadmapId]
    );

    res.status(200).json({ logs: result.rows });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi lấy lịch sử liều thuốc.', error: (error as Error).message });
  }
};
