import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { Reminder, ReminderInput } from '../models/Reminder';
import { ReminderLog } from '../models/ReminderLog';
import { ensureMemberPermission, serverError } from '../utils/http';

/** Tìm lịch nhắc và kiểm tra quyền; trả về null (đã phản hồi lỗi) nếu không được thao tác. */
const loadOwnReminder = async (req: AuthRequest, res: Response, deniedMessage: string): Promise<Reminder | null> => {
  const reminder = await Reminder.findById(String(req.params.reminderId));
  if (!reminder) {
    res.status(404).json({ message: 'Không tìm thấy lịch nhắc nhở.' });
    return null;
  }
  return (await ensureMemberPermission(req, res, reminder.getFamilyMemberId(), deniedMessage)) ? reminder : null;
};

const LINKED_RECORD_INVALID = 'Bệnh án gắn với lịch nhắc không thuộc thành viên này.';

// 1. Tạo lịch nhắc
export const createReminder = async (req: AuthRequest, res: Response): Promise<void> => {
  const input = req.body as ReminderInput;
  const schedule = Reminder.validate(input, true);
  if (typeof schedule === 'string') {
    res.status(400).json({ message: schedule });
    return;
  }
  try {
    if (!(await ensureMemberPermission(req, res, input.familyMemberId, 'Bạn không có quyền thêm lịch nhắc cho thành viên này.'))) return;
    if (input.medicalRecordId && !(await Reminder.isRecordOfMember(input.medicalRecordId, input.familyMemberId))) {
      res.status(400).json({ message: LINKED_RECORD_INVALID });
      return;
    }
    const reminder = await Reminder.create(input, req.user!.userId, schedule);
    res.status(201).json({ message: 'Tạo lịch nhắc nhở y tế thành công.', reminder });
  } catch (error) {
    serverError(res, 'Lỗi khi tạo nhắc nhở.', error);
  }
};

// 2. Lịch nhắc đang bật của một thành viên
export const getMemberReminders = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.status(200).json({ reminders: await Reminder.findByMember(String(req.params.familyMemberId)) });
  } catch (error) {
    serverError(res, 'Lỗi khi lấy danh sách nhắc nhở.', error);
  }
};

// 3. Xác nhận đã làm / bỏ qua một mốc nhắc
export const logReminderAction = async (req: AuthRequest, res: Response): Promise<void> => {
  const { scheduledTime, status } = req.body;
  if (!scheduledTime || !['completed', 'skipped'].includes(status)) {
    res.status(400).json({ message: 'Vui lòng cung cấp mốc giờ dự kiến và trạng thái hợp lệ (completed/skipped).' });
    return;
  }
  try {
    const reminder = await loadOwnReminder(req, res, 'Bạn không có quyền ghi nhận nhắc nhở cho thành viên này.');
    if (!reminder) return;
    const time = ReminderLog.parseScheduledTime(scheduledTime) || new Date();
    if (ReminderLog.isFutureDay(time)) {
      res.status(400).json({ message: 'Không thể xác nhận lịch nhắc của các ngày trong tương lai.' });
      return;
    }
    const log = await ReminderLog.record(String(req.params.reminderId), time, status);
    res.status(201).json({ message: 'Cập nhật trạng thái nhắc nhở thành công.', log });
  } catch (error) {
    serverError(res, 'Lỗi khi ghi nhận nhật ký nhắc nhở.', error);
  }
};

// 3b. Hoàn tác xác nhận của một mốc nhắc
export const undoReminderLog = async (req: AuthRequest, res: Response): Promise<void> => {
  const time = ReminderLog.parseScheduledTime(req.body?.scheduledTime);
  if (!time) {
    res.status(400).json({ message: 'Vui lòng cung cấp mốc giờ cần hoàn tác.' });
    return;
  }
  try {
    if (!(await loadOwnReminder(req, res, 'Bạn không có quyền thao tác lịch nhắc của thành viên này.'))) return;
    await ReminderLog.remove(String(req.params.reminderId), time);
    res.status(200).json({ message: 'Đã hoàn tác xác nhận lịch nhắc.' });
  } catch (error) {
    serverError(res, 'Lỗi khi hoàn tác xác nhận lịch nhắc.', error);
  }
};

// 4. Xoá lịch nhắc
export const deleteReminder = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!(await loadOwnReminder(req, res, 'Bạn không có quyền xóa lịch nhắc của thành viên này.'))) return;
    await Reminder.delete(String(req.params.reminderId));
    res.status(200).json({ message: 'Đã xóa lịch nhắc nhở thành công.' });
  } catch (error) {
    serverError(res, 'Lỗi khi xóa lịch nhắc nhở.', error);
  }
};

// 5. Sửa lịch nhắc
export const updateReminder = async (req: AuthRequest, res: Response): Promise<void> => {
  const input = req.body as Partial<ReminderInput>;
  const schedule = Reminder.validate(input, false);
  if (typeof schedule === 'string') {
    res.status(400).json({ message: schedule });
    return;
  }
  try {
    const reminder = await loadOwnReminder(req, res, 'Bạn không có quyền chỉnh sửa lịch nhắc của thành viên này.');
    if (!reminder) return;
    if (input.medicalRecordId && !(await Reminder.isRecordOfMember(input.medicalRecordId, reminder.getFamilyMemberId()))) {
      res.status(400).json({ message: LINKED_RECORD_INVALID });
      return;
    }
    const updated = await Reminder.update(String(req.params.reminderId), input, schedule);
    res.status(200).json({ message: 'Cập nhật lịch nhắc thành công.', reminder: updated });
  } catch (error) {
    serverError(res, 'Lỗi khi cập nhật lịch nhắc.', error);
  }
};
