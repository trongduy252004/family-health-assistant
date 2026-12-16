import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FamilyMember } from '../models/FamilyMember';
import { PendingRegistration } from '../models/PendingRegistration';
import { ACCOUNT_RESTORE_DAYS, User } from '../models/User';
import { emailService, verifyEmailDomainExists } from '../services/email.service';
import { serverError } from '../utils/http';
import { getJwtSecret } from '../config/jwt';

const MAX_AVATAR_CHARS = 600_000;
const EMAIL_TIMEOUT_MS = 12_000;

const signToken = (user: User) => jwt.sign({ userId: user.getId(), email: user.getEmail() }, getJwtSecret(), { expiresIn: '7d' });

/** Gửi email OTP, chờ tối đa 12 giây; trả về false nếu không gửi được. */
const sendOtpEmail = (email: string, otpCode: string, type: Parameters<typeof emailService.sendOtpEmail>[2]) =>
  Promise.race([
    emailService.sendOtpEmail(email, otpCode, type),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), EMAIL_TIMEOUT_MS)),
  ]).catch((err) => {
    console.warn(`⚠️ Không gửi được email OTP (${type}):`, err);
    return false;
  });

/** Chặn gửi lại OTP liên tục trong 60 giây. Trả về true nếu đã trả lỗi 429. */
const rejectIfCoolingDown = (res: Response, user: User): boolean => {
  const seconds = user.otpCooldownSeconds();
  if (seconds <= 0) return false;
  res.status(429).json({ message: `Vui lòng đợi ${seconds} giây trước khi yêu cầu gửi lại mã xác thực.`, retryAfterSeconds: seconds });
  return true;
};

