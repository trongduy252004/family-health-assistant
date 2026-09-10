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
import { colors, typography, spacing, borderRadius } from '../../theme';

interface FamilyModalProps {
  visible: boolean;
  onClose: () => void;
}

export const FamilyModal: React.FC<FamilyModalProps> = ({ visible, onClose }) => {
  const { families, activeMember, setActiveMember, refreshFamilies } = useFamily();
  const [tab, setTab] = useState<'select' | 'create' | 'join' | 'dependent'>('select');

  // Form states
  const [familyName, setFamilyName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);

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

  const handleJoinFamily = async () => {
    if (!inviteCode.trim() || !displayName.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập mã mời và tên hiển thị.');
      return;
    }
    setLoading(true);
    try {
      await familyService.joinFamily({
        inviteCode: inviteCode.trim().toUpperCase(),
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
              <Text style={[styles.tabText, tab === 'dependent' && styles.tabTextActive]}>+ Thêm hồ sơ</Text>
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
                            {fam.family_name} • {fam.relationship || fam.role}
                          </Text>
                          <Text style={styles.codeText}>Mã mời: {fam.invite_code}</Text>
                        </View>
                        {isSelected ? <Text style={styles.checkIcon}>✓</Text> : null}
                      </TouchableOpacity>
                    );
                  })
                )}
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
                  label="Vai trò/Quan hệ"
                  placeholder="VD: Chủ hộ / Cha"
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
                  label="Mã mời gia đình (6 ký tự) *"
                  placeholder="VD: FH89AB"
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
                <Button title="Gia nhập" onPress={handleJoinFamily} loading={loading} />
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
          </ScrollView>
        </View>
      </View>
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
    maxHeight: '85%',
    padding: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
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
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  content: {
    maxHeight: 400,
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
});
