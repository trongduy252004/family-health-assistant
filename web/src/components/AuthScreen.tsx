import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { HeartPulse, Mail, Lock, User, Phone, Sparkles, CheckCircle2, ArrowRight, ShieldCheck } from 'lucide-react';

export const AuthScreen: React.FC = () => {
  const { login, register, verifyOtp } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [step, setStep] = useState<'form' | 'otp'>('form');

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('Bố');
  const [role, setRole] = useState('OWNER');
  const [otp, setOtp] = useState('');

  // Status & loading
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [timer, setTimer] = useState(60);

  useEffect(() => {
    let interval: any;
    if (step === 'otp' && timer > 0) {
      interval = setInterval(() => setTimer((t) => t - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [step, timer]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Đăng nhập không thành công. Vui lòng kiểm tra email hoặc mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await register({
        name,
        email,
        password,
        phone,
        relationship,
        role,
      });
      setSuccessMsg(res.message);
      if (res.needOtp) {
        setStep('otp');
        setTimer(60);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Đăng ký thất bại. Email có thể đã được sử dụng.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await verifyOtp(email, otp);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Mã xác thực OTP không chính xác hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  };

  const handleFillDemo = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setIsRegister(false);
    setStep('form');
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100vw',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at 10% 20%, rgba(5, 150, 105, 0.15) 0%, transparent 40%), radial-gradient(circle at 90% 80%, rgba(2, 132, 199, 0.15) 0%, transparent 40%), #090d16',
        padding: 24,
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: 480,
          padding: '40px 36px',
          background: 'rgba(30, 41, 59, 0.75)',
          borderRadius: 24,
          border: '1px solid rgba(255, 255, 255, 0.12)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 18,
              background: 'linear-gradient(135deg, #059669 0%, #0284c7 100%)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
              boxShadow: '0 8px 24px rgba(5, 150, 105, 0.4)',
            }}
          >
            <HeartPulse size={32} color="#ffffff" />
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: '#f8fafc', marginBottom: 6 }}>FamilyHealth AI</h1>
          <p style={{ fontSize: 13, color: '#94a3b8' }}>
            Hệ thống Quản lý Sức khỏe Gia đình & Trợ lý Y tế Đa thế hệ
          </p>
        </div>

        {/* Error / Success Alerts */}
        {error && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 10,
              background: 'rgba(225, 29, 72, 0.12)',
              border: '1px solid rgba(225, 29, 72, 0.3)',
              color: '#fb7185',
              fontSize: 13,
              marginBottom: 20,
            }}
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 10,
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#34d399',
              fontSize: 13,
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Tab switch between Login and Register (when not in OTP step) */}
        {step === 'form' && (
          <div
            style={{
              display: 'flex',
              background: 'rgba(15, 23, 42, 0.6)',
              padding: 4,
              borderRadius: 12,
              marginBottom: 24,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setIsRegister(false);
                setError(null);
              }}
              style={{
                flex: 1,
                padding: '10px 0',
                borderRadius: 8,
                border: 'none',
                background: !isRegister ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : 'transparent',
                color: !isRegister ? '#ffffff' : '#94a3b8',
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              Đăng Nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegister(true);
                setError(null);
              }}
              style={{
                flex: 1,
                padding: '10px 0',
                borderRadius: 8,
                border: 'none',
                background: isRegister ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : 'transparent',
                color: isRegister ? '#ffffff' : '#94a3b8',
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              Đăng Ký Mới
            </button>
          </div>
        )}

        {/* Form Content */}
        {step === 'otp' ? (
          <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 14, color: '#f8fafc', fontWeight: 600 }}>Nhập mã OTP xác thực</div>
              <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                Mã 6 số đã được gửi qua Gmail tới: <strong style={{ color: '#38bdf8' }}>{email}</strong>
              </p>
            </div>

            <div>
              <input
                type="text"
                placeholder="Ví dụ: 123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                maxLength={6}
                required
                className="form-input"
                style={{
                  textAlign: 'center',
                  fontSize: 22,
                  letterSpacing: '6px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                }}
              />
            </div>

            <button type="submit" disabled={loading || otp.length < 4} className="btn btn-primary" style={{ padding: '14px 0', marginTop: 8 }}>
              {loading ? 'Đang xác thực...' : 'Xác Nhận & Hoàn Tất'}
            </button>

            <div style={{ textAlign: 'center', fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
              {timer > 0 ? (
                <span>Gửi lại mã sau <strong style={{ color: '#10b981' }}>{timer}s</strong></span>
              ) : (
                <button
                  type="button"
                  onClick={() => setTimer(60)}
                  style={{ background: 'none', border: 'none', color: '#38bdf8', cursor: 'pointer', textDecoration: 'underline' }}
                >
                  Gửi lại mã OTP
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setStep('form')}
              style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 12, cursor: 'pointer', marginTop: 4 }}
            >
              Quay lại biểu mẫu đăng ký
            </button>
          </form>
        ) : isRegister ? (
          <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Họ và tên</label>
              <input
                type="text"
                placeholder="Nguyễn Văn A"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="form-input"
              />
            </div>

            <div>
              <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Email</label>
              <input
                type="email"
                placeholder="your.email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="form-input"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Số điện thoại</label>
                <input
                  type="tel"
                  placeholder="0912345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="form-input"
                />
              </div>
              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Vai vế gia đình</label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="form-input"
                  style={{ background: 'rgba(15, 23, 42, 0.8)' }}
                >
                  <option value="Ông">Ông</option>
                  <option value="Bà">Bà</option>
                  <option value="Bố">Bố</option>
                  <option value="Mẹ">Mẹ</option>
                  <option value="Con">Con</option>
                  <option value="Cháu">Cháu</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Mật khẩu</label>
              <input
                type="password"
                placeholder="Tối thiểu 6 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="form-input"
              />
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '14px 0', marginTop: 10 }}>
              {loading ? 'Đang tạo tài khoản & gửi OTP...' : 'Đăng Ký & Nhận OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Email đăng nhập</label>
              <input
                type="email"
                placeholder="bo.cuong@familyhealth.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="form-input"
              />
            </div>

            <div>
              <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 6 }}>Mật khẩu</label>
              <input
                type="password"
                placeholder="••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="form-input"
              />
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '14px 0', marginTop: 6 }}>
              {loading ? 'Đang xác thực...' : 'Đăng Nhập Vào Hệ Thống'}
            </button>
          </form>
        )}

        {/* Demo Fast Logins for Grading & Testing */}
        <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 10, textAlign: 'center' }}>
            Tài khoản thử nghiệm nhanh (Grading Demo)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              onClick={() => handleFillDemo('bo.cuong@familyhealth.vn', '123456')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: 8,
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: '#cbd5e1',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <span>👨‍👩‍👦 <strong>Bố Cường</strong> (Trưởng nhóm - Gia đình 3 thế hệ)</span>
              <span style={{ color: '#10b981', fontSize: 11 }}>Chọn ➔</span>
            </button>

            <button
              type="button"
              onClick={() => handleFillDemo('me.dung@familyhealth.vn', '123456')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: 8,
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: '#cbd5e1',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <span>👩‍⚕️ <strong>Mẹ Dung</strong> (Phó nhóm / Caregiver)</span>
              <span style={{ color: '#38bdf8', fontSize: 11 }}>Chọn ➔</span>
            </button>

            <button
              type="button"
              onClick={() => handleFillDemo('trongduysv7@gmail.com', 'Password123!')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: 8,
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: '#cbd5e1',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              <span>📧 <strong>Tài khoản Gmail</strong> (trongduysv7@gmail.com)</span>
              <span style={{ color: '#a78bfa', fontSize: 11 }}>Chọn ➔</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