// 1. Đăng ký: lưu vào vùng chờ và gửi OTP; tài khoản chỉ được tạo sau khi nhập đúng OTP
export const register = async (req: Request, res: Response): Promise<void> => {
  const { fullName, email, phone, password } = req.body;
  const cleanFullName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim().replace(/[\s.-]/g, '') || null;

  if (!cleanFullName || !cleanEmail || !password) {
    res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ thông tin bắt buộc: Họ tên, Email và Mật khẩu.' });
    return;
  }
  if (String(password).length < 8) {
    res.status(400).json({ message: 'Mật khẩu phải chứa ít nhất 8 ký tự.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ message: 'Địa chỉ Email không hợp lệ.' });
    return;
  }
  if (cleanPhone && !/^\+?[0-9]{8,15}$/.test(cleanPhone)) {
    res.status(400).json({ message: 'Số điện thoại phải gồm 8 đến 15 chữ số.' });
    return;
  }
  const domainCheck = await verifyEmailDomainExists(cleanEmail);
  if (!domainCheck.valid) {
    res.status(400).json({ message: domainCheck.reason || 'Địa chỉ Email không tồn tại hoặc không hợp lệ.' });
    return;
  }

  try {
    // Tài khoản cũ chưa từng xác thực và chưa có hồ sơ nào là tài khoản rác: dọn đi để đăng ký lại
    const taken: User[] = [];
    for (const user of await User.findByIdentity({ email: cleanEmail, phone: cleanPhone })) {
      if (!user.getIsVerified() && !(await FamilyMember.existsForUser(user.getId()))) await User.delete(user.getId());
      else taken.push(user);
    }
    if (taken.length) {
      const emailTaken = taken.some((u) => u.getEmail()?.toLowerCase() === cleanEmail);
      res.status(409).json({
        message: emailTaken
          ? 'Email này đã được đăng ký trên hệ thống. Vui lòng sử dụng Email khác hoặc đăng nhập.'
          : 'Số điện thoại này đã được sử dụng cho một tài khoản khác trên hệ thống.',
      });
      return;
    }

    const otpCode = await PendingRegistration.save({
      fullName: cleanFullName,
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash: await User.hashPassword(password),
    });
    if (!(await sendOtpEmail(cleanEmail, otpCode, 'register'))) {
      res.status(503).json({
        message: 'Không thể gửi mã xác thực OTP tới email lúc này (máy chủ thư điện tử đang bận hoặc bị chặn). Vui lòng thử lại sau ít phút.',
      });
      return;
    }
    res.status(200).json({
      message: `Mã xác thực OTP 6 chữ số đã được gửi đến email ${cleanEmail}. Vui lòng kiểm tra hộp thư Gmail và nhập mã OTP để hoàn tất tạo tài khoản.`,
      requiresOtp: true,
      account: cleanEmail,
    });
  } catch (error) {
    serverError(res, 'Lỗi máy chủ khi đăng ký tài khoản.', error);
  }
};

// 2. Xác thực OTP đăng ký: tạo tài khoản và hồ sơ cá nhân
export const verifyRegisterOtp = async (req: Request, res: Response): Promise<void> => {
  const { account, otpCode } = req.body;
  if (!account || !otpCode) {
    res.status(400).json({ message: 'Vui lòng cung cấp địa chỉ Email và mã OTP 6 chữ số.' });
    return;
  }
  const email = String(account).trim().toLowerCase();

  try {
    const pending = await PendingRegistration.findByEmail(email);
    if (!pending) {
      // Tài khoản cũ được tạo trước khi có vùng chờ: OTP nằm ngay trong bảng users
      const user = await User.findByAccount(email);
      if (!user || user.getIsVerified() || !user.isOtpValid(otpCode)) {
        res.status(400).json({ message: 'Mã OTP không chính xác hoặc đã hết hạn.' });
        return;
      }
      await User.markVerified(user.getId());
      await FamilyMember.ensurePersonal(user.getId(), user.getFullName());
      res.status(200).json({ message: 'Xác thực OTP thành công. Kích hoạt tài khoản thành công!', token: signToken(user), user });
      return;
    }
    if (pending.getOtpCode() !== String(otpCode).trim()) {
      res.status(400).json({ message: 'Mã OTP không chính xác. Vui lòng kiểm tra lại hộp thư Gmail.' });
      return;
    }
    if (Date.now() > pending.getOtpExpiresAt().getTime()) {
      res.status(400).json({ message: 'Mã OTP đã hết hạn. Vui lòng bấm gửi lại mã OTP mới.' });
      return;
    }
    if (await User.isAccountTaken({ email: pending.getEmail(), phone: pending.getPhone() })) {
      await PendingRegistration.deleteByEmail(email);
      res.status(409).json({ message: 'Email hoặc số điện thoại này đã được kích hoạt trên hệ thống.' });
      return;
    }

    const user = await User.create({
      fullName: pending.getFullName(),
      email: pending.getEmail(),
      phone: pending.getPhone(),
      passwordHash: pending.getPasswordHash(),
    });
    await PendingRegistration.deleteByEmail(email);
    await FamilyMember.ensurePersonal(user.getId(), user.getFullName());
    res.status(200).json({ message: 'Xác thực OTP thành công. Tạo tài khoản mới thành công!', token: signToken(user), user });
  } catch (error) {
    serverError(res, 'Lỗi máy chủ khi xác thực OTP.', error);
  }
};

// 3. Quên mật khẩu (hoặc gửi lại OTP đăng ký với purpose = 'register_resend')
export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  const { account, purpose } = req.body;
  if (!account || !String(account).trim()) {
    res.status(400).json({ message: 'Vui lòng nhập địa chỉ Email đã đăng ký.' });
    return;
  }
  const cleanAccount = String(account).trim().toLowerCase();

  try {
    if (purpose === 'register_resend') {
      const pending = await PendingRegistration.findByEmail(cleanAccount);
      if (pending) {
        const otpCode = await PendingRegistration.renewOtp(cleanAccount);
        await sendOtpEmail(pending.getEmail(), otpCode, 'register');
        res.status(200).json({ message: `Đã gửi lại mã xác thực OTP 6 chữ số đến email ${pending.getEmail()}.`, account: pending.getEmail() });
        return;
      }
    }

    const user = await User.findByAccount(cleanAccount);
    if (!user) {
      res.status(404).json({
        message: 'Email này chưa được đăng ký tài khoản trên hệ thống. Vui lòng kiểm tra lại hoặc đăng ký tài khoản mới.',
      });
      return;
    }
    if (rejectIfCoolingDown(res, user)) return;

    const otpCode = await user.issueOtp();
    if (user.getEmail()) void sendOtpEmail(user.getEmail()!, otpCode, purpose === 'register_resend' ? 'register' : 'forgot_password');
    res.status(200).json({
      message: user.getEmail()
        ? `Mã xác thực OTP 6 chữ số đã được gửi đến email ${user.getEmail()}. Vui lòng kiểm tra hộp thư Gmail.`
        : 'Mã xác thực OTP khôi phục mật khẩu đã được gửi.',
      account: user.getAccount(),
    });
  } catch (error) {
    serverError(res, 'Lỗi máy chủ khi xử lý quên mật khẩu.', error);
  }
};

// 4. Kiểm tra OTP khôi phục mật khẩu
export const verifyOtp = async (req: Request, res: Response): Promise<void> => {
  const { account, otpCode } = req.body;
  if (!account || !otpCode) {
    res.status(400).json({ message: 'Vui lòng nhập tài khoản và mã OTP.' });
    return;
  }
  try {
    const user = await User.findByAccount(account);
    if (!user || !user.isOtpValid(otpCode)) {
      res.status(400).json({ message: 'Mã OTP không hợp lệ hoặc đã hết hạn.' });
      return;
    }
    res.status(200).json({ message: 'Xác nhận mã OTP hợp lệ. Vui lòng đặt lại mật khẩu mới.', verified: true });
  } catch (error) {
    serverError(res, 'Lỗi khi xác thực OTP.', error);
  }
};

// 5. Đặt mật khẩu mới sau khi xác thực OTP
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  const { account, otpCode, newPassword } = req.body;
  if (!account || !otpCode || !newPassword) {
    res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ thông tin: tài khoản, OTP và mật khẩu mới.' });
    return;
  }
  if (String(newPassword).length < 8) {
    res.status(400).json({ message: 'Mật khẩu mới phải chứa ít nhất 8 ký tự.' });
    return;
  }
  try {
    const user = await User.findByAccount(account);
    if (!user || !user.isOtpValid(otpCode)) {
      res.status(400).json({ message: 'Mã OTP không hợp lệ hoặc không tìm thấy tài khoản.' });
      return;
    }
    await User.setPassword(user.getId(), newPassword);
    res.status(200).json({ message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.' });
  } catch (error) {
    serverError(res, 'Lỗi khi đặt lại mật khẩu.', error);
  }
};

// 6. Đăng nhập
export const login = async (req: Request, res: Response): Promise<void> => {
  const { account, password } = req.body;
  if (!account || !password) {
    res.status(400).json({ message: 'Vui lòng nhập tài khoản (email/số điện thoại) và mật khẩu.' });
    return;
  }

  try {
    const user = await User.findByAccount(account);
    if (!user || !(await user.checkPassword(password))) {
      res.status(401).json({ message: 'Tài khoản hoặc mật khẩu không chính xác.' });
      return;
    }

    // Tài khoản đang chờ xoá: còn hạn thì gửi OTP để khôi phục
    if (user.getIsDeleted()) {
      const daysPassed = user.daysSinceDeleted();
      if (daysPassed > ACCOUNT_RESTORE_DAYS) {
        res.status(403).json({ message: 'Tài khoản này đã bị xóa vĩnh viễn do đã quá thời hạn 30 ngày khôi phục.', isPermanentlyDeleted: true });
        return;
      }
      const daysRemaining = Math.max(1, Math.ceil(ACCOUNT_RESTORE_DAYS - daysPassed));
      const otpCode = await user.issueOtp();
      if (user.getEmail()) await sendOtpEmail(user.getEmail()!, otpCode, 'restore_account');
      res.status(200).json({
        requiresRestore: true,
        message: `Tài khoản này đã bị xoá. Bạn có muốn khôi phục lại không? (Còn ${daysRemaining} ngày để khôi phục)`,
        daysRemaining,
        account: user.getAccount(),
      });
      return;
    }

    if (!user.getIsVerified()) {
      // Tài khoản cũ chưa xác thực email và chưa dùng: phải nhập OTP trước
      if (!(await FamilyMember.existsForUser(user.getId()))) {
        const otpCode = await user.issueOtp();
        if (user.getEmail()) void sendOtpEmail(user.getEmail()!, otpCode, 'register');
        res.status(403).json({
          message: `Tài khoản của bạn chưa được xác thực mã OTP qua email. Chúng tôi vừa gửi lại mã OTP đến ${user.getEmail()}, vui lòng xác thực để kích hoạt tài khoản.`,
          requiresOtp: true,
          account: user.getEmail(),
        });
        return;
      }
      await User.markVerified(user.getId());
    }
    await FamilyMember.ensurePersonal(user.getId(), user.getFullName());
    res.status(200).json({ message: 'Đăng nhập thành công.', token: signToken(user), user });
  } catch (error) {
    serverError(res, 'Lỗi máy chủ khi đăng nhập.', error);
  }
};

// 7. Hồ sơ cá nhân
export const getProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!.userId);
    if (!user) {
      res.status(404).json({ message: 'Không tìm thấy dữ liệu người dùng.' });
      return;
    }
    res.status(200).json({ user });
  } catch (error) {
    if ((error as { code?: string })?.code === '22P02') {
      res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.' });
      return;
    }
    serverError(res, 'Lỗi máy chủ khi lấy dữ liệu hồ sơ.', error);
  }
};

