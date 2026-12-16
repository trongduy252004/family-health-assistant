/**
 * Nhãn hiển thị dưới tên thành viên: "Mối quan hệ (Chức vụ trong nhóm)".
 * - Không có mối quan hệ thì chỉ hiện chức vụ.
 * - Tài khoản đang đăng nhập (giống Zalo): dòng tên hiện "Bạn", dòng dưới chỉ hiện chức vụ.
 */
type MemberLike = {
  role?: string | null;
  relationship?: string | null;
  isDependent?: boolean | null;
  familyId?: string | null;
};

const ROLE_WORDS = ['trưởng nhóm', 'phó nhóm', 'thành viên', 'phụ thuộc', 'chủ tài khoản'];

export const memberRoleText = (m: MemberLike): string => {
  // Tài khoản mới chưa tạo hay tham gia nhóm gia đình nào: chưa có chức vụ trong nhóm
  if (m.familyId === null && !m.isDependent) return 'Cá nhân';
  if (m.role === 'owner') return 'Trưởng nhóm';
  if (m.role === 'deputy' || m.role === 'caregiver') return 'Phó nhóm';
  if (m.isDependent) return 'Phụ thuộc';
  return 'Thành viên';
};

/** Mối quan hệ thật sự (bỏ các giá trị chỉ là tên chức vụ như "Thành viên", "Trưởng nhóm"). */
export const memberRelationship = (m: MemberLike): string => {
  const rel = String(m.relationship || '').trim();
  if (!rel) return '';
  const lower = rel.toLowerCase();
  if (ROLE_WORDS.some((w) => lower === w)) return '';
  // Dữ liệu cũ có dạng "Ba (Trưởng nhóm)" → chỉ lấy phần mối quan hệ
  return rel.replace(/\s*\((trưởng nhóm|phó nhóm|thành viên|phụ thuộc)\)\s*$/i, '').trim();
};

export const memberLabel = (m: MemberLike, isSelf = false): string => {
  const role = memberRoleText(m);
  if (isSelf) return role;
  const rel = memberRelationship(m);
  return rel ? `${rel} (${role})` : role;
};

/** Tên hiển thị: tài khoản đang đăng nhập hiện là "Bạn". */
export const memberDisplayName = (name: string | null | undefined, isSelf = false): string =>
  isSelf ? 'Bạn' : String(name || '');
