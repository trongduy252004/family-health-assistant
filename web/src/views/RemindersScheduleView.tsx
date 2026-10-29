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
  Search,
  Filter,
  Trash2,
  Activity,
  ShieldCheck,
  Info,
  CalendarDays,
  Check,
} from 'lucide-react';

export const RemindersScheduleView: React.FC = () => {
  const { activeMember, user } = useAuth();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [vaccines, setVaccines] = useState<Vaccine[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'reminders' | 'vaccines'>('reminders');
  const [showAddModal, setShowAddModal] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  // New Reminder Form
  const [title, setTitle] = useState('');
  const [reminderType, setReminderType] = useState<'medication' | 'appointment' | 'vaccine' | 'vitals_check'>('medication');
  const [reminderTime, setReminderTime] = useState('08:00');
  const [frequencyType, setFrequencyType] = useState<'daily' | 'none' | 'weekly'>('daily');
  const [dosage, setDosage] = useState('');
  const [notes, setNotes] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetUserId = activeMember?.id || user?.id;

  const fetchData = async () => {
    if (!targetUserId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [remRes, vacRes] = await Promise.allSettled([
        apiClient.get(`/reminders/member/${targetUserId}`),
        apiClient.get(`/vaccine/schedule/${targetUserId}`),
      ]);

      if (remRes.status === 'fulfilled') {
        const rawRem = remRes.value.data?.reminders || (Array.isArray(remRes.value.data) ? remRes.value.data : []);
        const todayStr = new Date().toISOString().split('T')[0];

        const normalized: Reminder[] = rawRem.map((r: any) => {
          const times = Array.isArray(r.reminder_times) && r.reminder_times.length > 0
            ? r.reminder_times
            : [r.reminder_time || '08:00'];
          const firstTime = times[0] || '08:00';

          // Tìm log của ngày hôm nay
          const todayLog = Array.isArray(r.recent_logs)
            ? r.recent_logs.find((log: any) => {
                const logDate = (log.scheduled_time || log.action_time || '').substring(0, 10);
                return logDate === todayStr;
              })
            : null;

          let status: 'PENDING' | 'TAKEN' | 'SKIPPED' = 'PENDING';
          if (todayLog) {
            status = todayLog.status === 'completed' ? 'TAKEN' : 'SKIPPED';
          } else if (r.status) {
            status = r.status === 'TAKEN' || r.status === 'completed' ? 'TAKEN' : r.status === 'SKIPPED' || r.status === 'skipped' ? 'SKIPPED' : 'PENDING';
          }

          // Nhận diện dosage từ ghi chú nếu có
          let parsedDosage = r.dosage || '';
          let cleanNotes = r.notes || '';
          if (!parsedDosage && cleanNotes.includes('[Liều:')) {
            const match = cleanNotes.match(/\[Liều:\s*([^\]]+)\]/);
            if (match) {
              parsedDosage = match[1];
              cleanNotes = cleanNotes.replace(/\[Liều:\s*([^\]]+)\]/, '').trim();
            }
          }

          return {
            id: r.id,
            user_id: r.family_member_id || r.user_id,
            title: r.title || 'Lịch nhắc',
            reminder_type: r.reminder_type || 'medication',
            reminder_time: firstTime,
            reminder_times: times,
            frequency_type: r.frequency_type || 'daily',
            dosage: parsedDosage,
            notes: cleanNotes,
            status,
            is_active: r.is_active !== false,
            start_date: r.start_date,
            end_date: r.end_date,
            recent_logs: r.recent_logs || [],
          };
        });
        setReminders(normalized);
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

  const handleUpdateStatus = async (rem: Reminder, newStatus: 'TAKEN' | 'SKIPPED') => {
    try {
      const scheduledTime = rem.reminder_time ? `${rem.reminder_time}:00` : '08:00:00';
      await apiClient.post(`/reminders/${rem.id}/log`, {
        scheduledTime,
        status: newStatus === 'TAKEN' ? 'completed' : 'skipped',
      });
      setReminders((prev) =>
        prev.map((r) => (r.id === rem.id ? { ...r, status: newStatus } : r))
      );
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể cập nhật trạng thái nhắc nhở.');
    }
  };

  const handleDeleteReminder = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Bạn có chắc chắn muốn xóa lịch nhắc nhở này?')) return;
    try {
      await apiClient.delete(`/reminders/${id}`);
      setReminders((prev) => prev.filter((r) => r.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể xóa lịch nhắc nhở.');
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId) return;
    setSubmitting(true);
    try {
      const combinedNotes = dosage ? `[Liều: ${dosage}] ${notes}`.trim() : notes;

      await apiClient.post('/reminders', {
        familyMemberId: targetUserId,
        title,
        reminderType,
        frequencyType,
        reminderTimes: [reminderTime],
        startDate: startDate || new Date().toISOString().split('T')[0],
        endDate: frequencyType === 'none' ? startDate : endDate || undefined,
        notes: combinedNotes,
      });

      await fetchData();
      setShowAddModal(false);
      setTitle('');
      setDosage('');
      setNotes('');
      setEndDate('');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể tạo lịch nhắc nhở.');
    } finally {
      setSubmitting(false);
    }
  };

  // KPI Calculations
  const totalReminders = reminders.length;
  const takenCount = reminders.filter((r) => r.status === 'TAKEN').length;
  const skippedCount = reminders.filter((r) => r.status === 'SKIPPED').length;
  const pendingCount = reminders.filter((r) => r.status === 'PENDING').length;
  const complianceRate = totalReminders > 0 ? Math.round((takenCount / totalReminders) * 100) : 100;

  const completedVaccines = vaccines.filter((v) => v.status === 'completed').length;
  const overdueVaccines = vaccines.filter((v) => v.status === 'overdue').length;
  const upcomingVaccines = vaccines.filter((v) => v.status !== 'completed' && v.status !== 'overdue').length;

  // Filtering
  const filteredReminders = reminders.filter((r) => {
    const q = (searchQuery || '').toLowerCase().trim();
    const titleMatch = (r.title || '').toLowerCase().includes(q);
    const dosageMatch = (r.dosage || '').toLowerCase().includes(q);
    const notesMatch = (r.notes || '').toLowerCase().includes(q);
    const matchesSearch = !q || titleMatch || dosageMatch || notesMatch;

    const matchesType =
      filterType === 'ALL' ||
      (filterType === 'medication' && (r.reminder_type === 'medication' || r.reminder_type === 'Uống thuốc')) ||
      (filterType === 'appointment' && (r.reminder_type === 'appointment' || r.reminder_type === 'checkup' || r.reminder_type === 'Khám bệnh')) ||
      (filterType === 'vitals_check' && (r.reminder_type === 'vitals_check' || r.reminder_type === 'Đo sinh hiệu')) ||
      (filterType === 'vaccine' && (r.reminder_type === 'vaccine' || r.reminder_type === 'Tiêm chủng'));

    const matchesStatus =
      filterStatus === 'ALL' ||
      (filterStatus === 'PENDING' && r.status === 'PENDING') ||
      (filterStatus === 'TAKEN' && r.status === 'TAKEN') ||
      (filterStatus === 'SKIPPED' && r.status === 'SKIPPED');

    return matchesSearch && matchesType && matchesStatus;
  });

  const filteredVaccines = vaccines.filter((v) => {
    const q = (searchQuery || '').toLowerCase().trim();
    const nameMatch = (v.vaccine_name || '').toLowerCase().includes(q);
    const diseaseMatch = (v.disease_prevented || '').toLowerCase().includes(q);
    const doseMatch = (v.dose_name || '').toLowerCase().includes(q);
    const matchesSearch = !q || nameMatch || diseaseMatch || doseMatch;

    const matchesStatus =
      filterStatus === 'ALL' ||
      (filterStatus === 'completed' && v.status === 'completed') ||
      (filterStatus === 'overdue' && v.status === 'overdue') ||
      (filterStatus === 'upcoming' && v.status !== 'completed' && v.status !== 'overdue');

    return matchesSearch && matchesStatus;
  });

  const getReminderTypeLabel = (type: string) => {
    switch (type) {
      case 'medication':
      case 'Uống thuốc':
        return { label: 'Uống thuốc', color: '#10b981', icon: Pill };
      case 'appointment':
      case 'checkup':
      case 'Khám bệnh':
        return { label: 'Tái khám', color: '#38bdf8', icon: CalendarIcon };
      case 'vaccine':
      case 'Tiêm chủng':
        return { label: 'Tiêm chủng', color: '#a855f7', icon: Syringe };
      case 'vitals_check':
      case 'Đo sinh hiệu':
        return { label: 'Đo sinh hiệu', color: '#f59e0b', icon: Activity };
      default:
        return { label: 'Lịch nhắc', color: '#94a3b8', icon: Clock };
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* 1. Header Banner đồng bộ với Bệnh Án & Sinh Hiệu */}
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

        <button
          onClick={() => setShowAddModal(true)}
          className="btn btn-primary"
          style={{ padding: '10px 18px' }}
        >
          <Plus size={16} />
          Thêm Lịch Mới
        </button>
      </div>

      {/* 2. Primary KPI Stats Grid - Đồng bộ với Vitals & Expenses */}
      <div className="stats-grid">
        {/* Tuân thủ điều trị */}
        <div className="glass-panel stat-card" style={{ borderLeft: '4px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Tuân Thủ Uống Thuốc</span>
            <CheckCircle2 size={18} color="#10b981" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {complianceRate}%
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: '#94a3b8' }}>
              Đã uống {takenCount}/{totalReminders} cữ thuốc
            </span>
            <span
              className={`badge ${
                complianceRate >= 80 ? 'badge-success' : complianceRate >= 50 ? 'badge-owner' : 'badge-danger'
              }`}
            >
              {complianceRate >= 80 ? 'Xuất sắc' : complianceRate >= 50 ? 'Cần chú ý' : 'Bỏ cữ nhiều'}
            </span>
          </div>
        </div>

        {/* Cữ thuốc chờ thực hiện */}
        <div className="glass-panel stat-card" style={{ borderLeft: '4px solid #38bdf8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Cữ Chờ Thực Hiện</span>
            <Clock size={18} color="#38bdf8" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {pendingCount}
            <span style={{ fontSize: 14, color: '#94a3b8', fontWeight: 500, marginLeft: 6 }}>cữ hôm nay</span>
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>
            {skippedCount > 0 ? `Đã bỏ qua ${skippedCount} cữ` : 'Không có cữ thuốc nào bị bỏ qua'}
          </div>
        </div>

        {/* Tiêm chủng mở rộng */}
        <div className="glass-panel stat-card" style={{ borderLeft: '4px solid #a855f7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Tiêm Chủng Mở Rộng</span>
            <Syringe size={18} color="#a855f7" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {completedVaccines}/{vaccines.length || 0}
            <span style={{ fontSize: 14, color: '#94a3b8', fontWeight: 500, marginLeft: 6 }}>mũi tiêm</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
            <span style={{ color: overdueVaccines > 0 ? '#fb7185' : '#94a3b8' }}>
              {overdueVaccines > 0 ? `${overdueVaccines} mũi quá hạn/cần tiêm` : `${upcomingVaccines} mũi sắp tới`}
            </span>
            <span className="badge badge-caregiver">TT 52/2025/TT-BYT</span>
          </div>
        </div>

        {/* Tổng số phác đồ & lịch */}
        <div className="glass-panel stat-card" style={{ borderLeft: '4px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Lịch Đang Theo Dõi</span>
            <CalendarCheck size={18} color="#f59e0b" />
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {totalReminders}
            <span style={{ fontSize: 14, color: '#94a3b8', fontWeight: 500, marginLeft: 6 }}>lịch chủ động</span>
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>
            Bao gồm thuốc hàng ngày, tái khám và theo dõi
          </div>
        </div>
      </div>

      {/* 3. Header Controls: Search & Tabs & Filter Buttons - Đồng bộ với Bệnh Án */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 280, flexWrap: 'wrap' }}>
          {/* Search Bar */}
          <div style={{ position: 'relative', width: '100%', maxWidth: 300 }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: 12, top: 13 }} />
            <input
              type="text"
              placeholder={activeTab === 'reminders' ? 'Tìm tên thuốc, cữ uống, ghi chú...' : 'Tìm tên vắc xin, bệnh phòng ngừa...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: 38, paddingRight: 12, paddingTop: 9, paddingBottom: 9, fontSize: 13 }}
            />
          </div>

          {/* Tab Switcher Pills */}
          <div style={{ display: 'flex', background: 'rgba(15, 23, 42, 0.7)', padding: 3, borderRadius: 10, border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <button
              onClick={() => {
                setActiveTab('reminders');
                setFilterStatus('ALL');
              }}
              className={`btn ${activeTab === 'reminders' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '7px 14px', fontSize: 12, borderRadius: 8 }}
            >
              <Pill size={14} /> Nhắc Thuốc & Lịch Khám ({reminders.length})
            </button>
            <button
              onClick={() => {
                setActiveTab('vaccines');
                setFilterStatus('ALL');
              }}
              className={`btn ${activeTab === 'vaccines' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '7px 14px', fontSize: 12, borderRadius: 8 }}
            >
              <Syringe size={14} /> Phác Đồ Tiêm Chủng ({vaccines.length})
            </button>
          </div>
        </div>

        {/* Context Filters */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {activeTab === 'reminders' ? (
            <>
              {/* Type Filters */}
              {['ALL', 'medication', 'appointment', 'vitals_check'].map((type) => (
                <button
                  key={type}
                  onClick={() => setFilterType(type)}
                  className={`btn ${filterType === type ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '7px 11px', fontSize: 12 }}
                >
                  {type === 'ALL'
                    ? 'Tất cả loại'
                    : type === 'medication'
                    ? 'Uống thuốc'
                    : type === 'appointment'
                    ? 'Tái khám'
                    : 'Đo sinh hiệu'}
                </button>
              ))}

              <div style={{ width: 1, height: 20, background: 'rgba(255, 255, 255, 0.1)', margin: '0 4px' }} />

              {/* Status Filters */}
              {['ALL', 'PENDING', 'TAKEN', 'SKIPPED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`btn ${filterStatus === st ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '7px 11px', fontSize: 12 }}
                >
                  {st === 'ALL'
                    ? 'Tất cả trạng thái'
                    : st === 'PENDING'
                    ? 'Chờ thực hiện'
                    : st === 'TAKEN'
                    ? 'Đã uống'
                    : 'Đã bỏ qua'}
                </button>
              ))}
            </>
          ) : (
            <>
              {['ALL', 'completed', 'upcoming', 'overdue'].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`btn ${filterStatus === st ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '7px 12px', fontSize: 12 }}
                >
                  {st === 'ALL'
                    ? 'Tất cả mũi tiêm'
                    : st === 'completed'
                    ? 'Đã ghi nhận'
                    : st === 'upcoming'
                    ? 'Sắp tới'
                    : 'Quá hạn / Cần xác nhận'}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* 4. Main View Content */}
      {activeTab === 'reminders' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
              Đang tải danh sách lịch nhắc nhở y tế...
            </div>
          ) : filteredReminders.length === 0 ? (
            <div className="glass-panel" style={{ textAlign: 'center', padding: '56px 20px', color: '#64748b' }}>
              <CalendarCheck size={48} color="#475569" style={{ margin: '0 auto 16px' }} />
              <div style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc', marginBottom: 6 }}>
                Không tìm thấy lịch nhắc phù hợp
              </div>
              <p style={{ fontSize: 13, maxWidth: 420, margin: '0 auto 20px' }}>
                {reminders.length === 0
                  ? 'Thành viên này chưa có lịch uống thuốc hay hẹn tái khám nào. Hãy thêm lịch mới để được AI hỗ trợ nhắc nhở đúng giờ.'
                  : 'Không có kết quả nào khớp với bộ lọc hoặc từ khóa tìm kiếm của bạn.'}
              </p>
              {reminders.length === 0 && (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="btn btn-primary"
                  style={{ padding: '9px 18px', fontSize: 13 }}
                >
                  <Plus size={15} /> Thêm Lịch Nhắc Đầu Tiên
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 16 }}>
              {filteredReminders.map((rem) => {
                const isTaken = rem.status === 'TAKEN';
                const isSkipped = rem.status === 'SKIPPED';
                const typeMeta = getReminderTypeLabel(rem.reminder_type);
                const IconComponent = typeMeta.icon;

                return (
                  <div
                    key={rem.id}
                    className="glass-panel"
                    style={{
                      padding: '10px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      borderRadius: 12,
                      background: isTaken
                        ? 'rgba(16, 185, 129, 0.15)'
                        : isSkipped
                        ? 'rgba(51, 65, 85, 0.75)'
                        : 'rgba(30, 41, 59, 0.75)',
                      borderColor: isTaken
                        ? 'rgba(16, 185, 129, 0.4)'
                        : isSkipped
                        ? 'rgba(148, 163, 184, 0.3)'
                        : 'rgba(255, 255, 255, 0.08)',
                      borderLeft: `4px solid ${isTaken ? '#10b981' : isSkipped ? '#94a3b8' : '#38bdf8'}`,
                      position: 'relative',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {/* Hàng 1: Giờ nhắc + Loại lịch + Nút xóa */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            fontFamily: 'var(--font-mono)',
                            fontSize: 15,
                            fontWeight: 700,
                            color: isTaken ? '#34d399' : isSkipped ? '#94a3b8' : '#f8fafc',
                          }}
                        >
                          <Clock size={14} color={isTaken ? '#34d399' : isSkipped ? '#94a3b8' : '#38bdf8'} />
                          {rem.reminder_time}
                        </div>

                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: isSkipped ? '#94a3b8' : typeMeta.color,
                            background: isSkipped ? 'rgba(148, 163, 184, 0.12)' : `${typeMeta.color}15`,
                            border: `1px solid ${isSkipped ? 'rgba(148, 163, 184, 0.25)' : `${typeMeta.color}35`}`,
                            padding: '1px 6px',
                            borderRadius: 4,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <IconComponent size={11} />
                          {typeMeta.label}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          className={`badge ${
                            isTaken ? 'badge-success' : isSkipped ? 'badge-member' : 'badge-owner'
                          }`}
                          style={{
                            fontSize: 10,
                            padding: '2px 7px',
                            background: isSkipped ? 'rgba(148, 163, 184, 0.15)' : undefined,
                            color: isSkipped ? '#cbd5e1' : undefined,
                          }}
                        >
                          {isTaken ? '✓ Đã xong' : isSkipped ? '✕ Bỏ qua' : 'Chờ thực hiện'}
                        </span>

                        <button
                          onClick={(e) => handleDeleteReminder(rem.id, e)}
                          title="Xóa lịch nhắc"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#64748b',
                            cursor: 'pointer',
                            padding: 2,
                            borderRadius: 4,
                            display: 'flex',
                            alignItems: 'center',
                            transition: 'color 0.2s',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = '#fb7185')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = '#64748b')}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Hàng 2: Tên thuốc / Nội dung nhắc */}
                    <div>
                      <h4
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          color: isTaken ? '#ecfdf5' : isSkipped ? '#cbd5e1' : '#f8fafc',
                          lineHeight: 1.3,
                          margin: 0,
                        }}
                      >
                        {rem.title}
                      </h4>
                      {rem.dosage && (
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                          Liều lượng: <strong style={{ color: isTaken ? '#a7f3d0' : '#38bdf8' }}>{rem.dosage}</strong>
                        </div>
                      )}
                      {rem.notes && (
                        <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', marginTop: 2 }}>
                          {rem.notes}
                        </div>
                      )}
                    </div>

                    {/* Hàng 3: Nút Hoàn thành & Bỏ qua */}
                    <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 2 }}>
                      <button
                        onClick={() => handleUpdateStatus(rem, 'TAKEN')}
                        disabled={isTaken}
                        className={`btn ${isTaken ? 'btn-secondary' : 'btn-primary'}`}
                        style={{
                          flex: 1,
                          padding: '5px 0',
                          fontSize: 11,
                          background: isTaken ? 'rgba(16, 185, 129, 0.25)' : undefined,
                          color: isTaken ? '#34d399' : undefined,
                          borderColor: isTaken ? '#10b981' : undefined,
                          cursor: isTaken ? 'default' : 'pointer',
                        }}
                      >
                        <CheckCircle2 size={12} />
                        {isTaken ? 'Đã Hoàn Thành' : 'Hoàn Thành'}
                      </button>

                      <button
                        onClick={() => handleUpdateStatus(rem, 'SKIPPED')}
                        disabled={isSkipped}
                        className="btn btn-secondary"
                        style={{
                          flex: 1,
                          padding: '5px 0',
                          fontSize: 11,
                          background: isSkipped ? 'rgba(148, 163, 184, 0.2)' : undefined,
                          color: isSkipped ? '#94a3b8' : undefined,
                          borderColor: isSkipped ? 'rgba(148, 163, 184, 0.3)' : undefined,
                          cursor: isSkipped ? 'default' : 'pointer',
                        }}
                      >
                        <XCircle size={12} />
                        {isSkipped ? 'Đã Bỏ Qua' : 'Bỏ Qua'}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={18} color="#38bdf8" />
                Lịch Tiêm Chủng Mở Rộng Quốc Gia (TCMR)
              </h3>
              <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>
                Cập nhật chuẩn theo Thông tư 52/2025/TT-BYT Bộ Y Tế. Mũi tiêm trước ngày hiện tại cần đối chiếu sổ tiêm thực tế; lịch tiêm bù phải có tư vấn của cơ sở tiêm chủng.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="badge badge-success">Đã tiêm: {completedVaccines}</span>
              <span className="badge badge-caregiver">Sắp tới: {upcomingVaccines}</span>
              {overdueVaccines > 0 && <span className="badge badge-danger">Cần tiêm bù: {overdueVaccines}</span>}
            </div>
          </div>

          {filteredVaccines.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748b', fontSize: 13 }}>
              {vaccines.length === 0
                ? 'Chưa có dữ liệu tiêm chủng cho thành viên này.'
                : 'Không tìm thấy mũi vắc xin nào phù hợp với bộ lọc.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredVaccines.map((vac) => (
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
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 10,
                        background:
                          vac.status === 'completed'
                            ? 'rgba(16, 185, 129, 0.15)'
                            : vac.status === 'overdue'
                            ? 'rgba(225, 29, 72, 0.15)'
                            : 'rgba(2, 132, 199, 0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Syringe
                        size={20}
                        color={
                          vac.status === 'completed'
                            ? '#34d399'
                            : vac.status === 'overdue'
                            ? '#fb7185'
                            : '#38bdf8'
                        }
                      />
                    </div>

                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc' }}>
                        {vac.vaccine_name} <span style={{ color: '#38bdf8', fontSize: 13 }}>({vac.dose_name})</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                        Độ tuổi khuyến nghị: <strong style={{ color: '#cbd5e1' }}>{vac.target_age_group || `${vac.target_age_months ?? 0} tháng`}</strong>
                        {' • '}Hạn hẹn: <strong style={{ color: '#f8fafc' }}>{vac.scheduled_date}</strong>
                        <br />
                        Phòng ngừa: <span style={{ color: '#a855f7', fontWeight: 500 }}>{vac.disease_prevented}</span>
                        {vac.administered_date && (
                          <>
                            {' • '}Đã tiêm ngày: <span style={{ color: '#34d399' }}>{vac.administered_date}</span>
                            {vac.administered_location ? ` tại ${vac.administered_location}` : ''}
                          </>
                        )}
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
                    {vac.status === 'completed'
                      ? 'Đã ghi nhận'
                      : vac.status === 'overdue'
                      ? 'Cần xác nhận / quá hạn'
                      : 'Sắp tới'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Medical Advice / Compliance Tip Panel */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 20px',
          background: 'rgba(5, 150, 105, 0.08)',
          borderColor: 'rgba(16, 185, 129, 0.25)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: 14,
        }}
      >
        <Info size={20} color="#34d399" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: 13, lineHeight: 1.6, color: '#cbd5e1' }}>
          <strong style={{ color: '#34d399' }}>Nguyên tắc tuân thủ điều trị an toàn:</strong> Dùng thuốc đúng giờ, đúng liều lượng chỉ định theo toa của bác sĩ chuyên khoa giúp tối ưu hiệu quả trị liệu và hạn chế tình trạng đề kháng kháng sinh. Không được tự ý ngưng hoặc thay đổi liều mà không có hướng dẫn từ bác sĩ điều trị.
        </div>
      </div>

      {/* 6. Modal Add Reminder Hoàn Chỉnh & Đồng Bộ */}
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
              padding: 28,
              background: '#0f172a',
              borderRadius: 20,
              border: '1px solid rgba(255, 255, 255, 0.15)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc' }}>
                  Thêm Lịch Nhắc Y Tế Mới
                </h3>
                <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                  Áp dụng cho thành viên: <strong style={{ color: '#34d399' }}>{activeMember?.name || user?.name}</strong>
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 20, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateReminder} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                  Tên thuốc / Nội dung nhắc <span style={{ color: '#fb7185' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Amlodipine 5mg hạ huyết áp"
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
                    style={{ background: 'rgba(15, 23, 42, 0.9)' }}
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Tần suất lặp lại</label>
                  <select
                    value={frequencyType}
                    onChange={(e: any) => setFrequencyType(e.target.value)}
                    className="form-input"
                    style={{ background: 'rgba(15, 23, 42, 0.9)' }}
                  >
                    <option value="daily">Hàng ngày (Daily)</option>
                    <option value="none">Một lần duy nhất (Once)</option>
                    <option value="weekly">Hàng tuần (Weekly)</option>
                  </select>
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
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ngày bắt đầu</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="form-input"
                  />
                </div>

                {frequencyType !== 'none' && (
                  <div>
                    <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ngày kết thúc (tùy chọn)</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="form-input"
                    />
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ghi chú dặn dò của bác sĩ</label>
                <input
                  type="text"
                  placeholder="Uống nhiều nước, cách bữa ăn 30 phút..."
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