// 7b. Cập nhật / gỡ ảnh đại diện (data URI đã thu nhỏ ở ứng dụng)
export const updateAvatar = async (req: AuthRequest, res: Response): Promise<void> => {
  const avatarUrl = req.body.avatarUrl ?? null;
  if (avatarUrl !== null) {
    if (typeof avatarUrl !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/.test(avatarUrl)) {
      res.status(400).json({ message: 'Ảnh đại diện không hợp lệ.' });
      return;
    }
    if (avatarUrl.length > MAX_AVATAR_CHARS) {
      res.status(413).json({ message: 'Ảnh đại diện quá lớn, vui lòng chọn ảnh khác.' });
      return;
    }
  }
  try {
    await User.setAvatar(req.user!.userId, avatarUrl);
    res.status(200).json({ message: avatarUrl ? 'Đã cập nhật ảnh đại diện.' : 'Đã gỡ ảnh đại diện.', avatarUrl });
  } catch (error) {
    serverError(res, 'Không thể lưu ảnh đại diện.', error);
  }
};

// 8. Cập nhật hồ sơ cá nhân
export const updateProfile = async (req: AuthRequest, res: Response): Promise<void> => {
  const { height, weight, dateOfBirth } = req.body || {};
  const outOfRange = (v: unknown, min: number, max: number) =>
    v !== undefined && v !== null && v !== '' && !(Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max);
  if (outOfRange(height, 30, 250)) {
    res.status(400).json({ message: 'Chiều cao phải từ 30 đến 250 cm.' });
    return;
  }
  if (outOfRange(weight, 1, 350)) {
    res.status(400).json({ message: 'Cân nặng phải từ 1 đến 350 kg.' });
    return;
  }
  if (dateOfBirth) {
    const dob = new Date(String(dateOfBirth));
    if (isNaN(dob.getTime()) || dob.getTime() > Date.now() || dob.getFullYear() < 1900) {
      res.status(400).json({ message: 'Ngày sinh không hợp lệ.' });
      return;
    }
  }
  try {
    const user = await User.updateProfile(req.user!.userId, req.body);
    if (!user) {
      res.status(404).json({ message: 'Không tìm thấy người dùng để cập nhật.' });
      return;
    }
    res.status(200).json({ message: 'Cập nhật thông tin cá nhân thành công.', user });
  } catch (error) {
    serverError(res, 'Lỗi máy chủ khi cập nhật hồ sơ.', error);
  }
};

