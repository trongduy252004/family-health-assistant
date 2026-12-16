export const normalizeVaccineDiseaseName = (value: string): string => {
  if (!value) return '';

  let name = value
    .toLocaleLowerCase('vi')
    .replace(/\s+/g, ' ')
    .replace(/\([^)]*\)/g, '')
    .replace(/[-–—]/g, ' ')
    .trim();

  name = name
    .replace(/^vắc\s*xin\s+/, '')
    .replace(/^vaccine\s+/, '')
    .replace(/^bệnh\s+/, '')
    .replace(/^bệnh\s+do\s+/, '')
    .replace(/^viêm\s+/, '')
    .replace(/\s+do\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (/trái rạ|thủy đậu/.test(name)) return 'thủy đậu';
  if (/rota/.test(name)) return 'tiêu chảy rotavirus';
  if (/giời leo|zona|đau dây thần kinh hậu zona/.test(name)) return 'giời leo / đau dây thần kinh hậu zona';
  return name;
};

/** Tách tên vắc-xin phối hợp thành danh sách bệnh riêng lẻ (dùng chung cho sổ tiêm và trang chi tiết). */
export function getSingleDiseaseNames(value: string): string[] {
  const normalized = value.replace(/\([^)]*\)/g, '').trim();
  if (/não mô cầu/i.test(normalized)) {
    if (/nhóm B\s+và\s+C/i.test(normalized)) return ['Bệnh do não mô cầu nhóm B và C'];
    if (/nhóm A,\s*C,\s*W,\s*Y/i.test(normalized)) return ['Bệnh do não mô cầu các nhóm A, C, W và Y'];
    return ['Bệnh do não mô cầu'];
  }

  if (/viêm gan A\s+và\s+B/i.test(normalized)) return ['Viêm gan siêu vi A', 'Viêm gan siêu vi B'];
  // Danh mục có 2 loại vắc xin Rota (2 liều và 3 liều) ghi tên bệnh khác nhau: gộp về một bệnh
  if (/rota/i.test(normalized)) return ['Tiêu chảy do Rotavirus'];
  const fullNames: Record<string, string> = {
    'lao': 'Bệnh lao',
    'viêm gan b': 'Viêm gan siêu vi B',
    'viêm gan a': 'Viêm gan siêu vi A',
    'hib': 'Bệnh do vi khuẩn Haemophilus influenzae type b (Hib)',
    'bệnh do hib': 'Bệnh do vi khuẩn Haemophilus influenzae type b (Hib)',
    'bệnh do phế cầu': 'Bệnh do vi khuẩn phế cầu',
    'bệnh do hpv': 'Nhiễm vi rút papilloma ở người (HPV)',
    'sởi': 'Bệnh sởi',
    'bại liệt': 'Bệnh bại liệt (Polio)',
    'bạch hầu': 'Bạch hầu - Ho gà - Uốn ván',
    'uốn ván': 'Bạch hầu - Ho gà - Uốn ván',
    'ho gà': 'Bạch hầu - Ho gà - Uốn ván',
    'cúm': 'Cúm mùa',
    'thủy đậu': 'Bệnh thủy đậu (Trái rạ)',
    'viêm não nhật bản': 'Viêm não Nhật Bản',
    'quai bị': 'Sởi - Quai bị - Rubella',
    'rubella': 'Sởi - Quai bị - Rubella',
    'zona': 'Bệnh zona thần kinh',
    'dại': 'Bệnh dại',
  };
  return [...new Set(normalized.split(/,|\s+và\s+/i).map((d) => {
    const name = d.trim();
    return fullNames[name.toLocaleLowerCase('vi')] || name;
  }).filter(Boolean))];
}

export const normalizeDiseaseKey = (value: string) => value.normalize('NFC').trim().toLowerCase();
