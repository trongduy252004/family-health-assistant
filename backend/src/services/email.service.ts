import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import dns from 'dns';

dotenv.config();

// Danh sách các lỗi viết sai phổ biến của tên miền email
const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gmai.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.vn': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'hotmai.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
};

/**
 * Kiểm tra địa chỉ email có hợp lệ và tên miền email có tồn tại máy chủ nhận thư (MX/A record) thật hay không
 */
export const verifyEmailDomainExists = async (
  rawEmail: string
): Promise<{ valid: boolean; reason?: string }> => {
  const email = String(rawEmail || '').trim().toLowerCase();
  const basicRegex = /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/;
  const match = email.match(basicRegex);
  if (!match) {
    return { valid: false, reason: 'Địa chỉ Email không đúng định dạng.' };
  }

  const [localPart, domain] = email.split('@');
  if (!localPart || !domain) {
    return { valid: false, reason: 'Địa chỉ Email không hợp lệ.' };
  }

  if (COMMON_DOMAIN_TYPOS[domain]) {
    return {
      valid: false,
      reason: `Tên miền "@${domain}" không tồn tại. Có phải bạn muốn nhập "@${COMMON_DOMAIN_TYPOS[domain]}" không?`,
    };
  }

  // Kiểm tra quy tắc tên tài khoản Gmail (6 - 30 ký tự chữ, số hoặc dấu chấm)
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const cleanGmailUser = localPart.split('+')[0];
    if (
      cleanGmailUser.length < 6 ||
      cleanGmailUser.length > 30 ||
      !/^[a-z0-9.]+$/.test(cleanGmailUser) ||
      cleanGmailUser.startsWith('.') ||
      cleanGmailUser.endsWith('.') ||
      cleanGmailUser.includes('..')
    ) {
      return {
        valid: false,
        reason: 'Địa chỉ Gmail không hợp lệ hoặc không tồn tại (tên Gmail phải từ 6-30 ký tự chữ cái/số).',
      };
    }
  }

  // Kiểm tra bản ghi DNS MX (Mail Exchange) của tên miền để xác minh tên miền email có tồn tại thật
  try {
    const mxRecords = await Promise.race([
      dns.promises.resolveMx(domain),
      new Promise<dns.MxRecord[]>((_, reject) => setTimeout(() => reject(new Error('DNS_TIMEOUT')), 3000)),
    ]);
    if (!mxRecords || mxRecords.length === 0) {
      return {
        valid: false,
        reason: `Tên miền email "@${domain}" không tồn tại hoặc không thể nhận email.`,
      };
    }
  } catch (err: any) {
    if (err?.code === 'ENOTFOUND' || err?.code === 'ENODATA' || err?.code === 'ESERVFAIL') {
      return {
        valid: false,
        reason: `Tên miền email "@${domain}" không tồn tại. Vui lòng kiểm tra lại địa chỉ Email.`,
      };
    }
    // Nếu mạng chặn truy vấn DNS hoặc timeout thì không chặn cứng
  }

  return { valid: true };
};

// Create reusable transporter object using SMTP transport
const createTransporter = () => {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;

  if (!user || !pass) {
    return null;
  }

  const cleanPass = pass.replace(/\s+/g, '');

  if (host.includes('gmail')) {
    return nodemailer.createTransport({
      service: 'gmail',
      connectionTimeout: 4000,
      greetingTimeout: 4000,
      socketTimeout: 5000,
      auth: {
        user: user.trim(),
        pass: cleanPass,
      },
    });
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    connectionTimeout: 4000,
    greetingTimeout: 4000,
    socketTimeout: 5000,
    auth: {
      user: user.trim(),
      pass: cleanPass,
    },
  });
};

