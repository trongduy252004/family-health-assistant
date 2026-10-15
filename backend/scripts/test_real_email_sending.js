const dotenv = require('dotenv');
const path = require('path');
const nodemailer = require('nodemailer');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

async function testEmail() {
  console.log('📧 Đang kiểm tra kết nối SMTP Gmail...');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  console.log(`- Tài khoản gửi: ${user}`);
  console.log(`- Host: ${process.env.SMTP_HOST || 'smtp.gmail.com'}`);

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: user.trim(),
      pass: pass.replace(/\s+/g, ''),
    },
  });

  try {
    await transporter.verify();
    console.log('✅ Xác thực kết nối máy chủ SMTP Gmail THÀNH CÔNG!');

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const info = await transporter.sendMail({
      from: `"Family Health Assistant" <${user}>`,
      to: user, // Gửi thử trực tiếp về hộp thư của user
      subject: '🏥 [Family Health] Kích hoạt hệ thống gửi mã OTP Gmail thật thành công!',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
          <div style="text-align: center; margin-bottom: 24px;">
            <h1 style="color: #059669; margin: 0; font-size: 24px;">🏥 Family Health Assistant</h1>
            <p style="color: #475569; font-size: 14px; margin-top: 6px;">Hệ Thống Gửi Email OTP Thật Đã Kích Hoạt!</p>
          </div>
          <div style="background-color: #f8fafc; border-radius: 8px; padding: 20px; text-align: center; border: 1px solid #e2e8f0;">
            <p style="color: #0f172a; font-size: 15px; margin-top: 0;">
              Xin chào <strong>${user}</strong>, tài khoản gửi email tự động của ứng dụng Family Health Assistant đã được kết nối thành công.
            </p>
            <p style="color: #64748b; font-size: 14px;">Mã OTP thử nghiệm của bạn là:</p>
            <div style="margin: 20px 0;">
              <span style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #059669; background-color: #ecfdf5; padding: 12px 28px; border-radius: 8px; border: 2px dashed #059669;">
                ${otpCode}
              </span>
            </div>
            <p style="color: #10b981; font-size: 13px; font-weight: bold;">
              ✅ Kể từ bây giờ, bất kỳ ai đăng ký bằng Gmail đều sẽ nhận được mã OTP thật vào hộp thư!
            </p>
          </div>
        </div>
      `,
    });

    console.log('🎉 ĐÃ GỬI THÀNH CÔNG EMAIL THẬT TỚI:', user);
    console.log('Message ID:', info.messageId);
  } catch (err) {
    console.error('❌ Lỗi gửi email:', err.message);
  }
}

testEmail();
