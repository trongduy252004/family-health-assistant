import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { familyService } from '../../api/family.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { QRCodeModal } from '../../components/common/QRCodeModal';
import { CameraScannerModal } from '../../components/common/CameraScannerModal';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { UserRole } from '../../types';

interface FamilyModalProps {
  visible: boolean;
  onClose: () => void;
}

export const FamilyModal: React.FC<FamilyModalProps> = ({ visible, onClose }) => {
  const { families, activeMember, setActiveMember, refreshFamilies } = useFamily();
  const [tab, setTab] = useState<'select' | 'create' | 'join' | 'dependent' | 'manage' | 'edit'>('select');

  // Form states
  const [familyName, setFamilyName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);

  // Edit member state
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);

  // QR Code & Camera Scanner Modal States
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [cameraScannerVisible, setCameraScannerVisible] = useState(false);

  const startEditMember = (member: any) => {
    setEditingMemberId(member.member_id);
    setDisplayName(member.display_name);
    setRelationship(member.relationship || '');
    setTab('edit');
  };

  const handleUpdateMember = async () => {
    if (!editingMemberId || !displayName.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tên hiển thị của thành viên.');
      return;
    }
    setLoading(true);
    try {
      await familyService.updateMember({
        memberId: editingMemberId,
        displayName: displayName.trim(),
        relationship: relationship.trim() || 'Thành viên',
      });
      Alert.alert('Thành công', 'Đã cập nhật thông tin thành viên!');
      await refreshFamilies();
      setTab('select');
      setEditingMemberId(null);
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể cập nhật thành viên.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFamily = async () => {
    if (!familyName.trim() || !displayName.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tên gia đình và tên hiển thị.');
      return;
    }
    setLoading(true);
    try {
      await familyService.createFamily({
        familyName: familyName.trim(),
        memberDisplayName: displayName.trim(),
        relationship: relationship.trim() || 'Chủ hộ',
      });
      Alert.alert('Thành công', 'Tạo không gian gia đình thành công!');
      await refreshFamilies();
      setTab('select');
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể tạo gia đình.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinFamily = async (codeToJoin?: string) => {
    const code = codeToJoin || inviteCode;
    if (!code.trim() || !displayName.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập mã mời và tên hiển thị.');
      return;
    }
    setLoading(true);
    try {
      await familyService.joinFamily({
        inviteCode: code.trim().toUpperCase(),
        displayName: displayName.trim(),
        relationship: relationship.trim() || 'Thành viên',
      });
      Alert.alert('Thành công', 'Gia nhập gia đình thành công!');
      await refreshFamilies();
      setTab('select');
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể gia nhập gia đình.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDependent = async () => {
    if (!activeMember?.familyId || !displayName.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tên người phụ thuộc.');
      return;
    }
    setLoading(true);
    try {
      await familyService.createDependent({
        familyId: activeMember.familyId,
        displayName: displayName.trim(),
        relationship: relationship.trim() || 'Người phụ thuộc',
      });
      Alert.alert('Thành công', 'Thêm hồ sơ phụ thuộc thành công!');
      await refreshFamilies();
      setTab('select');
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Chỉ Chủ hộ hoặc Phó chủ hộ mới có quyền thêm hồ sơ phụ thuộc.');
    } finally {
      setLoading(false);
    }
  };

  const handleAssignRole = async (targetMemberId: string, newRole: UserRole) => {
    if (!activeMember?.familyId) return;
    try {
      await familyService.assignRole(activeMember.familyId, targetMemberId, newRole);
      Alert.alert('Thành công', `Đã phân quyền ${newRole === 'deputy' ? 'Phó chủ hộ' : 'Thành viên'}`);
      await refreshFamilies();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Chỉ Chủ hộ mới có quyền phân quyền thành viên');
    }
  };

  const handleTransferOwner = async (targetMemberId: string) => {
    if (!activeMember?.familyId) return;
    Alert.alert(
      'Chuyển nhượng quyền Chủ hộ',
      'Bạn có chắc chắn muốn chuyển quyền Chủ hộ cho thành viên này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Chuyển nhượng',
          style: 'destructive',
          onPress: async () => {
            try {
              await familyService.transferOwner(activeMember.familyId!, targetMemberId);
              Alert.alert('Thành công', 'Đã chuyển nhượng quyền Chủ hộ');
              await refreshFamilies();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể chuyển quyền Chủ hộ');
            }
          },
        },
      ]
    );
  };

  const handleDissolveFamily = async () => {
    if (!activeMember?.familyId) return;
    Alert.alert(
      'Giải tán gia đình',
      'CẢNH BÁO: Tất cả dữ liệu hồ sơ và sinh hiệu gia đình này sẽ bị loại bỏ hoàn toàn. Bạn có chắc chắn?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Giải tán ngay',
          style: 'destructive',
          onPress: async () => {
            try {
              await familyService.dissolveFamily(activeMember.familyId!);
              Alert.alert('Thành công', 'Đã giải tán không gian gia đình');
              await refreshFamilies();
              onClose();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Chỉ Chủ hộ mới có quyền giải tán gia đình');
            }
          },
        },
      ]
    );
  };

  const handleLeaveFamily = async () => {
    if (!activeMember?.familyId || !activeMember?.memberId) return;
    Alert.alert(
      'Rời gia đình',
      'Bạn có chắc muốn rời khỏi không gian gia đình này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Rời gia đình',
          style: 'destructive',
          onPress: async () => {
            try {
              await familyService.removeMember(activeMember.familyId!, activeMember.memberId);
              Alert.alert('Thành công', 'Đã rời khỏi gia đình');
              await refreshFamilies();
              onClose();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể rời gia đình');
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Quản lý Không gian Gia đình</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Quick QR Buttons matching Figma */}
          <View style={styles.qrHeaderRow}>
            <TouchableOpacity
              style={styles.qrHeaderBtn}
              onPress={() => setQrModalVisible(true)}
            >
              <Text style={styles.qrHeaderIcon}>📱</Text>
              <Text style={styles.qrHeaderText}>Mã QR nhóm</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.qrHeaderBtn}
              onPress={() => setCameraScannerVisible(true)}
            >
              <Text style={styles.qrHeaderIcon}>📷</Text>
              <Text style={styles.qrHeaderText}>Quét QR bằng Camera</Text>
            </TouchableOpacity>
          </View>

          {/* Navigation Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'select' && styles.tabBtnActive]}
              onPress={() => setTab('select')}
            >
              <Text style={[styles.tabText, tab === 'select' && styles.tabTextActive]}>Danh sách</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'create' && styles.tabBtnActive]}
              onPress={() => setTab('create')}
            >
              <Text style={[styles.tabText, tab === 'create' && styles.tabTextActive]}>Tạo mới</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'join' && styles.tabBtnActive]}
              onPress={() => setTab('join')}
            >
              <Text style={[styles.tabText, tab === 'join' && styles.tabTextActive]}>Nhập mã</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'dependent' && styles.tabBtnActive]}
              onPress={() => setTab('dependent')}
            >
              <Text style={[styles.tabText, tab === 'dependent' && styles.tabTextActive]}>+ Phụ thuộc</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'manage' && styles.tabBtnActive]}
              onPress={() => setTab('manage')}
            >
              <Text style={[styles.tabText, tab === 'manage' && styles.tabTextActive]}>Phân quyền</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content}>
            {tab === 'select' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Chọn hồ sơ thành viên muốn theo dõi:</Text>
                {families.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>Bạn chưa tham gia không gian gia đình nào.</Text>
                    <Button title="Tạo gia đình mới" onPress={() => setTab('create')} size="sm" style={styles.mtSm} />
                  </View>
                ) : (
                  families.map((fam) => {
                    const isSelected = activeMember?.memberId === fam.member_id;
                    return (
                      <TouchableOpacity
                        key={fam.member_id}
                        style={[styles.memberCard, isSelected && styles.memberCardSelected]}
                        onPress={() => {
                          setActiveMember({
                            memberId: fam.member_id,
                            displayName: fam.display_name,
                            familyId: fam.family_id,
                            familyName: fam.family_name,
                            role: fam.role,
                            relationship: fam.relationship,
                          });
                          onClose();
                        }}
                      >
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>{fam.display_name.charAt(0).toUpperCase()}</Text>
                        </View>
                        <View style={styles.memberMeta}>
                          <Text style={styles.memberTitle}>{fam.display_name}</Text>
                          <Text style={styles.memberSub}>
                            {fam.family_name} • {fam.relationship || (fam.role === 'owner' ? 'Chủ hộ' : fam.role === 'deputy' ? 'Phó chủ hộ' : 'Thành viên')}
                          </Text>
                          <Text style={styles.codeText}>Mã mời: {fam.invite_code}</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.editBtn}
                          onPress={(e) => {
                            e.stopPropagation();
                            startEditMember(fam);
                          }}
                        >
                          <Text style={styles.editBtnText}>✏️</Text>
                        </TouchableOpacity>
                        {isSelected ? <Text style={styles.checkIcon}>✓</Text> : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}

            {tab === 'edit' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Chỉnh sửa thông tin thành viên</Text>
                <InputField
                  label="Tên hiển thị *"
                  placeholder="VD: Ba Văn / Bé Bo"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <InputField
                  label="Quan hệ trong gia đình *"
                  placeholder="VD: Chủ hộ / Vợ / Con trai / Ông nội"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <Button title="Lưu thay đổi" onPress={handleUpdateMember} loading={loading} style={{ flex: 1 }} />
                  <Button title="Hủy" variant="outline" onPress={() => setTab('select')} style={{ flex: 1 }} />
                </View>
              </View>
            )}

            {tab === 'create' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Tạo không gian gia đình mới</Text>
                <InputField
                  label="Tên gia đình *"
                  placeholder="VD: Gia đình Nguyễn Văn"
                  value={familyName}
                  onChangeText={setFamilyName}
                />
                <InputField
                  label="Tên hiển thị của bạn *"
                  placeholder="VD: Ba Văn"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <InputField
                  label="Quan hệ/Ghi chú"
                  placeholder="VD: Cha / Chủ hộ"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <Button title="Tạo ngay" onPress={handleCreateFamily} loading={loading} />
              </View>
            )}

            {tab === 'join' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Gia nhập bằng Mã Mời</Text>
                <InputField
                  label="Mã mời gia đình *"
                  placeholder="VD: ABC12345"
                  value={inviteCode}
                  onChangeText={setInviteCode}
                  autoCapitalize="characters"
                />
                <InputField
                  label="Tên hiển thị của bạn *"
                  placeholder="VD: Mẹ Mây"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <InputField
                  label="Quan hệ"
                  placeholder="VD: Mẹ / Con gái"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <Button title="Gia nhập" onPress={() => handleJoinFamily()} loading={loading} />
              </View>
            )}

            {tab === 'dependent' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Thêm hồ sơ người phụ thuộc (Trẻ em / Người già)</Text>
                <InputField
                  label="Tên thành viên phụ thuộc *"
                  placeholder="VD: Bé Bông / Ông Nội"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <InputField
                  label="Quan hệ với bạn"
                  placeholder="VD: Con trai / Mẹ chồng"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <Button title="Thêm hồ sơ" onPress={handleCreateDependent} loading={loading} />
              </View>
            )}

            {tab === 'manage' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Phân quyền 3 diễn viên & Quản trị nhóm</Text>
                <Text style={styles.roleDesc}>
                  • <Text style={{ fontWeight: '700' }}>Chủ hộ (Owner):</Text> Toàn quyền quản trị, thêm/xóa thành viên, chuyển quyền, giải tán nhóm.{'\n'}
                  • <Text style={{ fontWeight: '700' }}>Phó chủ hộ (Deputy):</Text> Quản lý bệnh án, sinh hiệu, tạo hồ sơ phụ thuộc.{'\n'}
                  • <Text style={{ fontWeight: '700' }}>Thành viên (Member):</Text> Xem & cập nhật thông tin cá nhân.
                </Text>

                <View style={styles.roleActionBox}>
                  <Text style={styles.roleBoxTitle}>Gia đình hiện tại: {activeMember?.familyName || 'N/A'}</Text>
                  <Text style={styles.roleBoxSub}>Vai trò hiện tại của bạn: <Text style={{ fontWeight: '700', color: colors.primary }}>{activeMember?.role === 'owner' ? 'Chủ hộ' : activeMember?.role === 'deputy' ? 'Phó chủ hộ' : 'Thành viên'}</Text></Text>

                  {activeMember?.role === 'owner' && (
                    <View style={styles.ownerControls}>
                      <Text style={styles.controlTitle}>Quyền Chủ hộ:</Text>
                      <Button
                        title="Giải tán nhóm gia đình"
                        variant="outline"
                        onPress={handleDissolveFamily}
                        style={{ marginBottom: spacing.xs, borderColor: colors.error }}
                        textStyle={{ color: colors.error }}
                      />
                    </View>
                  )}

                  <Button
                    title="Rời khỏi gia đình này"
                    variant="outline"
                    onPress={handleLeaveFamily}
                    style={{ marginTop: spacing.sm }}
                  />
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      <QRCodeModal
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        inviteCode={families.find(f => f.family_id === activeMember?.familyId)?.invite_code || 'ABC12345'}
        familyName={activeMember?.familyName}
        onOpenScanner={() => setCameraScannerVisible(true)}
      />

      <CameraScannerModal
        visible={cameraScannerVisible}
        onClose={() => setCameraScannerVisible(false)}
        onCodeScanned={async (code) => {
          setDisplayName(activeMember?.displayName || 'Thành viên');
          await handleJoinFamily(code);
        }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '88%',
    padding: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  headerTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  closeText: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  qrHeaderRow: {
    flexDirection: 'row',
    marginBottom: spacing.md,
  },
  qrHeaderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
    paddingVertical: spacing.xs + 4,
    borderRadius: borderRadius.md,
    marginHorizontal: 2,
  },
  qrHeaderIcon: {
    fontSize: 16,
    marginRight: 4,
  },
  qrHeaderText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: borderRadius.md,
    padding: 3,
    marginBottom: spacing.md,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: spacing.xs + 2,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  tabBtnActive: {
    backgroundColor: colors.surface,
  },
  tabText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 11,
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  content: {
    maxHeight: 420,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  emptyBox: {
    padding: spacing.md,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
  },
  mtSm: {
    marginTop: spacing.sm,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  memberCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight + '40',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    color: colors.textInverted,
    fontWeight: '700',
    fontSize: 16,
  },
  memberMeta: {
    flex: 1,
  },
  memberTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  memberSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  codeText: {
    ...typography.caption,
    color: colors.primary,
    fontSize: 11,
  },
  checkIcon: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '700',
  },
  editBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
    backgroundColor: '#f1f5f9',
    marginRight: spacing.xs,
  },
  editBtnText: {
    fontSize: 14,
  },
  roleDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  roleActionBox: {
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleBoxTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  roleBoxSub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  ownerControls: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  controlTitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
});
