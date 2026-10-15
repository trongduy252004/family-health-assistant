import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import type { MedicalRecord, PrescriptionItem } from '../types';
import {
  FileText,
  Plus,
  Search,
  Filter,
  Calendar,
  Building2,
  UserCheck,
  Pill,
  Image as ImageIcon,
  CheckCircle,
  ExternalLink,
} from 'lucide-react';

export const MedicalRecordsView: React.FC = () => {
  const { activeMember, user } = useAuth();
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<MedicalRecord | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // New Record Form
  const [title, setTitle] = useState('');
  const [recordType, setRecordType] = useState<'KhamBenh' | 'XetNghiem' | 'DonThuoc' | 'TiemChung' | 'ChuanDoanHinhAnh' | 'Khac'>('KhamBenh');
  const [hospitalName, setHospitalName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [notes, setNotes] = useState('');
  const [examDate, setExamDate] = useState(new Date().toISOString().split('T')[0]);
  const [prescriptionText, setPrescriptionText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetUserId = activeMember?.id || user?.id;

  const fetchRecords = async () => {
    if (!targetUserId) return;
    setLoading(true);
    try {
      const res = await apiClient.get(`/medical-records/member/${targetUserId}`);
      const rawRecords = res.data?.medicalRecords || res.data?.records || [];
      const normalized = rawRecords.map((r: any) => ({
        id: r.id,
        user_id: r.family_member_id || r.user_id,
        title: r.title,
        record_type: r.record_type || 'KhamBenh',
        hospital_name: r.hospital_name,
        doctor_name: r.doctor_name,
        diagnosis: r.diagnosis,
        symptoms: r.symptoms,
        prescription_details: r.prescriptions?.[0]?.medications || r.prescription_details,
        notes: r.notes,
        file_urls: r.file_urls,
        exam_date: r.exam_date,
        created_at: r.created_at,
      }));
      setRecords(normalized);
    } catch (err) {
      console.error('Error fetching records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [targetUserId]);

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId) return;
    setSubmitting(true);
    try {
      await apiClient.post('/medical-records', {
        familyMemberId: targetUserId,
        title,
        recordType,
        hospitalName,
        doctorName,
        diagnosis,
        symptoms,
        notes,
        examDate,
        prescription: prescriptionText
          ? {
              prescriptionName: 'Đơn thuốc điều trị',
              medications: [
                {
                  name: prescriptionText,
                  dosage: '1 viên',
                  frequency: '2 lần/ngày',
                  timing: 'Sáng, Tối sau ăn',
                },
              ],
            }
          : undefined,
      });
      await fetchRecords();
      setShowAddModal(false);
      setTitle('');
      setDiagnosis('');
      setPrescriptionText('');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể tạo hồ sơ y tế.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRecords = records.filter((r) => {
    const matchesFilter = filterType === 'ALL' || r.record_type === filterType;
    const matchesSearch =
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.hospital_name && r.hospital_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (r.diagnosis && r.diagnosis.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header Controls */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 260 }}>
          <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: 12, top: 14 }} />
            <input
              type="text"
              placeholder="Tìm bệnh án, bệnh viện, chẩn đoán..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: 38 }}
            />
          </div>

          {/* Type Filter Buttons */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['ALL', 'KhamBenh', 'XetNghiem', 'DonThuoc', 'ChuanDoanHinhAnh'].map((type) => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={`btn ${filterType === type ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '8px 12px', fontSize: 12 }}
              >
                {type === 'ALL'
                  ? 'Tất cả'
                  : type === 'KhamBenh'
                  ? 'Khám bệnh'
                  : type === 'XetNghiem'
                  ? 'Xét nghiệm'
                  : type === 'DonThuoc'
                  ? 'Đơn thuốc'
                  : 'CĐ Hình ảnh'}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="btn btn-primary"
          style={{ padding: '10px 18px' }}
        >
          <Plus size={16} />
          Thêm Hồ Sơ Khám Mới
        </button>
      </div>

      {/* Medical Records List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
          Đang tải dữ liệu hồ sơ khám chữa bệnh...
        </div>
      ) : filteredRecords.length === 0 ? (
        <div
          className="glass-panel"
          style={{ textAlign: 'center', padding: '56px 20px', color: '#64748b' }}
        >
          <FileText size={48} color="#475569" style={{ margin: '0 auto 16px' }} />
          <h4 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc', marginBottom: 6 }}>
            Không tìm thấy hồ sơ nào
          </h4>
          <p style={{ fontSize: 13, maxWidth: 400, margin: '0 auto' }}>
            Hồ sơ khám chữa bệnh, toa thuốc hoặc xét nghiệm của thành viên này sẽ được lưu trữ an toàn tại đây.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 20 }}>
          {filteredRecords.map((record) => {
            const hasPrescription =
              record.prescription_details &&
              (Array.isArray(record.prescription_details) ? record.prescription_details.length > 0 : true);

            return (
              <div
                key={record.id}
                className="glass-panel"
                style={{
                  padding: 22,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  cursor: 'pointer',
                }}
                onClick={() => setSelectedRecord(record)}
              >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span
                      style={{
                        fontSize: 10,
                        textTransform: 'uppercase',
                        fontWeight: 700,
                        letterSpacing: '0.5px',
                        color:
                          record.record_type === 'DonThuoc'
                            ? '#fbbf24'
                            : record.record_type === 'XetNghiem'
                            ? '#38bdf8'
                            : '#34d399',
                      }}
                    >
                      {record.record_type === 'KhamBenh'
                        ? 'Khám bệnh'
                        : record.record_type === 'XetNghiem'
                        ? 'Xét nghiệm cận lâm sàng'
                        : record.record_type === 'DonThuoc'
                        ? 'Đơn thuốc'
                        : 'Chuẩn đoán hình ảnh'}
                    </span>
                    <h4 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc', marginTop: 2 }}>
                      {record.title}
                    </h4>
                  </div>

                  <span style={{ fontSize: 11, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={13} />
                    {record.exam_date ? new Date(record.exam_date).toLocaleDateString('vi-VN') : ''}
                  </span>
                </div>

                {/* Hospital & Doctor info */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#94a3b8' }}>
                  {record.hospital_name && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Building2 size={14} color="#38bdf8" />
                      <span style={{ color: '#cbd5e1' }}>{record.hospital_name}</span>
                    </div>
                  )}
                  {record.doctor_name && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <UserCheck size={14} color="#10b981" />
                      <span>Bác sĩ: {record.doctor_name}</span>
                    </div>
                  )}
                </div>

                {/* Diagnosis Box */}
                {record.diagnosis && (
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: 'rgba(15, 23, 42, 0.7)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: '#64748b', display: 'block', marginBottom: 2 }}>Chẩn đoán y khoa:</span>
                    <strong style={{ color: '#f1f5f9' }}>{record.diagnosis}</strong>
                  </div>
                )}

                {/* Bottom Badges */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 'auto',
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-glass)',
                  }}
                >
                  <div style={{ display: 'flex', gap: 8 }}>
                    {hasPrescription && (
                      <span className="badge badge-owner" style={{ fontSize: 10 }}>
                        <Pill size={11} /> Toa thuốc
                      </span>
                    )}
                    {record.file_urls && record.file_urls.length > 0 && (
                      <span className="badge badge-caregiver" style={{ fontSize: 10 }}>
                        <ImageIcon size={11} /> {record.file_urls.length} tệp đính kèm
                      </span>
                    )}
                  </div>

                  <span style={{ fontSize: 12, color: '#38bdf8', fontWeight: 600 }}>Xem chi tiết ➔</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal View Detail */}
      {selectedRecord && (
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
              maxWidth: 640,
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: 32,
              background: '#0f172a',
              borderRadius: 20,
              border: '1px solid rgba(255, 255, 255, 0.15)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
              <div>
                <span className="badge badge-success" style={{ marginBottom: 6 }}>
                  {selectedRecord.record_type}
                </span>
                <h3 style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc' }}>
                  {selectedRecord.title}
                </h3>
                <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
                  Ngày khám: {new Date(selectedRecord.exam_date).toLocaleDateString('vi-VN')}
                  {selectedRecord.hospital_name ? ` • Tại: ${selectedRecord.hospital_name}` : ''}
                </div>
              </div>

              <button
                onClick={() => setSelectedRecord(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 22, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {selectedRecord.diagnosis && (
                <div style={{ background: 'rgba(15, 23, 42, 0.6)', padding: 16, borderRadius: 12 }}>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>Chẩn đoán xác định</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#f8fafc' }}>{selectedRecord.diagnosis}</div>
                </div>
              )}

              {selectedRecord.symptoms && (
                <div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>Triệu chứng lâm sàng</div>
                  <div style={{ fontSize: 13, color: '#cbd5e1' }}>{selectedRecord.symptoms}</div>
                </div>
              )}

              {/* Prescription Items */}
              {selectedRecord.prescription_details && (
                <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: 16 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Pill size={16} color="#fbbf24" />
                    Chi tiết đơn thuốc được chỉ định
                  </div>

                  {Array.isArray(selectedRecord.prescription_details) ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {selectedRecord.prescription_details.map((item: PrescriptionItem, idx: number) => (
                        <div
                          key={idx}
                          style={{
                            padding: '12px 14px',
                            borderRadius: 10,
                            background: 'rgba(30, 41, 59, 0.6)',
                            border: '1px solid rgba(255, 255, 255, 0.06)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <strong style={{ color: '#f8fafc', fontSize: 13 }}>{item.name}</strong>
                            <div style={{ fontSize: 12, color: '#94a3b8' }}>
                              Liều: {item.dosage} {item.timing ? `• ${item.timing}` : ''}
                            </div>
                          </div>
                          <span style={{ fontSize: 12, color: '#34d399', fontWeight: 600 }}>{item.frequency}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: '#cbd5e1' }}>
                      {JSON.stringify(selectedRecord.prescription_details)}
                    </div>
                  )}
                </div>
              )}

              {selectedRecord.notes && (
                <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: 16 }}>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>Lời dặn của bác sĩ</div>
                  <div style={{ fontSize: 13, color: '#cbd5e1', fontStyle: 'italic' }}>"{selectedRecord.notes}"</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Add Medical Record */}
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
              maxWidth: 580,
              padding: 32,
              background: '#0f172a',
              borderRadius: 20,
              border: '1px solid rgba(255, 255, 255, 0.15)',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc' }}>
                Thêm Hồ Sơ Khám Y Tế & Đơn Thuốc Mới
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 20, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRecord} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Tiêu đề hồ sơ</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Khám định kỳ tim mạch & huyết áp"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Phân loại hồ sơ</label>
                  <select
                    value={recordType}
                    onChange={(e: any) => setRecordType(e.target.value)}
                    className="form-input"
                    style={{ background: 'rgba(15, 23, 42, 0.8)' }}
                  >
                    <option value="KhamBenh">Khám bệnh</option>
                    <option value="XetNghiem">Xét nghiệm</option>
                    <option value="DonThuoc">Đơn thuốc</option>
                    <option value="ChuanDoanHinhAnh">Chuẩn đoán hình ảnh</option>
                    <option value="TiemChung">Tiêm chủng</option>
                    <option value="Khac">Khác</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ngày khám</label>
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    required
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Cơ sở y tế / Bệnh viện</label>
                  <input
                    type="text"
                    placeholder="Bệnh viện Chợ Rẫy"
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Bác sĩ phụ trách</label>
                  <input
                    type="text"
                    placeholder="BS. Trần Minh Quân"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Chẩn đoán xác định</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Tăng huyết áp nguyên phát độ 1, rối loạn lipid máu"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Thuốc được kê đơn (tên thuốc & cách dùng)</label>
                <textarea
                  rows={2}
                  placeholder="Ví dụ: Amlodipine 5mg - Uống 1 viên vào buổi sáng"
                  value={prescriptionText}
                  onChange={(e) => setPrescriptionText(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 4 }}>Lời dặn bác sĩ</label>
                <input
                  type="text"
                  placeholder="Ăn nhạt, hạn chế muối và tái khám sau 30 ngày"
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
                  {submitting ? 'Đang lưu...' : 'Lưu Hồ Sơ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
