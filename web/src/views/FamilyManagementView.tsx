import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import type { FamilyMember } from '../types';
import {
  Users,
  UserPlus,
  ShieldCheck,
  ShieldAlert,
  QrCode,
  Copy,
  Check,
  Trash2,
  Edit,
  Heart,
  Droplet,
  UserCheck,
  Award,
} from 'lucide-react';

export const FamilyManagementView: React.FC = () => {
  const { family, user, refreshFamily, joinFamily } = useAuth();

  const formatAge = (dobString?: string): string | null => {
    if (!dobString) return null;
    const d = new Date(dobString);
    if (isNaN(d.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - d.getFullYear();
    const m = today.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < d.getDate())) {
      age--;
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const dobFormatted = `${day}/${month}/${year}`;
    const ageText = age <= 0 ? 'Dưới 1 tuổi' : `${age} tuổi`;
    return `${ageText} (${dobFormatted})`;
  };
  const [copied, setCopied] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // New dependent member form
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Ông');
  const [gender, setGender] = useState('Nam');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [bloodType, setBloodType] = useState('O+');
  const [allergies, setAllergies] = useState('');
  const [underlyingConditions, setUnderlyingConditions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isOwner = user?.role === 'OWNER';

  const handleCopyCode = () => {
    if (family?.family_code) {
      navigator.clipboard.writeText(family.family_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleUpdateRole = async (memberId: string, newRole: string) => {
    try {
      await apiClient.post('/family/assign-role', {
        familyId: family?.id,
        targetMemberId: memberId,
        newRole: newRole.toLowerCase() === 'caregiver' ? 'deputy' : newRole.toLowerCase(),
      });
      await refreshFamily();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể cập nhật phân quyền.');
    }
  };

  const handleCreateDependentMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/family/dependent', {
        familyId: family?.id,
        displayName: name,
        relationship,
        gender,
        date_of_birth: dateOfBirth,
        blood_type: bloodType,
        allergies,
        underlying_conditions: underlyingConditions,
      });
      await refreshFamily();
      setShowAddModal(false);
      // Reset form
      setName('');
      setAllergies('');
      setUnderlyingConditions('');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể tạo hồ sơ thành viên.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinLoading(true);
    try {
      await joinFamily(joinCode.trim().toUpperCase());
      setJoinCode('');
    } catch (err: any) {
      setJoinError(err.response?.data?.message || 'Mã gia đình không tồn tại hoặc đã gia nhập.');
    } finally {
      setJoinLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Top Banner: Family Code & Controls */}
      <div
        className="glass-panel"
        style={{
          padding: '24px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 20,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="badge badge-success">Không gian đã kết nối</span>
            <span style={{ fontSize: 13, color: '#94a3b8' }}>
              Quy mô: <strong>{family?.members?.length || 0} thành viên</strong>
            </span>
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc' }}>
            {family?.name || 'Nhóm Gia Đình'}
          </h2>
          <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
            Quản trị viên / Chủ hộ có toàn quyền phân quyền Phó chủ hộ và quản lý hồ sơ các thế hệ.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {/* Invite Code Box */}
          <div
            onClick={handleCopyCode}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 18px',
              borderRadius: 12,
              background: 'rgba(15, 23, 42, 0.8)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              cursor: 'pointer',
            }}
          >
            <div>
              <div style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase' }}>Mã mời gia đình</div>
              <div style={{ fontSize: 18, fontFamily: 'var(--font-mono)', fontWeight: 800, color: '#34d399' }}>
                {family?.family_code || '------'}
              </div>
            </div>
            {copied ? <Check size={18} color="#34d399" /> : <Copy size={18} color="#94a3b8" />}
          </div>

          {/* Add Dependent Button */}
          <button
            onClick={() => setShowAddModal(true)}
            className="btn btn-primary"
            style={{ padding: '12px 20px' }}
          >
            <UserPlus size={16} />
            Thêm Thành Viên Phụ Thuộc
          </button>
        </div>
      </div>

      {/* Join Another Family Card */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 24px',
          background: 'rgba(15, 23, 42, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <QrCode size={22} color="#38bdf8" />
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#f8fafc' }}>Gia nhập không gian gia đình khác</div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>Nhập mã gia đình (ví dụ: FH8888) để liên kết tài khoản</div>
          </div>
        </div>

        <form onSubmit={handleJoinFamily} style={{ display: 'flex', gap: 10, flex: 1, maxWidth: 380 }}>
          <input
            type="text"
            placeholder="Nhập mã (VD: FH8888)"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            required
            className="form-input"
            style={{ fontFamily: 'var(--font-mono)', textTransform: 'uppercase', padding: '8px 12px' }}
          />
          <button type="submit" disabled={joinLoading || !joinCode} className="btn btn-secondary" style={{ whiteSpace: 'nowrap' }}>
            {joinLoading ? 'Đang vào...' : 'Gia Nhập'}
          </button>
        </form>
        {joinError && <div style={{ color: '#fb7185', fontSize: 12, width: '100%' }}>{joinError}</div>}
      </div>

      {/* Members Grid by Generation */}
      <div>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Users size={18} color="#10b981" />
          Danh Sách Thành Viên & Phân Quyền (RBAC)
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 20 }}>
          {family?.members?.map((member: FamilyMember) => {
            const isUserSelf = member.email === user?.email || member.id === user?.id;
            const isMemberOwner = member.role === 'OWNER';
            const isCaregiver = member.role === 'CAREGIVER';

            return (
              <div
                key={member.id}
                className="glass-panel"
                style={{
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  borderColor: isUserSelf ? 'rgba(16, 185, 129, 0.4)' : undefined,
                }}
              >
                {/* Header Profile */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 14,
                        background: isMemberOwner
                          ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
                          : isCaregiver
                          ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)'
                          : 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: 18,
                        color: '#ffffff',
                      }}
                    >
                      {member.name?.[0]?.toUpperCase() || 'M'}
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <h4 style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc' }}>{member.name}</h4>
                        {isUserSelf && (
                          <span style={{ fontSize: 10, background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', padding: '1px 5px', borderRadius: 4 }}>
                            Bạn
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                        <span>Vai vế: <strong style={{ color: '#38bdf8' }}>{member.relationship || 'Thành viên'}</strong></span>
                        {formatAge(member.date_of_birth) && (
                          <span style={{ color: '#34d399', background: 'rgba(16, 185, 129, 0.15)', padding: '1px 7px', borderRadius: 6, fontWeight: 600, fontSize: 11 }}>
                            🎂 {formatAge(member.date_of_birth)}
                          </span>
                        )}
                        {member.gender ? <span>• {member.gender}</span> : null}
                      </div>
                    </div>
                  </div>

                  {/* Role Badge */}
                  <span
                    className={`badge ${
                      isMemberOwner ? 'badge-owner' : isCaregiver ? 'badge-caregiver' : 'badge-member'
                    }`}
                  >
                    {isMemberOwner ? 'Chủ Hộ' : isCaregiver ? 'Phó Chủ Hộ' : 'Thành Viên'}
                  </span>
                </div>

                {/* Medical Meta details */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                    background: 'rgba(15, 23, 42, 0.5)',
                    padding: '10px 12px',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                >
                  <div>
                    <span style={{ color: '#64748b' }}>Nhóm máu: </span>
                    <strong style={{ color: '#fb7185' }}>{member.blood_type || 'Chưa rõ'}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Bệnh nền: </span>
                    <span style={{ color: '#cbd5e1' }}>{member.underlying_conditions || 'Không có'}</span>
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ color: '#64748b' }}>Dị ứng thuốc/thức ăn: </span>
                    <span style={{ color: '#fbbf24' }}>{member.allergies || 'Không ghi nhận'}</span>
                  </div>
                </div>

                {/* RBAC Action Controls (For Owner) */}
                {isOwner && !isMemberOwner && (
                  <div
                    style={{
                      borderTop: '1px solid var(--border-glass)',
                      paddingTop: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>Ủy quyền chăm sóc:</span>
                    {isCaregiver ? (
                      <button
                        onClick={() => handleUpdateRole(member.id, 'MEMBER')}
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                      >
                        Bãi nhiệm Phó chủ hộ
                      </button>
                    ) : (
                      <button
                        onClick={() => handleUpdateRole(member.id, 'CAREGIVER')}
                        className="btn btn-primary"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                      >
                        <ShieldCheck size={14} />
                        Bổ nhiệm Phó chủ hộ
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Add Dependent Member */}
      {showAddModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99,
            padding: 20,
          }}
        >
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 520,
              padding: 32,
              background: '#0f172a',
              borderRadius: 20,
              border: '1px solid rgba(255, 255, 255, 0.15)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc' }}>
                Thêm Hồ Sơ Thành Viên Phụ Thuộc
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 20, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateDependentMember} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Họ và tên</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Cụ Nguyễn Văn Ba"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Vai vế gia đình</label>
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
                    <option value="Chắt">Chắt</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Giới tính</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="form-input"
                    style={{ background: 'rgba(15, 23, 42, 0.8)' }}
                  >
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ngày sinh / Năm sinh</label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Nhóm máu</label>
                  <select
                    value={bloodType}
                    onChange={(e) => setBloodType(e.target.value)}
                    className="form-input"
                    style={{ background: 'rgba(15, 23, 42, 0.8)' }}
                  >
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Tiền sử dị ứng (thuốc, thực phẩm)</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Dị ứng Penicillin, Paracetamol"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Bệnh lý nền đang theo dõi</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Tăng huyết áp vô căn, Đái tháo đường Tuýp 2"
                  value={underlyingConditions}
                  onChange={(e) => setUnderlyingConditions(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 14 }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn btn-secondary"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu Thành Viên'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
