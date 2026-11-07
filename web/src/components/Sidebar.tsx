import React from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  Activity,
  CalendarCheck,
  CreditCard,
  Bot,
  HeartPulse,
  LogOut,
  ShieldCheck,
  Syringe,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onTabChange }) => {
  const { user, family, logout } = useAuth();

  const navItems = [
    { id: 'dashboard', label: 'Tổng Quan Sức Khỏe', icon: LayoutDashboard },
    { id: 'family', label: 'Gia Đình & Phân Quyền', icon: Users },
    { id: 'records', label: 'Hồ Sơ & Đơn Thuốc', icon: FileText },
    { id: 'vitals', label: 'Sinh Hiệu & Chuẩn WHO', icon: Activity },
    { id: 'reminders', label: 'Lịch Y Tế & Nhắc Thuốc', icon: CalendarCheck },
    { id: 'expenses', label: 'Chi Phí & Thẻ BHYT', icon: CreditCard },
    { id: 'ai', label: 'Trợ Lý AI Y Tế 4.0', icon: Bot, isHighlight: true },
    ...(user?.is_admin ? [{ id: 'vaccine-diseases', label: 'Danh mục bệnh tiêm chủng', icon: Syringe }] : []),
  ];

  return (
    <aside className="sidebar">
      {/* Brand Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28, padding: '0 8px' }}>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            background: 'linear-gradient(135deg, #059669 0%, #0284c7 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(5, 150, 105, 0.4)',
          }}
        >
          <HeartPulse size={24} color="#ffffff" />
        </div>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc', lineHeight: 1.2 }}>FamilyHealth AI</h2>
          <span style={{ fontSize: 11, color: '#34d399', fontWeight: 600, letterSpacing: '0.5px' }}>
            PORTAL QUẢN TRỊ
          </span>
        </div>
      </div>

      {/* Family Info Card */}
      {family && (
        <div
          className="glass-panel"
          style={{
            padding: '12px 14px',
            marginBottom: 20,
            borderRadius: 12,
            background: 'rgba(15, 23, 42, 0.8)',
            border: '1px solid rgba(16, 185, 129, 0.2)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Không Gian Gia Đình
            </span>
            <span
              style={{
                fontSize: 11,
                fontFamily: 'var(--font-mono)',
                color: '#38bdf8',
                background: 'rgba(2, 132, 199, 0.2)',
                padding: '2px 6px',
                borderRadius: 4,
                fontWeight: 600,
              }}
            >
              #{family.family_code}
            </span>
          </div>
          <div style={{ fontWeight: 600, fontSize: 13, color: '#f1f5f9', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {family.name}
          </div>
        </div>
      )}

      {/* Nav Menu */}
      <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`nav-item ${isActive ? 'active' : ''}`}
              style={{
                width: '100%',
                textAlign: 'left',
                background: isActive ? 'linear-gradient(90deg, rgba(5, 150, 105, 0.2) 0%, rgba(5, 150, 105, 0.05) 100%)' : 'transparent',
                border: isActive ? '1px solid rgba(5, 150, 105, 0.3)' : item.isHighlight ? '1px dashed rgba(5, 150, 105, 0.3)' : '1px solid transparent',
                cursor: 'pointer',
                fontFamily: 'var(--font-sans)',
              }}
            >
              <Icon size={18} color={isActive ? '#34d399' : item.isHighlight ? '#10b981' : '#94a3b8'} />
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.isHighlight && (
                <span
                  style={{
                    marginLeft: 'auto',
                    fontSize: 9,
                    background: 'linear-gradient(135deg, #059669 0%, #0284c7 100%)',
                    color: '#ffffff',
                    padding: '2px 6px',
                    borderRadius: 99,
                    fontWeight: 700,
                  }}
                >
                  GPT-4o
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* User Footer Profile */}
      <div
        style={{
          borderTop: '1px solid var(--border-glass)',
          paddingTop: 16,
          marginTop: 'auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden' }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'linear-gradient(135deg, #0284c7 0%, #7c3aed 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 14,
              color: '#ffffff',
            }}
          >
            {user?.name?.[0]?.toUpperCase() || 'U'}
          </div>
          <div style={{ overflow: 'hidden' }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: '#f8fafc',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {user?.name}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <ShieldCheck size={11} color="#34d399" />
              <span style={{ fontSize: 11, color: '#94a3b8' }}>
                {user?.role === 'OWNER' ? 'Trưởng nhóm' : user?.role === 'CAREGIVER' ? 'Phó nhóm' : 'Thành viên'}
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={logout}
          title="Đăng xuất"
          style={{
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: 8,
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = '#fb7185';
            e.currentTarget.style.background = 'rgba(225, 29, 72, 0.1)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = '#94a3b8';
            e.currentTarget.style.background = 'transparent';
          }}
        >
          <LogOut size={18} />
        </button>
      </div>
    </aside>
  );
};
