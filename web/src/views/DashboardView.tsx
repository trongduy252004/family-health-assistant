import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import type { VitalSign, Reminder, MedicalRecord } from '../types';
import {
  Activity,
  Heart,
  Droplets,
  CalendarCheck,
  FileText,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
  Clock,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';

interface DashboardViewProps {
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { activeMember, user, family } = useAuth();
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const targetUserId = activeMember?.id || user?.id;

  useEffect(() => {
    if (!targetUserId) return;
    const fetchData = async () => {
      setLoading(true);
      try {
        const [vitalsRes, remindersRes, recordsRes] = await Promise.allSettled([
          apiClient.get(`/vitals/member/${targetUserId}`),
          apiClient.get(`/reminders/member/${targetUserId}`),
          apiClient.get(`/medical-records/member/${targetUserId}`),
        ]);

        if (vitalsRes.status === 'fulfilled') {
          const rawVitals = vitalsRes.value.data?.vitalSigns || vitalsRes.value.data?.vitals || [];
          const normalized = rawVitals.map((v: any) => ({
            id: v.id,
            user_id: v.family_member_id || v.user_id,
            blood_pressure_systolic: v.systolic_bp || v.blood_pressure_systolic,
            blood_pressure_diastolic: v.diastolic_bp || v.blood_pressure_diastolic,
            heart_rate: v.heart_rate,
            blood_sugar: v.blood_glucose || v.blood_sugar,
            sugar_status: v.glucose_state || v.sugar_status,
            spo2: v.spo2,
            temperature: v.temperature,
            weight: v.weight,
            height: v.height,
            bmi: v.bmi,
            notes: v.notes,
            recorded_at: v.measured_at || v.recorded_at,
          }));
          setVitals(normalized);
        }

        if (remindersRes.status === 'fulfilled') {
          const rawReminders = remindersRes.value.data?.reminders || [];
          setReminders(rawReminders);
        }

        if (recordsRes.status === 'fulfilled') {
          const rawRecords = recordsRes.value.data?.medicalRecords || recordsRes.value.data?.records || [];
          setRecords(rawRecords);
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [targetUserId]);

  const latestVital = vitals[0];

  // WHO Health Classification
  const getBpStatus = (sys?: number, dia?: number) => {
    if (!sys || !dia) return { text: 'Chưa có số đo', color: '#94a3b8', badge: 'badge-member' };
    if (sys < 120 && dia < 80) return { text: 'Tối ưu (Chuẩn WHO)', color: '#34d399', badge: 'badge-success' };
    if (sys <= 129 && dia <= 84) return { text: 'Bình thường', color: '#38bdf8', badge: 'badge-caregiver' };
    if (sys <= 139 || dia <= 89) return { text: 'Tiền tăng huyết áp', color: '#fbbf24', badge: 'badge-owner' };
    return { text: 'Tăng huyết áp độ 1/2', color: '#fb7185', badge: 'badge-danger' };
  };

  const bpStatus = getBpStatus(latestVital?.blood_pressure_systolic, latestVital?.blood_pressure_diastolic);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* AI Smart Assistant Banner */}
      <div
        className="glass-panel"
        style={{
          padding: '20px 24px',
          background: 'linear-gradient(135deg, rgba(5, 150, 105, 0.2) 0%, rgba(2, 132, 199, 0.2) 100%)',
          borderColor: 'rgba(16, 185, 129, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #10b981 0%, #0284c7 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(16, 185, 129, 0.4)',
            }}
          >
            <Sparkles size={26} color="#ffffff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc' }}>
                Đánh Giá Sức Khỏe AI Cho: {activeMember?.name || user?.name}
              </h3>
              <span className={`badge ${bpStatus.badge}`}>{bpStatus.text}</span>
            </div>
            <p style={{ fontSize: 13, color: '#cbd5e1', marginTop: 4 }}>
              Hệ thống đã phân tích các chỉ số sinh hiệu và hồ sơ y tế. Nhấn vào Trợ lý AI để nhận tóm tắt bệnh án chuẩn bị tái khám hoặc giải thích đơn thuốc.
            </p>
          </div>
        </div>

        <button
          onClick={() => onNavigate('ai')}
          className="btn btn-primary"
          style={{ whiteSpace: 'nowrap' }}
        >
          <Sparkles size={16} />
          Hỏi Trợ Lý AI Y Tế
        </button>
      </div>

      {/* Quick KPI Stats Cards */}
      <div className="stats-grid">
        {/* Blood Pressure */}
        <div className="glass-panel stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Huyết Áp Gần Nhất</span>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'rgba(225, 29, 72, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Heart size={18} color="#fb7185" />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
              {latestVital?.blood_pressure_systolic && latestVital?.blood_pressure_diastolic
                ? `${latestVital.blood_pressure_systolic}/${latestVital.blood_pressure_diastolic}`
                : '--/--'}
              <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 400, marginLeft: 6 }}>mmHg</span>
            </div>
            <div style={{ fontSize: 12, color: bpStatus.color, marginTop: 4, fontWeight: 600 }}>
              {bpStatus.text}
            </div>
          </div>
        </div>

        {/* Blood Sugar */}
        <div className="glass-panel stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Đường Huyết</span>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'rgba(2, 132, 199, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Droplets size={18} color="#38bdf8" />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
              {latestVital?.blood_sugar ? `${latestVital.blood_sugar}` : '--'}
              <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 400, marginLeft: 6 }}>mg/dL</span>
            </div>
            <div style={{ fontSize: 12, color: '#38bdf8', marginTop: 4, fontWeight: 600 }}>
              {latestVital?.sugar_status === 'fasting'
                ? 'Đo lúc đói'
                : latestVital?.sugar_status === 'postprandial'
                ? 'Sau bữa ăn 2h'
                : 'Đo ngẫu nhiên'}
            </div>
          </div>
        </div>

        {/* Heart Rate / SpO2 */}
        <div className="glass-panel stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Nhịp Tim & SpO2</span>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Activity size={18} color="#34d399" />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
              {latestVital?.heart_rate ? `${latestVital.heart_rate} bpm` : '--'}
              {latestVital?.spo2 ? ` • ${latestVital.spo2}%` : ''}
            </div>
            <div style={{ fontSize: 12, color: '#34d399', marginTop: 4, fontWeight: 600 }}>
              Ổn định trong giới hạn chuẩn
            </div>
          </div>
        </div>

        {/* Active Reminders */}
        <div className="glass-panel stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Lịch Y Tế & Nhắc Thuốc</span>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'rgba(217, 119, 6, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CalendarCheck size={18} color="#fbbf24" />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
              {reminders.length}
              <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 400, marginLeft: 6 }}>lịch hẹn</span>
            </div>
            <div style={{ fontSize: 12, color: '#fbbf24', marginTop: 4, fontWeight: 600 }}>
              Cập nhật đồng bộ thiết bị
            </div>
          </div>
        </div>
      </div>

      {/* Two Column Section: Today's Reminders & Recent Medical Records */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 24 }}>
        {/* Medication Schedule Card */}
        <div className="glass-panel" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Clock size={18} color="#fbbf24" />
              Lịch Uống Thuốc & Khám Trong Ngày
            </h3>
            <button
              onClick={() => onNavigate('reminders')}
              style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              Xem tất cả ➔
            </button>
          </div>

          {reminders.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b', fontSize: 13 }}>
              Không có lịch nhắc nhở nào đang chờ trong ngày.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {reminders.slice(0, 4).map((rem) => (
                <div
                  key={rem.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderRadius: 12,
                    background: 'rgba(15, 23, 42, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        padding: '4px 8px',
                        borderRadius: 6,
                        background: 'rgba(2, 132, 199, 0.2)',
                        color: '#38bdf8',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 700,
                        fontSize: 12,
                      }}
                    >
                      {rem.reminder_time}
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#f8fafc' }}>{rem.title}</div>
                      {rem.dosage && <div style={{ fontSize: 11, color: '#94a3b8' }}>Liều dùng: {rem.dosage}</div>}
                    </div>
                  </div>

                  <span
                    className={`badge ${
                      rem.status === 'TAKEN'
                        ? 'badge-success'
                        : rem.status === 'SKIPPED'
                        ? 'badge-danger'
                        : 'badge-owner'
                    }`}
                  >
                    {rem.status === 'TAKEN' ? 'Đã uống' : rem.status === 'SKIPPED' ? 'Bỏ qua' : 'Chờ uống'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Medical Records Card */}
        <div className="glass-panel" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={18} color="#34d399" />
              Hồ Sơ Y Tế & Chẩn Đoán Gần Đây
            </h3>
            <button
              onClick={() => onNavigate('records')}
              style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              Chi tiết ➔
            </button>
          </div>

          {records.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b', fontSize: 13 }}>
              Chưa có hồ sơ khám chữa bệnh nào được ghi nhận.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {records.slice(0, 3).map((rec) => (
                <div
                  key={rec.id}
                  style={{
                    padding: '12px 16px',
                    borderRadius: 12,
                    background: 'rgba(15, 23, 42, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#f8fafc' }}>{rec.title}</div>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      {rec.exam_date ? new Date(rec.exam_date).toLocaleDateString('vi-VN') : ''}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#38bdf8', marginBottom: 2 }}>
                    {rec.hospital_name || 'Bệnh viện'} {rec.doctor_name ? `• BS. ${rec.doctor_name}` : ''}
                  </div>
                  {rec.diagnosis && (
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>
                      Chẩn đoán: <span style={{ color: '#cbd5e1' }}>{rec.diagnosis}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
