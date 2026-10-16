import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Copy, Check, RefreshCw, Bell, Shield, Sparkles } from 'lucide-react';

interface HeaderProps {
  currentTab: string;
}

export const Header: React.FC<HeaderProps> = ({ currentTab }) => {
  const { family, activeMember, refreshFamily, user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const getTitle = () => {
    switch (currentTab) {
      case 'dashboard':
        return 'Bảng Điều Khiển Tổng Quan Sức Khỏe';
      case 'family':
        return 'Quản Lý Nhóm Gia Đình & Phân Quyền RBAC';
      case 'records':
        return 'Hồ Sơ Y Tế, Bệnh Án & Toa Thuốc';
      case 'vitals':
        return 'Theo Dõi Chỉ Số Sinh Hiệu & Ngưỡng Chuẩn WHO';
      case 'reminders':
        return 'Lịch Y Tế, Tiêm Chủng & Nhắc Thuốc';
      case 'expenses':
        return 'Quản Lý Chi Phí Y Tế & Thẻ BHYT';
      case 'ai':
        return 'Trợ Lý Trí Tuệ Nhân Tạo Y Tế (GPT-4o Multimodal)';
      case 'vaccine-diseases':
        return 'Quản lý nội dung bệnh tiêm chủng';
      default:
        return 'Hệ Thống Y Tế Gia Đình';
    }
  };

  const handleCopyCode = () => {
    if (family?.family_code) {
      navigator.clipboard.writeText(family.family_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshFamily();
    setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <header className="top-navbar">
      {/* Title & Active Member Context */}
      <div>
        <h1 style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc', marginBottom: 2 }}>{getTitle()}</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#94a3b8' }}>
          <span>Đang theo dõi:</span>
          <strong style={{ color: '#34d399' }}>{activeMember?.name || user?.name || 'Toàn bộ'}</strong>
          <span>•</span>
          <span>Quan hệ: <span style={{ color: '#38bdf8' }}>{activeMember?.relationship || 'Thành viên'}</span></span>
        </div>
      </div>

      {/* Action utilities */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {family && (
          <div
            onClick={handleCopyCode}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 12px',
              borderRadius: 8,
              background: 'rgba(15, 23, 42, 0.7)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            title="Nhấn để sao chép mã mời gia đình"
          >
            <span style={{ fontSize: 12, color: '#94a3b8' }}>Mã gia đình:</span>
            <span style={{ fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#10b981' }}>
              {family.family_code}
            </span>
            {copied ? <Check size={14} color="#34d399" /> : <Copy size={14} color="#94a3b8" />}
          </div>
        )}

        <button
          onClick={handleRefresh}
          style={{
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid var(--border-glass)',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: 8,
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
          }}
          title="Làm mới dữ liệu"
        >
          <RefreshCw size={16} className={refreshing ? 'spin-anim' : ''} />
        </button>

        {/* Live Status indicator */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 99,
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
          }}
        >
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: '#10b981',
              boxShadow: '0 0 8px #10b981',
            }}
          />
          <span style={{ fontSize: 12, color: '#34d399', fontWeight: 600 }}>Neon Cloud Sync</span>
        </div>
      </div>
    </header>
  );
};