// 9. Đổi mật khẩu
export const changePassword = async (req: AuthRequest, res: Response): Promise<void> => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    res.status(400).json({ message: 'Vui lòng cung cấp mật khẩu hiện tại và mật khẩu mới.' });
    return;
  }
  if (String(newPassword).length < 8) {
    res.status(400).json({ message: 'Mật khẩu mới phải chứa ít nhất 8 ký tự.' });
    return;
  }
  try {
    const user = await User.findById(req.user!.userId);
    if (!user) {
      res.status(404).json({ message: 'Không tìm thấy tài khoản người dùng.' });
      return;
    }
    if (!(await user.checkPassword(currentPassword))) {
      res.status(400).json({ message: 'Mật khẩu hiện tại không chính xác.' });
      return;
    }
    await User.setPassword(user.getId(), newPassword);
    res.status(200).json({ message: 'Đổi mật khẩu thành công.' });
  } catch (error) {
    serverError(res, 'Lỗi máy chủ khi đổi mật khẩu.', error);
  }
};

// 10. Yêu cầu xoá tài khoản: gửi OTP xác nhận
export const requestDeleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!.userId);
    if (!user) {
      res.status(404).json({ message: 'Không tìm thấy thông tin tài khoản.' });
      return;
    }
    if (rejectIfCoolingDown(res, user)) return;
    const otpCode = await user.issueOtp();
    if (user.getEmail()) await sendOtpEmail(user.getEmail()!, otpCode, 'delete_account');
    res.status(200).json({
      message: user.getEmail()
        ? `Mã xác thực OTP đã được gửi đến email ${user.getEmail()}. Vui lòng nhập mã để xác nhận xóa tài khoản.`
        : 'Mã xác thực OTP đã được tạo. Vui lòng nhập mã để xác nhận xóa tài khoản.',
      account: user.getAccount(),
    });
  } catch (error) {
    serverError(res, 'Lỗi khi gửi yêu cầu xóa tài khoản.', error);
  }
};

