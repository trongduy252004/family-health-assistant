import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { useAuth } from '../../context/AuthContext';
import { familyService } from '../../api/family.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { QRCodeModal } from '../../components/common/QRCodeModal';
import { CameraScannerModal } from '../../components/common/CameraScannerModal';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { UserRole, FamilyMember } from '../../types';
import { formatDateTimeVN, formatDateVN } from '../../utils/datetime';

interface FamilyModalProps {
  visible: boolean;
  onClose: () => void;
}

export const FamilyModal: React.FC<FamilyModalProps> = ({ visible, onClose }) => {
  const { user } = useAuth();
  const { families, activeMember, setActiveMember, refreshFamilies } = useFamily();
  const [tab, setTab] = useState<'select' | 'create' | 'join' | 'dependent' | 'manage' | 'edit'>('select');

  // Form states
  const [familyName, setFamilyName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);

  // Manage tab roster state
  const [familyMembersRoster, setFamilyMembersRoster] = useState<FamilyMember[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // Edit member state
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);

  // QR Code & Camera Scanner Modal States
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [cameraScannerVisible, setCameraScannerVisible] = useState(false);

  const fetchRoster = async () => {
    if (!activeMember?.familyId) return;
    setLoadingRoster(true);
    try {
      const roster = await familyService.getFamilyMembers(activeMember.familyId);
      setFamilyMembersRoster(roster);
    } catch (e) {
      console.warn('Lỗi lấy danh sách thành viên gia đình:', e);
    } finally {
      setLoadingRoster(false);
    }
  };

  useEffect(() => {
    if (visible && tab === 'manage' && activeMember?.familyId) {
      fetchRoster();
    }
  }, [visible, tab, activeMember?.familyId]);

  const startEditMember = (member: any) => {
    setEditingMemberId(member.member_id || member.id);
    setDisplayName(member.display_name || member.displayName || '');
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
      if (activeMember?.familyId) fetchRoster();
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

  // Auto pre-fill display name from logged in user if empty
  useEffect(() => {
    if (!displayName && user) {
      const defaultName = user.fullName || user.full_name || '';
      if (defaultName) setDisplayName(defaultName);
    }
  }, [user]);

  const handleJoinFamily = async (codeToJoin?: string) => {
    const code = codeToJoin || inviteCode;
    const nameToUse = displayName.trim() || user?.fullName || user?.full_name || 'Thành viên';
    if (!code.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập mã mời gia đình.');
      return;
    }
    setLoading(true);
    try {
      await familyService.joinFamily({
        inviteCode: code.trim().toUpperCase(),
        displayName: nameToUse,
        relationship: relationship.trim() || 'Thành viên độc lập',
      });
      Alert.alert('Thành công', 'Gia nhập gia đình thành công!');
      await refreshFamilies();
      setTab('select');
      setInviteCode('');
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể gia nhập gia đình.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDependent = async () => {
    if (!activeMember?.familyId || !displayName.trim()) {
      Alert.alert('Lỗi', 'Vui lòng chọn không gian gia đình và nhập tên người phụ thuộc.');
      return;
    }
    setLoading(true);
    try {
      await familyService.createDependent({
        familyId: activeMember.familyId,
        displayName: displayName.trim(),
        relationship: relationship.trim() || 'Người phụ thuộc',
      });
      Alert.alert('Thành công', 'Thêm hồ sơ thành viên phụ thuộc thành công! Bạn chịu trách nhiệm quản lý tài khoản này.');
      await refreshFamilies();
      setDisplayName('');
      setRelationship('');
      setTab('select');
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể tạo hồ sơ phụ thuộc.');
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
      fetchRoster();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Chỉ Chủ hộ mới có quyền phân quyền thành viên');
    }
  };

  const handleRemoveMember = async (targetMemberId: string, name: string) => {
    if (!activeMember?.familyId) return;
    Alert.alert(
      'Xóa thành viên',
      `Bạn có chắc chắn muốn xóa thành viên "${name}" khỏi không gian gia đình?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa ngay',
          style: 'destructive',
          onPress: async () => {
            try {
              await familyService.removeMember(activeMember.familyId!, targetMemberId);
              Alert.alert('Thành công', 'Đã xóa thành viên khỏi không gian gia đình.');
              await refreshFamilies();
              fetchRoster();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể xóa thành viên này.');
            }
          },
        },
      ]
    );
  };

  const handleTransferOwner = async (targetMemberId: string, name: string) => {
    if (!activeMember?.familyId) return;
    Alert.alert(
      'Chuyển nhượng quyền Chủ hộ',
      `Bạn có chắc chắn muốn chuyển giao toàn quyền Chủ hộ hệ thống cho thành viên "${name}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Chuyển nhượng',
          style: 'destructive',
          onPress: async () => {
            try {
              await familyService.transferOwner(activeMember.familyId!, targetMemberId);
              Alert.alert('Thành công', `Đã chuyển quyền Chủ hộ cho ${name}.`);
              await refreshFamilies();
              fetchRoster();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể chuyển quyền Chủ hộ.');
            }
          },
        },
      ]
    );
  };

  const handleDissolveFamily = async () => {
    if (!activeMember?.familyId) return;
    Alert.alert(
      'Giải tán không gian gia đình',
      'CẢNH BÁO: Bạn đang là Chủ hộ. Việc giải tán sẽ loại bỏ toàn bộ dữ liệu sức khỏe, hồ sơ y tế và lịch nhắc nhở của gia đình này. Bạn có chắc chắn?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Giải tán ngay',
          style: 'destructive',
          onPress: async () => {
            try {
              await familyService.dissolveFamily(activeMember.familyId!);
              Alert.alert('Thành công', 'Đã giải tán không gian gia đình.');
              await refreshFamilies();
              onClose();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Chỉ Chủ hộ mới có quyền giải tán gia đình.');
            }
          },
        },
      ]
    );
  };

  const handleLeaveFamily = async () => {
    if (!activeMember?.familyId || !activeMember?.memberId) return;
    Alert.alert(
      'Rời khỏi gia đình',
      'Bạn có chắc muốn rời khỏi không gian gia đình này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Rời nhóm',
          style: 'destructive',
          onPress: async () => {
            try {
              await familyService.leaveFamily(activeMember.familyId!);
              Alert.alert('Thành công', 'Đã rời khỏi nhóm gia đình.');
              await refreshFamilies();
              onClose();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể rời gia đình.');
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

          {/* Quick QR & Camera Actions */}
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
              <Text style={styles.qrHeaderText}>Quét mã QR</Text>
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
                    const isOwner = fam.role === 'owner';
                    const isDependent = fam.is_dependent;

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
                        <View style={[styles.avatar, isDependent && styles.avatarDependent, isOwner && styles.avatarOwner]}>
                          <Text style={styles.avatarText}>
                            {isOwner ? '👑' : isDependent ? '👶' : fam.display_name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={styles.memberMeta}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={styles.memberTitle}>{fam.display_name}</Text>
                            {isOwner && (
                              <View style={styles.badgeOwner}>
                                <Text style={styles.badgeOwnerText}>Chủ hộ toàn quyền</Text>
                              </View>
                            )}
                            {isDependent && (
                              <View style={styles.badgeDependent}>
                                <Text style={styles.badgeDependentText}>
                                  Phụ thuộc • {fam.manager_name ? `Quản lý bởi ${fam.manager_name}` : 'Cần người quản lý'}
                                </Text>
                              </View>
                            )}
                            {!isOwner && !isDependent && (
                              <View style={styles.badgeIndependent}>
                                <Text style={styles.badgeIndependentText}>Thành viên độc lập</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.memberSub}>
                            {fam.family_name} • Quan hệ: {fam.relationship || (isOwner ? 'Chủ hộ' : 'Thành viên')}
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
                <Text style={styles.helperText}>Bạn sẽ là Chủ hộ nắm toàn quyền quản lý hệ thống gia đình này.</Text>
                <InputField
                  label="Tên gia đình *"
                  placeholder="VD: Gia đình Nguyễn Văn"
                  value={familyName}
                  onChangeText={setFamilyName}
                />
                <InputField
                  label="Tên hiển thị của bạn *"
                  placeholder="VD: Ba Văn (Chủ hộ)"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <InputField
                  label="Quan hệ trong gia đình"
                  placeholder="VD: Cha / Chủ hộ"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <Button title="Tạo không gian ngay" onPress={handleCreateFamily} loading={loading} />
              </View>
            )}

            {tab === 'join' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Gia nhập với tư cách Thành viên độc lập</Text>
                <Text style={styles.helperText}>Thành viên độc lập sử dụng tài khoản đăng nhập riêng để quản lý sức khỏe.</Text>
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
                  label="Quan hệ với gia đình"
                  placeholder="VD: Mẹ / Con gái"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <Button title="Gia nhập ngay" onPress={() => handleJoinFamily()} loading={loading} />
              </View>
            )}

            {tab === 'dependent' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Thêm hồ sơ Thành viên phụ thuộc</Text>
                <View style={styles.infoBox}>
                  <Text style={styles.infoBoxTitle}>ℹ️ Quy định Thành viên phụ thuộc:</Text>
                  <Text style={styles.infoBoxText}>
                    • Thành viên phụ thuộc (Trẻ em, Người cao tuổi) không thể sử dụng ứng dụng độc lập.{'\n'}
                    • Bạn (thành viên tạo hồ sơ) sẽ chịu trách nhiệm trực tiếp cập nhật sinh hiệu, lịch khám và nhắc nhở thuốc cho hồ sơ này.
                  </Text>
                </View>

                <InputField
                  label="Tên thành viên phụ thuộc *"
                  placeholder="VD: Bé Bông / Ông Nội"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <InputField
                  label="Quan hệ với bạn *"
                  placeholder="VD: Con trai / Mẹ ruột"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <Button title="Tạo hồ sơ phụ thuộc" onPress={handleCreateDependent} loading={loading} />
              </View>
            )}

            {tab === 'manage' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Quản trị nhóm & Phân quyền hệ thống</Text>

                <View style={styles.roleSummaryCard}>
                  <Text style={styles.roleSummaryTitle}>Gia đình: {activeMember?.familyName || 'N/A'}</Text>
                  <Text style={styles.roleSummarySub}>
                    Vai trò hiện tại của bạn: <Text style={{ fontWeight: '700', color: colors.primary }}>
                      {activeMember?.role === 'owner' ? '👑 Chủ hộ (Toàn quyền)' : activeMember?.role === 'deputy' ? '⭐ Phó chủ hộ' : '👤 Thành viên độc lập'}
                    </Text>
                  </Text>
                </View>

                <Text style={[styles.sectionTitle, { fontSize: 14, marginTop: spacing.md }]}>Danh sách toàn bộ thành viên trong nhóm:</Text>

                {loadingRoster ? (
                  <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 20 }} />
                ) : familyMembersRoster.length === 0 ? (
                  <Text style={styles.emptyText}>Chưa tải được danh sách thành viên.</Text>
                ) : (
                  familyMembersRoster.map((mem) => {
                    const isMemOwner = mem.role === 'owner';
                    const isMemDependent = mem.is_dependent;
                    const isCurrentOwner = activeMember?.role === 'owner';

                    return (
                      <View key={mem.member_id || mem.id} style={styles.rosterCard}>
                        <View style={styles.rosterHeader}>
                          <View style={[styles.avatar, isMemDependent && styles.avatarDependent, isMemOwner && styles.avatarOwner]}>
                            <Text style={styles.avatarText}>
                              {isMemOwner ? '👑' : isMemDependent ? '👶' : mem.display_name?.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={styles.memberTitle}>{mem.display_name}</Text>
                              {isMemOwner && (
                                <View style={styles.badgeOwner}>
                                  <Text style={styles.badgeOwnerText}>Chủ hộ</Text>
                                </View>
                              )}
                              {isMemDependent && (
                                <View style={styles.badgeDependent}>
                                  <Text style={styles.badgeDependentText}>
                                    Phụ thuộc {mem.manager_name ? `• Bởi ${mem.manager_name}` : ''}
                                  </Text>
                                </View>
                              )}
                              {!isMemOwner && !isMemDependent && (
                                <View style={styles.badgeIndependent}>
                                  <Text style={styles.badgeIndependentText}>Độc lập</Text>
                                </View>
                              )}
                            </View>
                            <Text style={styles.memberSub}>
                              {mem.relationship || 'Thành viên'} • Tham gia: {mem.joined_at ? formatDateVN(mem.joined_at) : 'Mới'}
                            </Text>
                          </View>
                        </View>

                        {/* Owner Admin Controls */}
                        {isCurrentOwner && !isMemOwner && (
                          <View style={styles.rosterActions}>
                            <TouchableOpacity
                              style={styles.actionPill}
                              onPress={() => handleAssignRole(mem.member_id || mem.id, mem.role === 'deputy' ? 'member' : 'deputy')}
                            >
                              <Text style={styles.actionPillText}>
                                {mem.role === 'deputy' ? 'Hạ cấp Thành viên' : 'Chỉ định Phó chủ hộ'}
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.actionPill}
                              onPress={() => handleTransferOwner(mem.member_id || mem.id, mem.display_name)}
                            >
                              <Text style={styles.actionPillText}>👑 Chuyển Chủ hộ</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[styles.actionPill, styles.actionPillDanger]}
                              onPress={() => handleRemoveMember(mem.member_id || mem.id, mem.display_name)}
                            >
                              <Text style={styles.actionPillDangerText}>Xóa</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}

                <View style={styles.roleActionBox}>
                  {activeMember?.role === 'owner' && (
                    <View style={styles.ownerControls}>
                      <Text style={styles.controlTitle}>Toàn quyền Chủ hộ hệ thống:</Text>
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
                    style={{ marginTop: spacing.xs }}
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
    maxHeight: '92%',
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
    fontSize: 10,
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  content: {
    maxHeight: 460,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  helperText: {
    ...typography.caption,
    color: colors.textSecondary,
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
    backgroundColor: colors.primaryLight + '30',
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
  avatarOwner: {
    backgroundColor: '#f59e0b',
  },
  avatarDependent: {
    backgroundColor: '#8b5cf6',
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
  badgeOwner: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeOwnerText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#b45309',
  },
  badgeDependent: {
    backgroundColor: '#f3e8ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeDependentText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6b21a8',
  },
  badgeIndependent: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeIndependentText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0369a1',
  },
  infoBox: {
    backgroundColor: '#f0f9ff',
    borderColor: '#bae6fd',
    borderWidth: 1,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  infoBoxTitle: {
    ...typography.bodyBold,
    color: '#0369a1',
    marginBottom: 4,
  },
  infoBoxText: {
    ...typography.caption,
    color: '#334155',
    lineHeight: 18,
  },
  roleSummaryCard: {
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
  },
  roleSummaryTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  roleSummarySub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rosterCard: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm + 2,
    marginBottom: spacing.xs + 4,
  },
  rosterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rosterActions: {
    flexDirection: 'row',
    gap: 6,
    marginTop: spacing.xs + 2,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actionPill: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.xs + 4,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  actionPillDanger: {
    backgroundColor: '#fee2e2',
  },
  actionPillDangerText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.error,
  },
  roleActionBox: {
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.md,
  },
  ownerControls: {
    marginBottom: spacing.xs,
  },
  controlTitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
    fontWeight: '700',
  },
});
