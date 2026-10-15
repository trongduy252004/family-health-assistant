import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Users, User as UserIcon } from 'lucide-react';
import type { FamilyMember } from '../types';

export const MemberSelectorBar: React.FC = () => {
  const { family, activeMember, setActiveMember, user } = useAuth();

  if (!family || !family.members || family.members.length === 0) {
    return null;
  }

  return (
    <div className="member-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 8, color: '#94a3b8', fontSize: 13, fontWeight: 600 }}>
        <Users size={16} color="#10b981" />
        <span>Xem hồ sơ:</span>
      </div>

      {family.members.map((member: FamilyMember) => {
        const isSelected = activeMember?.id === member.id;
        const isSelf = member.email === user?.email || member.id === user?.id;

        return (
          <button
            key={member.id}
            onClick={() => setActiveMember(member)}
            className={`member-pill ${isSelected ? 'active' : ''}`}
          >
            <div className="member-avatar">
              {member.avatar_url ? (
                <img
                  src={member.avatar_url}
                  alt={member.name}
                  style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <span>{member.name?.[0]?.toUpperCase() || 'M'}</span>
              )}
            </div>

            <div style={{ textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>{member.name}</span>
                {isSelf && (
                  <span style={{ fontSize: 10, background: 'rgba(5, 150, 105, 0.3)', color: '#34d399', padding: '1px 4px', borderRadius: 4 }}>
                    Tôi
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: isSelected ? '#a7f3d0' : '#64748b' }}>
                {member.relationship || 'Thành viên'} {member.blood_type ? `• ${member.blood_type}` : ''}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
