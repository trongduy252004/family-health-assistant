/**
 * Danh sách các bệnh viện, cơ sở y tế lớn ở Việt Nam để gợi ý nhanh khi nhập tên nơi khám.
 * Danh sách cố định trong mã nguồn, không lưu trong cơ sở dữ liệu.
 */
export interface FacilitySuggestion {
  name: string;
  city: string;
  /** Từ khoá phụ để tìm nhanh (tên viết tắt, tên thường gọi) */
  aliases?: string[];
}

export const VIETNAM_HOSPITALS: FacilitySuggestion[] = [
  // Hà Nội
  { name: 'Bệnh viện Bạch Mai', city: 'Hà Nội' },
  { name: 'Bệnh viện Hữu nghị Việt Đức', city: 'Hà Nội', aliases: ['viet duc'] },
  { name: 'Bệnh viện Trung ương Quân đội 108', city: 'Hà Nội', aliases: ['108'] },
  { name: 'Bệnh viện Quân y 103', city: 'Hà Nội', aliases: ['103'] },
  { name: 'Bệnh viện K', city: 'Hà Nội', aliases: ['ung buou', 'k tan trieu'] },
  { name: 'Bệnh viện Nhi Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Phụ sản Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Phụ sản Hà Nội', city: 'Hà Nội' },
  { name: 'Bệnh viện E', city: 'Hà Nội' },
  { name: 'Bệnh viện Hữu Nghị', city: 'Hà Nội' },
  { name: 'Bệnh viện Đại học Y Hà Nội', city: 'Hà Nội' },
  { name: 'Bệnh viện Thanh Nhàn', city: 'Hà Nội' },
  { name: 'Bệnh viện Xanh Pôn', city: 'Hà Nội', aliases: ['saint paul'] },
  { name: 'Bệnh viện Bệnh Nhiệt đới Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Mắt Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Tai Mũi Họng Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Da liễu Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Nội tiết Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Tim Hà Nội', city: 'Hà Nội' },
  { name: 'Bệnh viện Đa khoa Quốc tế Vinmec Times City', city: 'Hà Nội', aliases: ['vinmec'] },
  { name: 'Bệnh viện Đa khoa Hồng Ngọc', city: 'Hà Nội' },
  { name: 'Bệnh viện Đa khoa Tâm Anh Hà Nội', city: 'Hà Nội', aliases: ['tam anh'] },
  { name: 'Bệnh viện Đa khoa Medlatec', city: 'Hà Nội' },
  { name: 'Bệnh viện Đa khoa Quốc tế Thu Cúc', city: 'Hà Nội' },
  // TP. Hồ Chí Minh
  { name: 'Bệnh viện Chợ Rẫy', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Đại học Y Dược TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh', aliases: ['dai hoc y duoc', 'umc'] },
  { name: 'Bệnh viện Nhân dân 115', city: 'TP. Hồ Chí Minh', aliases: ['115'] },
  { name: 'Bệnh viện Nhân dân Gia Định', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Thống Nhất', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Nhi Đồng 1', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Nhi Đồng 2', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Nhi đồng Thành phố', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Từ Dũ', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Hùng Vương', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Ung Bướu TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Bệnh Nhiệt đới TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Mắt TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Tai Mũi Họng TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Da liễu TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Tim Tâm Đức', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Trưng Vương', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Nguyễn Tri Phương', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Quân y 175', city: 'TP. Hồ Chí Minh', aliases: ['175'] },
  { name: 'Bệnh viện FV', city: 'TP. Hồ Chí Minh', aliases: ['phap viet'] },
  { name: 'Bệnh viện Đa khoa Tâm Anh TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh', aliases: ['tam anh'] },
  { name: 'Bệnh viện Đa khoa Quốc tế Vinmec Central Park', city: 'TP. Hồ Chí Minh', aliases: ['vinmec'] },
  { name: 'Bệnh viện Hoàn Mỹ Sài Gòn', city: 'TP. Hồ Chí Minh' },
  { name: 'Phòng khám Đa khoa Medic Hòa Hảo', city: 'TP. Hồ Chí Minh', aliases: ['medic', 'hoa hao'] },
  // Các tỉnh, thành khác
  { name: 'Bệnh viện Trung ương Huế', city: 'Huế' },
  { name: 'Bệnh viện Đà Nẵng', city: 'Đà Nẵng' },
  { name: 'Bệnh viện C Đà Nẵng', city: 'Đà Nẵng' },
  { name: 'Bệnh viện Đa khoa Trung ương Cần Thơ', city: 'Cần Thơ' },
  { name: 'Bệnh viện Hữu nghị Việt Tiệp', city: 'Hải Phòng' },
  { name: 'Bệnh viện Đa khoa Trung ương Thái Nguyên', city: 'Thái Nguyên' },
  { name: 'Bệnh viện Hữu nghị Đa khoa Nghệ An', city: 'Nghệ An' },
  { name: 'Bệnh viện Đa khoa Trung ương Quảng Nam', city: 'Quảng Nam' },
  { name: 'Bệnh viện Đa khoa tỉnh Khánh Hòa', city: 'Khánh Hòa' },
  { name: 'Bệnh viện Đa khoa Thống Nhất Đồng Nai', city: 'Đồng Nai' },
];

export const VIETNAM_VACCINE_CENTERS: FacilitySuggestion[] = [
  { name: 'Trung tâm tiêm chủng VNVC', city: 'Toàn quốc', aliases: ['vnvc'] },
  { name: 'Trung tâm tiêm chủng Long Châu', city: 'Toàn quốc', aliases: ['long chau'] },
  { name: 'Viện Vệ sinh Dịch tễ Trung ương', city: 'Hà Nội' },
  { name: 'Viện Pasteur TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh', aliases: ['pasteur'] },
  { name: 'Trung tâm Kiểm soát Bệnh tật Hà Nội', city: 'Hà Nội', aliases: ['cdc'] },
  { name: 'Trung tâm Kiểm soát Bệnh tật TP. Hồ Chí Minh', city: 'TP. Hồ Chí Minh', aliases: ['cdc', 'hcdc'] },
  { name: 'Bệnh viện Nhi Trung ương', city: 'Hà Nội' },
  { name: 'Bệnh viện Nhi Đồng 1', city: 'TP. Hồ Chí Minh' },
  { name: 'Bệnh viện Nhi Đồng 2', city: 'TP. Hồ Chí Minh' },
  { name: 'Trạm Y tế phường', city: 'Địa phương', aliases: ['tram y te'] },
];

/** Bỏ dấu tiếng Việt và viết thường để so khớp không phân biệt dấu */
export const normalizeVi = (s: string) =>
  (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

/** Tìm gợi ý theo từ khoá: khớp đầu tên được ưu tiên trước, rồi tới khớp bất kỳ vị trí nào */
export const searchFacilities = (query: string, list: FacilitySuggestion[], limit = 6): FacilitySuggestion[] => {
  const q = normalizeVi(query);
  if (!q) return list.slice(0, limit);
  const words = q.split(/\s+/).filter(Boolean);
  const scored = list
    .map((f) => {
      const name = normalizeVi(f.name);
      const hay = [name, normalizeVi(f.city), ...(f.aliases || []).map(normalizeVi)].join(' | ');
      if (!words.every((w) => hay.includes(w))) return null;
      const shortName = name.replace(/^(benh vien|phong kham|trung tam)\s+/, '');
      const score = name.startsWith(q) || shortName.startsWith(q) ? 0 : name.includes(q) ? 1 : 2;
      return { f, score };
    })
    .filter((x): x is { f: FacilitySuggestion; score: number } => x !== null)
    .sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map((x) => x.f);
};
