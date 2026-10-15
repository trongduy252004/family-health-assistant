import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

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
    auth: {
      user: user.trim(),
      pass: cleanPass,
    },
  });
};

export const emailService = {
  /**
   * Gửi mã OTP xác thực đăng ký tài khoản hoặc khôi phục mật khẩu
   */
  async sendOtpEmail(toEmail: string, otpCode: string, type: 'register' | 'forgot_password' = 'register'): Promise<boolean> {
    const transporter = createTransporter();
    const isRegister = type === 'register';
    const subject = isRegister
      ? '🏥 [Family Health] Mã xác thực OTP đăng ký tài khoản'
      : '🔐 [Family Health] Mã xác thực khôi phục mật khẩu';

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; borderRadius: 12px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #059669; margin: 0; font-size: 24px;">🏥 Family Health Assistant</h1>
          <p style="color: #475569; font-size: 14px; margin-top: 6px;">Sổ tay Quản lý Sức khỏe & Trợ lý Y tế AI</p>
        </div>

        <div style="background-color: #f8fafc; border-radius: 8px; padding: 20px; text-align: center; border: 1px solid #e2e8f0;">
          <h2 style="color: #0f172a; margin-top: 0; font-size: 18px;">
            ${isRegister ? 'Xác thực đăng ký tài khoản mới' : 'Yêu cầu khôi phục mật khẩu'}
          </h2>
          <p style="color: #64748b; font-size: 14px;">
            ${isRegister
              ? 'Cảm ơn bạn đã đăng ký tài khoản Family Health Assistant. Vui lòng sử dụng mã OTP bên dưới để kích hoạt tài khoản:'
              : 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Vui lòng sử dụng mã OTP bên dưới để tiếp tục:'}
          </p>

          <div style="margin: 24px 0;">
            <span style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #059669; background-color: #ecfdf5; padding: 12px 28px; border-radius: 8px; border: 2px dashed #059669;">
              ${otpCode}
            </span>
          </div>

          <p style="color: #ef4444; font-size: 13px; margin-bottom: 0;">
            ⏳ Mã OTP có hiệu lực trong vòng <strong>10 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
          </p>
        </div>

        <div style="margin-top: 24px; text-align: center; color: #94a3b8; font-size: 12px;">
          <p>Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này hoặc liên hệ hỗ trợ.</p>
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