// 11. Xác nhận OTP xoá tài khoản: chuyển sang trạng thái chờ xoá 30 ngày
export const confirmDeleteAccount = async (req: AuthRequest, res: Response): Promise<void> => {
  const { otpCode } = req.body;
  if (!otpCode) {
    res.status(400).json({ message: 'Vui lòng nhập mã xác thực OTP.' });
    return;
  }
  try {
    const user = await User.findById(req.user!.userId);
    if (!user) {
      res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
      return;
    }
    if (!user.isOtpValid(otpCode)) {
      res.status(400).json({ message: 'Mã OTP không chính xác hoặc đã hết hạn.' });
      return;
    }
    await User.softDelete(user.getId());
    res.status(200).json({
      message: 'Tài khoản của bạn đã được đưa vào trạng thái chờ xóa và sẽ bị xóa hoàn toàn sau 30 ngày. Trong vòng 30 ngày này, nếu bạn đăng nhập lại hệ thống sẽ cho phép khôi phục tài khoản.',
      deletedAt: new Date().toISOString(),
    });
  } catch (error) {
    serverError(res, 'Lỗi khi xác nhận xóa tài khoản.', error);
  }
};

// 12. Gửi lại OTP khôi phục tài khoản
export const sendRestoreOtp = async (req: Request, res: Response): Promise<void> => {
  const { account } = req.body;
  if (!account) {
    res.status(400).json({ message: 'Vui lòng cung cấp email hoặc số điện thoại.' });
    return;
  }
  try {
    const user = await User.findByAccount(account, true);
    if (!user) {
      res.status(404).json({ message: 'Không tìm thấy tài khoản trong danh sách chờ xóa.' });
      return;
    }
    if (user.daysSinceDeleted() > ACCOUNT_RESTORE_DAYS) {
      res.status(403).json({ message: 'Tài khoản đã quá thời hạn 30 ngày khôi phục.' });
      return;
    }
    if (rejectIfCoolingDown(res, user)) return;
    const otpCode = await user.issueOtp();
    if (user.getEmail()) await sendOtpEmail(user.getEmail()!, otpCode, 'restore_account');
    res.status(200).json({ message: 'Mã xác thực OTP khôi phục tài khoản mới đã được gửi!' });
  } catch (error) {
    serverError(res, 'Lỗi khi gửi lại mã OTP khôi phục.', error);
  }
};

// 13. Khôi phục tài khoản đang chờ xoá bằng OTP
export const restoreAccount = async (req: Request, res: Response): Promise<void> => {
  const { account, otpCode } = req.body;
  if (!account || !otpCode) {
    res.status(400).json({ message: 'Vui lòng nhập tài khoản và mã OTP.' });
    return;
  }
  try {
    const user = await User.findByAccount(account, true);
    if (!user) {
      res.status(404).json({ message: 'Không tìm thấy tài khoản trong trạng thái chờ xóa.' });
      return;
    }
    if (!user.isOtpValid(otpCode)) {
      res.status(400).json({ message: 'Mã OTP không chính xác hoặc đã hết hạn.' });
      return;
    }
    await User.restore(user.getId());
    const restored = (await User.findById(user.getId()))!;
    res.status(200).json({ message: 'Khôi phục tài khoản thành công! Chào mừng bạn quay trở lại.', token: signToken(restored), user: restored });
  } catch (error) {
    serverError(res, 'Lỗi khi khôi phục tài khoản.', error);
  }
};
