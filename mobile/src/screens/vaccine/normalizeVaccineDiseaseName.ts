export const normalizeVaccineDiseaseName = (value: string): string => {
  let name = value.toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
  if (name.startsWith('bệnh ') && !name.startsWith('bệnh do ') && name !== 'bệnh nền') {
    name = name.slice('bệnh '.length);
  }
  if (/trái rạ|thủy đậu/.test(name)) return 'thủy đậu';
  if (/giời leo|zona|đau dây thần kinh hậu zona/.test(name)) return 'giời leo / đau dây thần kinh hậu zona';
  return name;
};
