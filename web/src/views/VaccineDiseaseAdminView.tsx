import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { Plus, Save, X, Trash2, RefreshCw } from 'lucide-react';

interface DiseaseInfo {
  disease_key: string;
  summary: string;
  transmission: string;
  concern: string;
  causative_agent: string;
  recommended_age: string;
  vaccine_schedule_detail: string;
  source_url: string;
  strain_details: string;
}

const blank: DiseaseInfo = { disease_key: '', summary: '', transmission: '', concern: '', causative_agent: '', recommended_age: '', vaccine_schedule_detail: '', source_url: '', strain_details: '' };

export const VaccineDiseaseAdminView: React.FC = () => {
  const [items, setItems] = useState<DiseaseInfo[]>([]);
  const [form, setForm] = useState<DiseaseInfo>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiClient.get<{ diseases: DiseaseInfo[] }>('/vaccine/diseases');
      setItems(response.data.diseases || []);
      setError('');
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không thể tải danh mục bệnh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      if (editing) {
        await apiClient.put(`/vaccine/diseases/${encodeURIComponent(editing)}`, {
          summary: form.summary, transmission: form.transmission, concern: form.concern,
          causativeAgent: form.causative_agent, recommendedAge: form.recommended_age,
          vaccineScheduleDetail: form.vaccine_schedule_detail, sourceUrl: form.source_url,
          strainDetails: form.strain_details,
        });
        setMessage('Đã cập nhật thông tin bệnh.');
      } else {
        await apiClient.post('/vaccine/diseases', {
          diseaseKey: form.disease_key,
          summary: form.summary,
          transmission: form.transmission,
          concern: form.concern,
          causativeAgent: form.causative_agent,
          recommendedAge: form.recommended_age,
          vaccineScheduleDetail: form.vaccine_schedule_detail,
          sourceUrl: form.source_url,
          strainDetails: form.strain_details,
        });
        setMessage('Đã thêm bệnh vào danh mục.');
      }
      setForm(blank);
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không thể lưu thông tin bệnh.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: DiseaseInfo) => {
    setEditing(item.disease_key);
    setForm({ ...item });
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (item: DiseaseInfo) => {
    if (!window.confirm(`Xóa thông tin bệnh “${item.disease_key}”?`)) return;
    try {
      await apiClient.delete(`/vaccine/diseases/${encodeURIComponent(item.disease_key)}`);
      setItems((previous) => previous.filter((row) => row.disease_key !== item.disease_key));
      if (editing === item.disease_key) { setEditing(null); setForm(blank); }
      setMessage('Đã xóa thông tin bệnh.');
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không thể xóa thông tin bệnh.');
    }
  };

  const field = (label: string, key: 'summary' | 'transmission' | 'concern' | 'causative_agent' | 'recommended_age' | 'vaccine_schedule_detail' | 'source_url' | 'strain_details') => (
    <label style={{ display: 'grid', gap: 7, color: '#cbd5e1', fontSize: 13, fontWeight: 600 }}>
      {label}
      {key === 'source_url' ? <input type="url" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} placeholder="https://..." style={{ padding: 12, color: '#f8fafc', background: '#0f172a', border: '1px solid #334155', borderRadius: 10, font: 'inherit', fontWeight: 400 }} /> : <textarea required={key !== 'strain_details'} rows={3} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical', padding: 12, color: '#f8fafc', background: '#0f172a', border: '1px solid #334155', borderRadius: 10, font: 'inherit', fontWeight: 400 }} />
      }
    </label>
  );

  return (
    <section style={{ display: 'grid', gap: 20, color: '#e2e8f0' }}>
      <div style={{ color: '#94a3b8', lineHeight: 1.6 }}>
        Quản lý mô tả bệnh hiển thị trong chi tiết lịch tiêm. Thay đổi được lưu trong cơ sở dữ liệu và dùng chung cho mọi hồ sơ.
      </div>
      <form onSubmit={submit} style={{ display: 'grid', gap: 16, padding: 20, background: 'rgba(15, 23, 42, .75)', border: '1px solid #334155', borderRadius: 16 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{editing ? `Sửa: ${editing}` : 'Thêm bệnh mới'}</h2>
        {!editing && <label style={{ display: 'grid', gap: 7, color: '#cbd5e1', fontSize: 13, fontWeight: 600 }}>
          Mã bệnh (viết thường, phải trùng tên bệnh trong lịch tiêm)
          <input required value={form.disease_key} onChange={(e) => setForm({ ...form, disease_key: e.target.value.toLocaleLowerCase('vi').trim() })} placeholder="Ví dụ: bệnh lao" style={{ padding: 12, color: '#f8fafc', background: '#0f172a', border: '1px solid #334155', borderRadius: 10, font: 'inherit' }} />
        </label>}
        {field('Thông tin cơ bản', 'summary')}
        {field('Tác nhân gây bệnh (vi rút, vi khuẩn...)', 'causative_agent')}
        {field('Chủng/nhóm tác nhân (nếu có)', 'strain_details')}
        {field('Độ tuổi khuyến nghị', 'recommended_age')}
        {field('Chi tiết phác đồ và lưu ý vắc-xin', 'vaccine_schedule_detail')}
        {field('Đường lây truyền', 'transmission')}
        {field('Vì sao cần phòng bệnh', 'concern')}
        {field('Nguồn tham khảo (URL)', 'source_url')}
        {error && <div style={{ color: '#fca5a5' }}>{error}</div>}
        {message && <div style={{ color: '#6ee7b7' }}>{message}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button disabled={saving} type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 16px', border: 0, borderRadius: 9, background: '#059669', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
            {editing ? <Save size={16} /> : <Plus size={16} />}{saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Thêm bệnh'}
          </button>
          {editing && <button type="button" onClick={() => { setEditing(null); setForm(blank); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 14px', border: '1px solid #475569', borderRadius: 9, background: 'transparent', color: '#cbd5e1', cursor: 'pointer' }}><X size={16} /> Hủy sửa</button>}
        </div>
      </form>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Danh mục hiện có ({items.length})</h2>
        <button onClick={load} style={{ display: 'inline-flex', gap: 7, alignItems: 'center', padding: 9, borderRadius: 8, border: '1px solid #334155', background: 'transparent', color: '#cbd5e1' }}><RefreshCw size={15} /> Tải lại</button>
      </div>
      {loading ? <div>Đang tải danh mục…</div> : items.map((item) => (
        <article key={item.disease_key} style={{ padding: 18, background: 'rgba(15, 23, 42, .65)', border: '1px solid #334155', borderRadius: 14 }}>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16, color: '#6ee7b7' }}>{item.disease_key}</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => startEdit(item)} style={{ padding: '7px 10px', border: '1px solid #475569', borderRadius: 8, color: '#e2e8f0', background: 'transparent', cursor: 'pointer' }}>Sửa</button>
              <button onClick={() => remove(item)} aria-label="Xóa" style={{ padding: 8, border: '1px solid #7f1d1d', borderRadius: 8, color: '#fca5a5', background: 'transparent', cursor: 'pointer' }}><Trash2 size={15} /></button>
            </div>
          </div>
          <p style={{ margin: '8px 0', lineHeight: 1.55 }}><b>Mô tả:</b> {item.summary}</p>
          <p style={{ margin: '8px 0', lineHeight: 1.55 }}><b>Tác nhân:</b> {item.causative_agent}</p>
          {item.strain_details && <p style={{ margin: '8px 0', lineHeight: 1.55 }}><b>Chủng/nhóm:</b> {item.strain_details}</p>}
          <p style={{ margin: '8px 0', lineHeight: 1.55 }}><b>Độ tuổi khuyến nghị:</b> {item.recommended_age}</p>
          <p style={{ margin: '8px 0', lineHeight: 1.55 }}><b>Chi tiết phác đồ:</b> {item.vaccine_schedule_detail}</p>
          <p style={{ margin: '8px 0', lineHeight: 1.55 }}><b>Lây truyền:</b> {item.transmission}</p>
          <p style={{ margin: '8px 0 0', lineHeight: 1.55 }}><b>Phòng bệnh:</b> {item.concern}</p>
          {item.source_url && <p style={{ margin: '8px 0 0', lineHeight: 1.55 }}><b>Nguồn:</b> <a href={item.source_url} target="_blank" rel="noreferrer" style={{ color: '#7dd3fc' }}>{item.source_url}</a></p>}
        </article>
      ))}
    </section>
  );
};
