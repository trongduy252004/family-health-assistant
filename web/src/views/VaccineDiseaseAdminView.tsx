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

interface CatalogTemplate {
  id: string;
  plan_key: string;
  disease_name: string;
  disease_keys: string[];
  vaccine_label: string;
  dose_order: number;
  dose_count: number;
  dose_name: string;
  target_age_months: number;
  target_age_days: number;
  target_age_group: string;
  route: 'injection' | 'oral' | 'nasal' | 'other';
  advance_alert_days: number;
  recurrence_months: number | null;
  is_active: boolean;
  disease_info: Array<{ disease_key: string; summary: string; causative_agent: string }>;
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
  const [catalog, setCatalog] = useState<CatalogTemplate[]>([]);
  const [catalogFilter, setCatalogFilter] = useState('');
  const [savingTemplate, setSavingTemplate] = useState<string | null>(null);
  const [newTemplate, setNewTemplate] = useState({ diseaseKey: '', diseaseName: '', planKey: '', doseOrder: 1, doseCount: 1, doseName: 'Mũi 1', targetAgeMonths: 0, targetAgeDays: 0, targetAgeGroup: 'Sơ sinh', route: 'injection', advanceAlertDays: 1, recurrenceMonths: '', isActive: true });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [response, catalogResponse] = await Promise.all([
        apiClient.get<{ diseases: DiseaseInfo[] }>('/vaccine/diseases'),
        apiClient.get<{ templates: CatalogTemplate[] }>('/vaccine/catalog'),
      ]);
      setItems(response.data.diseases || []);
      setCatalog(catalogResponse.data.templates || []);
      setError('');
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không thể tải danh mục bệnh.');
    } finally {
      setLoading(false);
    }
  }, []);

  const updateTemplateField = (id: string, field: keyof CatalogTemplate, value: any) => {
    setCatalog((previous) => previous.map((row) => row.id === id ? { ...row, [field]: value } : row));
  };

  const saveTemplate = async (row: CatalogTemplate) => {
    setSavingTemplate(row.id);
    setError('');
    setMessage('');
    try {
      const response = await apiClient.put<{ template: CatalogTemplate }>(`/vaccine/catalog/${row.id}`, {
        doseCount: row.dose_count, doseName: row.dose_name, targetAgeMonths: row.target_age_months,
        targetAgeDays: row.target_age_days, targetAgeGroup: row.target_age_group, route: row.route,
        advanceAlertDays: row.advance_alert_days, recurrenceMonths: row.recurrence_months, isActive: row.is_active,
      });
      setCatalog((previous) => previous.map((item) => item.plan_key === row.plan_key
        ? { ...item, dose_count: response.data.template.dose_count }
        : item.id === row.id ? response.data.template : item));
      setMessage(`Đã lưu mốc ${row.disease_name} — mũi ${row.dose_order}.`);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không thể lưu mốc lịch chuẩn.');
    } finally {
      setSavingTemplate(null);
    }
  };

  const addTemplate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingTemplate('new');
    setError('');
    setMessage('');
    try {
      await apiClient.post('/vaccine/catalog', {
        diseaseName: newTemplate.diseaseName,
        diseaseKeys: [newTemplate.diseaseKey],
        planKey: newTemplate.planKey,
        doseOrder: Number(newTemplate.doseOrder),
        doseCount: Number(newTemplate.doseCount),
        doseName: newTemplate.doseName,
        targetAgeMonths: Number(newTemplate.targetAgeMonths),
        targetAgeDays: Number(newTemplate.targetAgeDays),
        targetAgeGroup: newTemplate.targetAgeGroup,
        route: newTemplate.route,
        advanceAlertDays: Number(newTemplate.advanceAlertDays),
        recurrenceMonths: newTemplate.recurrenceMonths ? Number(newTemplate.recurrenceMonths) : null,
        isActive: newTemplate.isActive,
      });
      setMessage('Đã thêm mốc lịch chuẩn.');
      await load();
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không thể thêm mốc lịch chuẩn.');
    } finally {
      setSavingTemplate(null);
    }
  };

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
        Danh mục lịch chuẩn được lưu riêng trong database và dùng khi tạo lịch cho trẻ. Trạng thái đã tiêm, ngày thực tế và ghi chú vẫn thuộc hồ sơ riêng của từng trẻ.
      </div>
      <div style={{ display: 'grid', gap: 14, padding: 20, background: 'rgba(15, 23, 42, .75)', border: '1px solid #334155', borderRadius: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Danh mục mốc lịch chuẩn ({catalog.length})</h2>
          <input value={catalogFilter} onChange={(e) => setCatalogFilter(e.target.value)} placeholder="Lọc theo bệnh hoặc mốc tuổi" style={{ minWidth: 230, padding: 10, color: '#f8fafc', background: '#0f172a', border: '1px solid #334155', borderRadius: 9, font: 'inherit' }} />
        </div>
        <form onSubmit={addTemplate} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, padding: 14, border: '1px dashed #475569', borderRadius: 12 }}>
          <strong style={{ gridColumn: '1 / -1', color: '#cbd5e1' }}>Thêm mốc lịch cho bệnh đã có trong danh mục</strong>
          <label>Bệnh<select required value={newTemplate.diseaseKey} onChange={(e) => { const key = e.target.value; setNewTemplate({ ...newTemplate, diseaseKey: key, diseaseName: key }); }} style={catalogInputStyle}><option value="">Chọn bệnh</option>{items.map((item) => <option key={item.disease_key} value={item.disease_key}>{item.disease_key}</option>)}</select></label>
          <label>Tên hiển thị<input required value={newTemplate.diseaseName} onChange={(e) => setNewTemplate({ ...newTemplate, diseaseName: e.target.value })} style={catalogInputStyle} /></label>
          <label>Mã phác đồ<input required placeholder="VD: lao::chuẩn" value={newTemplate.planKey} onChange={(e) => setNewTemplate({ ...newTemplate, planKey: e.target.value })} style={catalogInputStyle} /></label>
          <label>Mũi thứ<input required type="number" min={1} value={newTemplate.doseOrder} onChange={(e) => setNewTemplate({ ...newTemplate, doseOrder: Number(e.target.value) })} style={catalogInputStyle} /></label>
          <label>Tổng mũi<input required type="number" min={1} value={newTemplate.doseCount} onChange={(e) => setNewTemplate({ ...newTemplate, doseCount: Number(e.target.value) })} style={catalogInputStyle} /></label>
          <label>Tên mốc<input required value={newTemplate.doseName} onChange={(e) => setNewTemplate({ ...newTemplate, doseName: e.target.value })} style={catalogInputStyle} /></label>
          <label>Tuổi (tháng)<input required type="number" min={0} value={newTemplate.targetAgeMonths} onChange={(e) => setNewTemplate({ ...newTemplate, targetAgeMonths: Number(e.target.value) })} style={catalogInputStyle} /></label>
          <label>Cộng thêm (ngày)<input type="number" min={0} value={newTemplate.targetAgeDays} onChange={(e) => setNewTemplate({ ...newTemplate, targetAgeDays: Number(e.target.value) })} style={catalogInputStyle} /></label>
          <label>Nhãn tuổi<input required value={newTemplate.targetAgeGroup} onChange={(e) => setNewTemplate({ ...newTemplate, targetAgeGroup: e.target.value })} style={catalogInputStyle} /></label>
          <label>Đường dùng<select value={newTemplate.route} onChange={(e) => setNewTemplate({ ...newTemplate, route: e.target.value })} style={catalogInputStyle}><option value="injection">Tiêm</option><option value="oral">Uống</option><option value="nasal">Xịt mũi</option><option value="other">Khác</option></select></label>
          <label>Nhắc định kỳ (tháng)<input type="number" min={0} value={newTemplate.recurrenceMonths} onChange={(e) => setNewTemplate({ ...newTemplate, recurrenceMonths: e.target.value })} style={catalogInputStyle} /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={newTemplate.isActive} onChange={(e) => setNewTemplate({ ...newTemplate, isActive: e.target.checked })} />Tự tạo lịch</label>
          <button type="submit" disabled={savingTemplate === 'new'} style={{ padding: '9px 12px', border: 0, borderRadius: 8, background: '#059669', color: 'white', fontWeight: 700, cursor: 'pointer' }}>{savingTemplate === 'new' ? 'Đang thêm…' : 'Thêm mốc'}</button>
        </form>
        {catalog.filter((row) => `${row.disease_name} ${row.dose_name} ${row.target_age_group}`.toLocaleLowerCase('vi').includes(catalogFilter.toLocaleLowerCase('vi'))).map((row) => (
          <article key={row.id} style={{ display: 'grid', gap: 10, padding: 14, border: '1px solid #334155', borderRadius: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong style={{ color: '#6ee7b7' }}>{row.disease_name} · mũi {row.dose_order}/{row.dose_count}</strong>
              <button type="button" onClick={() => saveTemplate(row)} disabled={savingTemplate === row.id} style={{ padding: '8px 12px', border: 0, borderRadius: 8, background: '#059669', color: 'white', fontWeight: 700, cursor: 'pointer' }}>{savingTemplate === row.id ? 'Đang lưu…' : 'Lưu mốc lịch'}</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
              <label>Tổng số mũi<input type="number" min={1} value={row.dose_count} onChange={(e) => updateTemplateField(row.id, 'dose_count', Number(e.target.value))} style={catalogInputStyle} /></label>
              <label>Tên mốc<input value={row.dose_name} onChange={(e) => updateTemplateField(row.id, 'dose_name', e.target.value)} style={catalogInputStyle} /></label>
              <label>Tuổi (tháng)<input type="number" min={0} value={row.target_age_months} onChange={(e) => updateTemplateField(row.id, 'target_age_months', Number(e.target.value))} style={catalogInputStyle} /></label>
              <label>Cộng thêm (ngày)<input type="number" min={0} value={row.target_age_days} onChange={(e) => updateTemplateField(row.id, 'target_age_days', Number(e.target.value))} style={catalogInputStyle} /></label>
              <label>Nhãn độ tuổi<input value={row.target_age_group} onChange={(e) => updateTemplateField(row.id, 'target_age_group', e.target.value)} style={catalogInputStyle} /></label>
              <label>Đường dùng<select value={row.route} onChange={(e) => updateTemplateField(row.id, 'route', e.target.value)} style={catalogInputStyle}><option value="injection">Tiêm</option><option value="oral">Uống</option><option value="nasal">Xịt mũi</option><option value="other">Khác</option></select></label>
              <label>Nhắc định kỳ (tháng)<input type="number" min={0} value={row.recurrence_months || ''} onChange={(e) => updateTemplateField(row.id, 'recurrence_months', e.target.value ? Number(e.target.value) : null)} style={catalogInputStyle} /></label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={row.is_active} onChange={(e) => updateTemplateField(row.id, 'is_active', e.target.checked)} />Đưa vào lịch tự tạo</label>
            </div>
            {row.disease_info?.length > 0 && <small style={{ color: '#94a3b8' }}>Thông tin bệnh map: {row.disease_info.map((info) => `${info.disease_key} — ${info.causative_agent || 'chưa có tác nhân'}`).join(' · ')}</small>}
          </article>
        ))}
      </div>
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

const catalogInputStyle: React.CSSProperties = { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, padding: 9, color: '#f8fafc', background: '#0f172a', border: '1px solid #334155', borderRadius: 8, font: 'inherit' };
