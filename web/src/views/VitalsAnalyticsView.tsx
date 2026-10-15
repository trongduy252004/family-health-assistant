import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import type { VitalSign } from '../types';
import {
  Activity,
  Heart,
  Droplets,
  Plus,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  Thermometer,
  Gauge,
  Calendar,
} from 'lucide-react';

export const VitalsAnalyticsView: React.FC = () => {
  const { activeMember, user } = useAuth();
  const [vitals, setVitals] = useState<VitalSign[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLogModal, setShowLogModal] = useState(false);

  // New Vital Sign Form
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [bloodSugar, setBloodSugar] = useState('');
  const [sugarStatus, setSugarStatus] = useState<'fasting' | 'postprandial' | 'random'>('fasting');
  const [spo2, setSpo2] = useState('');
  const [temperature, setTemperature] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetUserId = activeMember?.id || user?.id;

  const fetchVitals = async () => {
    if (!targetUserId) return;
    setLoading(true);
    try {
      const res = await apiClient.get(`/vitals/member/${targetUserId}`);
      const rawVitals = res.data?.vitalSigns || res.data?.vitals || [];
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
    } catch (err) {
      console.error('Error fetching vitals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVitals();
  }, [targetUserId]);

  const handleLogVital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId) return;
    setSubmitting(true);
    try {
      const payload: any = {
        familyMemberId: targetUserId,
        notes,
      };
      if (systolic) payload.systolicBp = Number(systolic);
      if (diastolic) payload.diastolicBp = Number(diastolic);
      if (heartRate) payload.heartRate = Number(heartRate);
      if (bloodSugar) {
        payload.bloodGlucose = Number(bloodSugar);
        payload.glucoseState = sugarStatus;
      }
      if (spo2) payload.spO2 = Number(spo2);

      await apiClient.post('/vitals', payload);
      await fetchVitals();
      setShowLogModal(false);
      // reset
      setSystolic('');
      setDiastolic('');
      setHeartRate('');
      setBloodSugar('');
      setNotes('');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể lưu chỉ số sinh hiệu.');
    } finally {
      setSubmitting(false);
    }
  };

  const latest = vitals[0];

  // WHO BP Classifier
  const classifyBp = (sys?: number, dia?: number) => {
    if (!sys || !dia) return { label: 'Chưa có dữ liệu', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.15)' };
    if (sys < 120 && dia < 80) return { label: 'Tối ưu (WHO Optimal)', color: '#34d399', bg: 'rgba(52, 211, 153, 0.15)' };
    if (sys <= 129 && dia <= 84) return { label: 'Bình thường (Normal)', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' };
    if (sys <= 139 || dia <= 89) return { label: 'Tiền tăng huyết áp (Pre-HTN)', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.15)' };
    if (sys <= 159 || dia <= 99) return { label: 'Tăng huyết áp độ 1 (Stage 1)', color: '#fb7185', bg: 'rgba(251, 113, 133, 0.15)' };
    return { label: 'Tăng huyết áp độ 2 (Stage 2 Cấp cứu)', color: '#e11d48', bg: 'rgba(225, 29, 72, 0.2)' };
  };

  const bpInfo = classifyBp(latest?.blood_pressure_systolic, latest?.blood_pressure_diastolic);

  // SVG Chart points calculation for blood pressure trend
  const reversedVitals = [...vitals].reverse().slice(-10);
  const chartHeight = 160;
  const chartWidth = 580;
  const maxSys = 180;
  const minSys = 60;

  const getPoints = (isSys: boolean) => {
    if (reversedVitals.length === 0) return '';
    const stepX = chartWidth / (Math.max(reversedVitals.length - 1, 1));
    return reversedVitals
      .map((v, i) => {
        const val = isSys ? (v.blood_pressure_systolic || 120) : (v.blood_pressure_diastolic || 80);
        const y = chartHeight - ((val - minSys) / (maxSys - minSys)) * chartHeight;
        return `${i * stepX},${y}`;
      })
      .join(' ');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Top Bar with Add Button */}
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
            Bảng Theo Dõi Sinh Hiệu: {activeMember?.name || user?.name}
          </h2>
          <p style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
            Theo dõi xu hướng huyết áp, đường huyết, nhịp tim và đối chiếu theo ngưỡng chuẩn Tổ Chức Y Tế Thế Giới (WHO).
          </p>
        </div>

        <button
          onClick={() => setShowLogModal(true)}
          className="btn btn-primary"
          style={{ padding: '10px 18px' }}
        >
          <Plus size={16} />
          Nhập Chỉ Số Mới
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="stats-grid">
        {/* Blood Pressure Card */}
        <div className="glass-panel stat-card" style={{ borderColor: bpInfo.color }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Huyết Áp Tâm Thu / Trương</span>
            <Heart size={18} color="#fb7185" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {latest?.blood_pressure_systolic && latest?.blood_pressure_diastolic
              ? `${latest.blood_pressure_systolic}/${latest.blood_pressure_diastolic}`
              : '--/--'}
            <span style={{ fontSize: 13, color: '#94a3b8', marginLeft: 6 }}>mmHg</span>
          </div>
          <div
            style={{
              padding: '4px 10px',
              borderRadius: 6,
              background: bpInfo.bg,
              color: bpInfo.color,
              fontSize: 12,
              fontWeight: 700,
              width: 'fit-content',
            }}
          >
            {bpInfo.label}
          </div>
        </div>

        {/* Glucose */}
        <div className="glass-panel stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Đường Huyết (Glucose)</span>
            <Droplets size={18} color="#38bdf8" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {latest?.blood_sugar ? latest.blood_sugar : '--'}
            <span style={{ fontSize: 13, color: '#94a3b8', marginLeft: 6 }}>mg/dL</span>
          </div>
          <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 600 }}>
            {latest?.sugar_status === 'fasting'
              ? 'Lúc đói (Chuẩn: 70-99 mg/dL)'
              : 'Sau ăn 2h (Chuẩn: < 140 mg/dL)'}
          </div>
        </div>

        {/* Heart Rate & SpO2 */}
        <div className="glass-panel stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Nhịp Tim & Nồng Độ Oxy (SpO2)</span>
            <Activity size={18} color="#34d399" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {latest?.heart_rate ? `${latest.heart_rate} bpm` : '-- bpm'}
            {latest?.spo2 ? ` • ${latest.spo2}%` : ''}
          </div>
          <div style={{ fontSize: 12, color: '#34d399', fontWeight: 600 }}>
            Tần số mạch sinh lý bình thường
          </div>
        </div>

        {/* BMI & Weight */}
        <div className="glass-panel stat-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 600 }}>Thể Trạng & Thân Nhiệt</span>
            <Thermometer size={18} color="#fbbf24" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
            {latest?.weight ? `${latest.weight} kg` : '-- kg'}
            {latest?.temperature ? ` • ${latest.temperature}°C` : ''}
          </div>
          <div style={{ fontSize: 12, color: '#fbbf24', fontWeight: 600 }}>
            {latest?.bmi ? `Chỉ số BMI: ${latest.bmi}` : 'Thân nhiệt đo ổn định'}
          </div>
        </div>
      </div>

      {/* Visual Line Chart: Blood Pressure Trend */}
      <div className="glass-panel" style={{ padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={18} color="#10b981" />
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc' }}>
              Biểu Đồ Xu Hướng Huyết Áp Chuỗi Ngày
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#fb7185' }} />
              <span style={{ color: '#cbd5e1' }}>Tâm thu (Systolic)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#38bdf8' }} />
              <span style={{ color: '#cbd5e1' }}>Tâm trương (Diastolic)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 14, height: 2, background: 'rgba(52, 211, 153, 0.4)' }} />
              <span style={{ color: '#94a3b8' }}>Ngưỡng WHO (120/80)</span>
            </div>
          </div>
        </div>

        {reversedVitals.length < 2 ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748b', fontSize: 13 }}>
            Cần ít nhất 2 lần đo sinh hiệu để dựng đồ thị xu hướng.
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto', paddingBottom: 10 }}>
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight + 40}`}
              style={{ width: '100%', minWidth: 500, height: 200, overflow: 'visible' }}
            >
              {/* Grid Lines */}
              <line x1="0" y1="20" x2={chartWidth} y2="20" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <line x1="0" y1="80" x2={chartWidth} y2="80" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
              <line x1="0" y1="140" x2={chartWidth} y2="140" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />

              {/* Threshold 120/80 */}
              <line
                x1="0"
                y1={chartHeight - ((120 - minSys) / (maxSys - minSys)) * chartHeight}
                x2={chartWidth}
                y2={chartHeight - ((120 - minSys) / (maxSys - minSys)) * chartHeight}
                stroke="rgba(52, 211, 153, 0.3)"
                strokeWidth="1.5"
              />

              {/* Systolic Line */}
              <polyline
                fill="none"
                stroke="#fb7185"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={getPoints(true)}
              />

              {/* Diastolic Line */}
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={getPoints(false)}
              />

              {/* Data points */}
              {reversedVitals.map((v, i) => {
                const stepX = chartWidth / Math.max(reversedVitals.length - 1, 1);
                const x = i * stepX;
                const sysY = chartHeight - (((v.blood_pressure_systolic || 120) - minSys) / (maxSys - minSys)) * chartHeight;
                const diaY = chartHeight - (((v.blood_pressure_diastolic || 80) - minSys) / (maxSys - minSys)) * chartHeight;
                const dateLabel = new Date(v.recorded_at).toLocaleDateString('vi-VN', { month: 'numeric', day: 'numeric' });

                return (
                  <g key={v.id || i}>
                    <circle cx={x} cy={sysY} r="4" fill="#fb7185" />
                    <circle cx={x} cy={diaY} r="4" fill="#38bdf8" />
                    <text x={x} y={chartHeight + 25} fill="#94a3b8" fontSize="10" textAnchor="middle">
                      {dateLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* History Table */}
      <div className="glass-panel" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc', marginBottom: 16 }}>
          Nhật Ký Các Lần Đo Gần Nhất
        </h3>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-glass)', color: '#94a3b8' }}>
                <th style={{ padding: '10px 14px' }}>Thời gian</th>
                <th style={{ padding: '10px 14px' }}>Huyết áp</th>
                <th style={{ padding: '10px 14px' }}>Nhịp tim</th>
                <th style={{ padding: '10px 14px' }}>Đường huyết</th>
                <th style={{ padding: '10px 14px' }}>SpO2</th>
                <th style={{ padding: '10px 14px' }}>Phân loại WHO</th>
                <th style={{ padding: '10px 14px' }}>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {vitals.map((item) => {
                const status = classifyBp(item.blood_pressure_systolic, item.blood_pressure_diastolic);
                return (
                  <tr key={item.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '12px 14px', color: '#cbd5e1' }}>
                      {new Date(item.recorded_at).toLocaleString('vi-VN')}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 700, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                      {item.blood_pressure_systolic && item.blood_pressure_diastolic
                        ? `${item.blood_pressure_systolic}/${item.blood_pressure_diastolic}`
                        : '--'}
                    </td>
                    <td style={{ padding: '12px 14px', color: '#34d399' }}>
                      {item.heart_rate ? `${item.heart_rate} bpm` : '--'}
                    </td>
                    <td style={{ padding: '12px 14px', color: '#38bdf8' }}>
                      {item.blood_sugar ? `${item.blood_sugar} mg/dL` : '--'}
                    </td>
                    <td style={{ padding: '12px 14px', color: '#cbd5e1' }}>
                      {item.spo2 ? `${item.spo2}%` : '--'}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 700,
                          background: status.bg,
                          color: status.color,
                        }}
                      >
                        {status.label}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', color: '#94a3b8', fontStyle: 'italic' }}>
                      {item.notes || '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Log Vital Sign */}
      {showLogModal && (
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
                Ghi Nhận Chỉ Số Sinh Hiệu Nhanh
              </h3>
              <button
                onClick={() => setShowLogModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 20, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleLogVital} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                    Huyết áp tâm thu (Sys)
                  </label>
                  <input
                    type="number"
                    placeholder="Ví dụ: 120"
                    value={systolic}
                    onChange={(e) => setSystolic(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                    Huyết áp tâm trương (Dia)
                  </label>
                  <input
                    type="number"
                    placeholder="Ví dụ: 80"
                    value={diastolic}
                    onChange={(e) => setDiastolic(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                    Nhịp tim (bpm)
                  </label>
                  <input
                    type="number"
                    placeholder="Ví dụ: 75"
                    value={heartRate}
                    onChange={(e) => setHeartRate(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                    Oxy máu SpO2 (%)
                  </label>
                  <input
                    type="number"
                    placeholder="Ví dụ: 98"
                    value={spo2}
                    onChange={(e) => setSpo2(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                    Đường huyết (mg/dL)
                  </label>
                  <input
                    type="number"
                    placeholder="Ví dụ: 95"
                    value={bloodSugar}
                    onChange={(e) => setBloodSugar(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                    Thời điểm đo đường huyết
                  </label>
                  <select
                    value={sugarStatus}
                    onChange={(e: any) => setSugarStatus(e.target.value)}
                    className="form-input"
                    style={{ background: 'rgba(15, 23, 42, 0.8)' }}
                  >
                    <option value="fasting">Lúc đói (buổi sáng)</option>
                    <option value="postprandial">Sau bữa ăn 2h</option>
                    <option value="random">Đo ngẫu nhiên</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>
                  Ghi chú tình trạng khi đo
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Nghỉ ngơi 15 phút trước khi đo, thấy người thoải mái"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="btn btn-secondary"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu Số Đo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