export const emailService = {
  /**
   * Gửi mã OTP xác thực đăng ký tài khoản, khôi phục mật khẩu, xóa hoặc khôi phục tài khoản
   */
  async sendOtpEmail(
    toEmail: string,
    otpCode: string,
    type: 'register' | 'forgot_password' | 'delete_account' | 'restore_account' = 'register'
  ): Promise<boolean> {
    const transporter = createTransporter();
    let subject = '🏥 [Family Health] Mã xác thực OTP';
    let heading = 'Xác thực tài khoản';
    let description = 'Vui lòng sử dụng mã OTP bên dưới để tiếp tục:';
    let warningText = '⏳ Mã OTP có hiệu lực trong vòng <strong>10 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.';

    if (type === 'register') {
      subject = '🏥 [Family Health] Mã xác thực OTP đăng ký tài khoản';
      heading = 'Xác thực đăng ký tài khoản mới';
      description = 'Cảm ơn bạn đã đăng ký tài khoản Family Health Assistant. Vui lòng sử dụng mã OTP bên dưới để kích hoạt tài khoản:';
    } else if (type === 'forgot_password') {
      subject = '🔐 [Family Health] Mã xác thực khôi phục mật khẩu';
      heading = 'Yêu cầu khôi phục mật khẩu';
      description = 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Vui lòng sử dụng mã OTP bên dưới để tiếp tục:';
    } else if (type === 'delete_account') {
      subject = '⚠️ [Family Health] Mã xác thực XÓA TÀI KHOẢN';
      heading = 'Xác nhận yêu cầu xóa tài khoản';
      description = 'Chúng tôi nhận được yêu cầu XÓA TÀI KHOẢN của bạn. Tài khoản sẽ được chuyển sang trạng thái chờ xóa và bị xóa vĩnh viễn sau 30 ngày. Vui lòng nhập mã OTP bên dưới để xác nhận:';
      warningText = '⚠️ <strong>Cảnh báo:</strong> Sau khi xác nhận, tài khoản sẽ chuyển sang trạng thái chờ xóa và tự động xóa vĩnh viễn sau 30 ngày nếu không đăng nhập để khôi phục.';
    } else if (type === 'restore_account') {
      subject = '🛡️ [Family Health] Mã xác thực KHÔI PHỤC TÀI KHOẢN';
      heading = 'Xác nhận khôi phục tài khoản';
      description = 'Chào mừng bạn quay trở lại! Tài khoản của bạn đang trong trạng thái chờ xóa. Vui lòng nhập mã OTP bên dưới để hủy lệnh xóa và kích hoạt lại tài khoản:';
    }

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; borderRadius: 12px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #059669; margin: 0; font-size: 24px;">🏥 Family Health Assistant</h1>
          <p style="color: #475569; font-size: 14px; margin-top: 6px;">Sổ tay Quản lý Sức khỏe & Trợ lý Y tế AI</p>
        </div>

        <div style="background-color: #f8fafc; border-radius: 8px; padding: 20px; text-align: center; border: 1px solid #e2e8f0;">
          <h2 style="color: #0f172a; margin-top: 0; font-size: 18px;">
            ${heading}
          </h2>
          <p style="color: #64748b; font-size: 14px;">
            ${description}
          </p>

          <div style="margin: 24px 0;">
            <span style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: ${type === 'delete_account' ? '#dc2626' : '#059669'}; background-color: ${type === 'delete_account' ? '#fef2f2' : '#ecfdf5'}; padding: 12px 28px; border-radius: 8px; border: 2px dashed ${type === 'delete_account' ? '#dc2626' : '#059669'};">
              ${otpCode}
            </span>
          </div>

          <p style="color: #ef4444; font-size: 13px; margin-bottom: 0;">
            ${warningText}
          </p>
        </div>

        <div style="margin-top: 24px; text-align: center; color: #94a3b8; font-size: 12px;">
          <p>Nếu bạn không thực hiện yêu cầu này, vui lòng đổi mật khẩu ngay hoặc liên hệ hỗ trợ.</p>
          <p>© 2026 Family Health Assistant. All rights reserved.</p>
        </div>
      </div>
    `;

    // Nếu chưa cấu hình thông tin SMTP, in ra console và thông báo
    if (!transporter) {
      console.log(`\n======================================================`);
      console.log(`📧 [EMAIL OTP SIMULATION] Gửi tới: ${toEmail}`);
      console.log(`🔑 Mã OTP 6 chữ số: ${otpCode}`);
      console.log(`ℹ️ Để gửi email thật tới hòm thư, vui lòng cấu hình SMTP_USER và SMTP_PASS trong file backend/.env`);
      console.log(`======================================================\n`);
      return false;
    }

    try {
      const fromEmail = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@familyhealth.com';
      await transporter.sendMail({
        from: `"Family Health Assistant" <${fromEmail}>`,
        to: toEmail,
        subject,
        html: htmlContent,
      });
      console.log(`✅ [EMAIL SENT SUCCESS] Đã gửi email mã OTP thành công tới: ${toEmail}`);
      return true;
    } catch (error) {
      console.error(`❌ [EMAIL SEND ERROR] Không thể gửi email tới ${toEmail}:`, (error as Error).message);
      return false;
    }
  },
};
