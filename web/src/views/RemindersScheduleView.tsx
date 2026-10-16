import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import type { Reminder, Vaccine } from '../types';
import {
  CalendarCheck,
  Clock,
  Plus,
  Pill,
  Syringe,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Calendar as CalendarIcon,
} from 'lucide-react';

export const RemindersScheduleView: React.FC = () => {
  const { activeMember, user } = useAuth();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [vaccines, setVaccines] = useState<Vaccine[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'reminders' | 'vaccines'>('reminders');
  const [showAddModal, setShowAddModal] = useState(false);

  // New Reminder Form
  const [title, setTitle] = useState('');
  const [reminderType, setReminderType] = useState<'medication' | 'appointment' | 'vaccine' | 'vitals_check'>('medication');
  const [reminderTime, setReminderTime] = useState('08:00');
  const [dosage, setDosage] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetUserId = activeMember?.id || user?.id;

  const fetchData = async () => {
    if (!targetUserId) return;
    setLoading(true);
    try {
      const [remRes, vacRes] = await Promise.allSettled([
        apiClient.get(`/reminders/member/${targetUserId}`),
        apiClient.get(`/vaccine/schedule/${targetUserId}`),
      ]);

      if (remRes.status === 'fulfilled' && remRes.value.data?.reminders) {
        setReminders(remRes.value.data.reminders);
      } else if (remRes.status === 'fulfilled' && Array.isArray(remRes.value.data)) {
        setReminders(remRes.value.data);
      }

      if (vacRes.status === 'fulfilled') {
        const rawVac = vacRes.value.data?.schedule || vacRes.value.data?.vaccines || [];
        setVaccines(rawVac);
      }
    } catch (err) {
      console.error('Error fetching schedule data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [targetUserId]);

  const handleUpdateStatus = async (id: string, status: 'TAKEN' | 'SKIPPED') => {
    try {
      await apiClient.post(`/reminders/${id}/log`, { action: status });
      setReminders((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status } : r))
      );
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId) return;
    setSubmitting(true);
    try {
      await apiClient.post('/reminders', {
        familyMemberId: targetUserId,
        title,
        reminderType: reminderType === 'medication' ? 'Uống thuốc' : 'Khám bệnh',
        time: reminderTime,
        dosage,
        notes,
      });
      await fetchData();
      setShowAddModal(false);
      setTitle('');
      setDosage('');
      setNotes('');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể tạo lịch nhắc nhở.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Top Header */}
      <div
        className="glass-panel"
        style={{
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: '#f8fafc' }}>
            Lịch Y Tế & Nhắc Uống Thuốc: {activeMember?.name || user?.name}
          </h2>
          <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
            Theo dõi sự tuân thủ uống thuốc, lịch khám chuyên khoa định kỳ và phác đồ tiêm chủng Bộ Y Tế.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ display: 'flex', background: 'rgba(15, 23, 42, 0.6)', padding: 4, borderRadius: 10 }}>
            <button
              onClick={() => setActiveTab('reminders')}
              className={`btn ${activeTab === 'reminders' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '8px 14px', fontSize: 12 }}
            >
              <Pill size={14} /> Nhắc Thuốc & Lịch Khám
            </button>
            <button
              onClick={() => setActiveTab('vaccines')}
              className={`btn ${activeTab === 'vaccines' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '8px 14px', fontSize: 12 }}
            >
              <Syringe size={14} /> Phác Đồ Tiêm Chủng
            </button>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="btn btn-primary"
            style={{ padding: '10px 16px' }}
          >
            <Plus size={16} /> Thêm Lịch Mới
          </button>
        </div>
      </div>

      {activeTab === 'reminders' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>Đang tải lịch...</div>
          ) : reminders.length === 0 ? (
            <div className="glass-panel" style={{ textAlign: 'center', padding: '48px 20px', color: '#64748b' }}>
              <CalendarCheck size={44} color="#475569" style={{ margin: '0 auto 12px' }} />
              <div style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc' }}>Chưa có lịch nhắc nhở nào</div>
              <p style={{ fontSize: 13, marginTop: 4 }}>Thêm lịch uống thuốc để không bỏ lỡ cữ thuốc quan trọng.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 16 }}>
              {reminders.map((rem) => {
                const isTaken = rem.status === 'TAKEN';
                const isSkipped = rem.status === 'SKIPPED';

                return (
                  <div
                    key={rem.id}
                    className="glass-panel"
                    style={{
                      padding: 20,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                      borderLeft: `4px solid ${isTaken ? '#10b981' : isSkipped ? '#fb7185' : '#38bdf8'}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 18,
                          fontWeight: 800,
                          color: '#f8fafc',
                        }}
                      >
                        <Clock size={18} color="#38bdf8" />
                        {rem.reminder_time}
                      </div>

                      <span
                        className={`badge ${
                          isTaken ? 'badge-success' : isSkipped ? 'badge-danger' : 'badge-owner'
                        }`}
                      >
                        {isTaken ? 'Đã uống' : isSkipped ? 'Đã bỏ qua' : 'Chờ thực hiện'}
                      </span>
                    </div>

                    <div>
                      <h4 style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc' }}>{rem.title}</h4>
                      {rem.dosage && (
                        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                          Liều chỉ định: <strong style={{ color: '#cbd5e1' }}>{rem.dosage}</strong>
                        </div>
                      )}
                      {rem.notes && (
                        <div style={{ fontSize: 12, color: '#64748b', fontStyle: 'italic', marginTop: 2 }}>
                          {rem.notes}
                        </div>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 8 }}>
                      <button
                        onClick={() => handleUpdateStatus(rem.id, 'TAKEN')}
                        disabled={isTaken}
                        className="btn btn-primary"
                        style={{
                          flex: 1,
                          padding: '8px 0',
                          fontSize: 12,
                          opacity: isTaken ? 0.6 : 1,
                        }}
                      >
                        <CheckCircle2 size={14} />
                        Đã Uống
                      </button>

                      <button
                        onClick={() => handleUpdateStatus(rem.id, 'SKIPPED')}
                        disabled={isSkipped}
                        className="btn btn-secondary"
                        style={{
                          flex: 1,
                          padding: '8px 0',
                          fontSize: 12,
                          opacity: isSkipped ? 0.6 : 1,
                        }}
                      >
                        <XCircle size={14} />
                        Bỏ Qua
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Vaccine Tab */
        <div className="glass-panel" style={{ padding: 24 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc', marginBottom: 8 }}>
            Lịch Tiêm chủng mở rộng Việt Nam
          </h3>
          <p style={{ fontSize: 12, color: '#94a3b8', margin: '0 0 16px' }}>
            Theo Thông tư 52/2025/TT-BYT. Mũi trước ngày hiện tại cần đối chiếu sổ tiêm; lịch tiêm bù phải được cơ sở y tế xác nhận.
          </p>

          {vaccines.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b', fontSize: 13 }}>
              Chưa có dữ liệu tiêm chủng cho thành viên này.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {vaccines.map((vac) => (
                <div
                  key={vac.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 18px',
                    borderRadius: 12,
                    background: 'rgba(15, 23, 42, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: 'rgba(2, 132, 199, 0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Syringe size={20} color="#38bdf8" />
                    </div>

                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc' }}>{vac.vaccine_name}</div>
                      <div style={{ fontSize: 12, color: '#94a3b8' }}>
                        {vac.dose_name} • {vac.target_age_group || `${vac.target_age_months ?? 0} tháng`} • Hẹn: {vac.scheduled_date}
                        <br />Phòng ngừa: <span style={{ color: '#cbd5e1' }}>{vac.disease_prevented}</span>
                        {vac.administered_date ? <><br />Đã ghi nhận: {vac.administered_date}{vac.administered_location ? ` • ${vac.administered_location}` : ''}</> : null}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`badge ${
                      vac.status === 'completed'
                        ? 'badge-success'
                        : vac.status === 'overdue'
                        ? 'badge-danger'
                        : 'badge-caregiver'
                    }`}
                  >
                    {vac.status === 'completed' ? 'Đã ghi nhận' : vac.status === 'overdue' ? 'Cần xác nhận / quá hạn' : 'Sắp tới'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Add Reminder */}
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
              maxWidth: 480,
              padding: 30,
              background: '#0f172a',
              borderRadius: 20,
              border: '1px solid rgba(255, 255, 255, 0.15)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc' }}>
                Thêm Lịch Nhắc Nhở Y Tế Mới
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 20, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateReminder} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Tên thuốc / Nội dung nhắc</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Uống Amlodipine 5mg hạ huyết áp"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Loại nhắc nhở</label>
                  <select
                    value={reminderType}
                    onChange={(e: any) => setReminderType(e.target.value)}
                    className="form-input"
                    style={{ background: 'rgba(15, 23, 42, 0.8)' }}
                  >
                    <option value="medication">Uống thuốc</option>
                    <option value="appointment">Tái khám</option>
                    <option value="vaccine">Tiêm chủng</option>
                    <option value="vitals_check">Đo sinh hiệu</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Thời gian nhắc</label>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    required
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Liều lượng chỉ định</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 1 viên sau ăn sáng"
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ghi chú dặn dò</label>
                <input
                  type="text"
                  placeholder="Uống nhiều nước, không uống cùng bưởi"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 12 }}>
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
                  {submitting ? 'Đang lưu...' : 'Lưu Lịch Nhắc'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
