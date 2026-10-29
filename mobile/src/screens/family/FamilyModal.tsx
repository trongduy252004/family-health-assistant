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
  TouchableWithoutFeedback,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { useAuth } from '../../context/AuthContext';
import { familyService } from '../../api/family.service';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/InputField';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { QRCodeModal } from '../../components/common/QRCodeModal';
import { CameraScannerModal } from '../../components/common/CameraScannerModal';
import { FamilyMember, UserRole } from '../../types';
import { formatDateVN, formatAgeAndDob } from '../../utils/datetime';

interface FamilyModalProps {
  visible: boolean;
  onClose: () => void;
}

export const FamilyModal: React.FC<FamilyModalProps> = ({ visible, onClose }) => {
  const { user } = useAuth();
  const { families, activeMember, selfMember, currentUserRole, setActiveMember, refreshFamilies } = useFamily();
  const [tab, setTab] = useState<'select' | 'create' | 'join' | 'dependent' | 'edit'>('select');

  // Form states
  const [familyName, setFamilyName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [memberDob, setMemberDob] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);

  // Roster state
  const [familyMembersRoster, setFamilyMembersRoster] = useState<FamilyMember[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // Edit member state
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);

  // Inline role modal state
  const [selectedMemberForRole, setSelectedMemberForRole] = useState<any | null>(null);
  const [transferDependentTarget, setTransferDependentTarget] = useState<any | null>(null);

  // QR Code & Camera Scanner Modal States
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [cameraScannerVisible, setCameraScannerVisible] = useState(false);
  const [showJoinCodeModal, setShowJoinCodeModal] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');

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
    if (visible && activeMember?.familyId) {
      fetchRoster();
    }
  }, [visible, activeMember?.familyId]);

  const startEditMember = (member: any) => {
    setEditingMemberId(member.member_id || member.id);
    setDisplayName(member.display_name || member.displayName || '');
    setRelationship(member.relationship || '');
    const rawDob = member.date_of_birth || member.dateOfBirth || '';
    setMemberDob(rawDob ? String(rawDob).slice(0, 10) : '');
    setSelectedMemberForRole(null);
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
        dateOfBirth: memberDob.trim() || undefined,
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
      const res = await familyService.createFamily({
        familyName: familyName.trim(),
        memberDisplayName: displayName.trim(),
        relationship: relationship.trim() || 'Chủ hộ',
      });
      Alert.alert('Thành công', 'Tạo không gian gia đình thành công!');
      if (res.membership && res.family) {
        setActiveMember({
          memberId: res.membership.member_id || res.membership.id,
          displayName: res.membership.display_name || displayName.trim(),
          familyId: res.family.id,
          familyName: res.family.name,
          role: 'owner',
          relationship: res.membership.relationship || 'Chủ hộ',
        });
      }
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
      const res = await familyService.joinFamily({
        inviteCode: code.trim().toUpperCase(),
        displayName: nameToUse,
        relationship: relationship.trim() || 'Thành viên độc lập',
      });
      Alert.alert('Thành công', 'Gia nhập gia đình thành công với tư cách Thành viên!');
      if (res.membership && res.family) {
        setActiveMember({
          memberId: res.membership.member_id || res.membership.id,
          displayName: res.membership.display_name || nameToUse,
          familyId: res.family.id,
          familyName: res.family.name,
          role: 'member',
          relationship: res.membership.relationship || 'Thành viên độc lập',
        });
      }
      await refreshFamilies();
      if (activeMember?.familyId) fetchRoster();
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
        dateOfBirth: memberDob.trim() || undefined,
      });
      Alert.alert(
        'Thành công',
        'Thêm hồ sơ thành viên phụ thuộc thành công! Bạn chịu trách nhiệm chăm sóc và quản lý hồ sơ này.'
      );
      await refreshFamilies();
      fetchRoster();
      setDisplayName('');
      setRelationship('');
      setMemberDob('');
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
      setSelectedMemberForRole(null);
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
              setSelectedMemberForRole(null);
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
              setSelectedMemberForRole(null);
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

  const handleTransferDependentManager = async (newManagerMember: any) => {
    if (!activeMember?.familyId || !transferDependentTarget) return;
    const newManagerId = newManagerMember.user_id || newManagerMember.member_id;
    setLoading(true);
    try {
      await familyService.transferDependentManager(
        activeMember.familyId,
        transferDependentTarget.member_id,
        newManagerId
      );
      Alert.alert(
        'Thành công',
        `Đã chuyển quyền chăm sóc chính của "${transferDependentTarget.display_name}" cho ${newManagerMember.display_name}!`
      );
      setTransferDependentTarget(null);
      await refreshFamilies();
      fetchRoster();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể đổi người chăm sóc chính.');
    } finally {
      setLoading(false);
    }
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
              const leavingFamId = activeMember.familyId;
              await familyService.leaveFamily(leavingFamId!);
              Alert.alert('Thành công', 'Đã rời khỏi nhóm gia đình. Hệ thống chuyển về không gian cá nhân của bạn.');
              setActiveMember(null);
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

  // Tổng hợp đầy đủ thành viên của nhóm gia đình hiện tại (Lọc chính xác theo activeMember.familyId)
  const currentFamilyMembers = React.useMemo(() => {
    if (!activeMember?.familyId) return [];

    const map = new Map<string, any>();

    // 1. Lấy danh sách thành viên trong nhóm gia đình hiện tại từ roster
    familyMembersRoster.forEach((r) => {
      const id = r.member_id || (r as any).id;
      map.set(id, {
        member_id: id,
        family_id: r.family_id || activeMember.familyId,
        family_name: activeMember.familyName || 'Gia đình',
        invite_code: families.find(f => f.family_id === activeMember.familyId)?.invite_code || 'FH8888',
        display_name: r.display_name,
        role: r.role,
        is_dependent: r.is_dependent,
        managed_by: r.managed_by,
        relationship: r.relationship,
        manager_name: r.manager_name,
        joined_at: (r as any).joined_at,
        date_of_birth: r.date_of_birth || (r as any).dateOfBirth,
      });
    });

    // 2. Chỉ bổ sung thông tin từ `families` nếu thuộc đúng nhóm gia đình hiện tại
    families
      .filter((f) => f.family_id === activeMember.familyId)
      .forEach((f) => {
        if (!map.has(f.member_id)) {
          map.set(f.member_id, f);
        } else {
          const item = map.get(f.member_id);
          if (!item.date_of_birth && f.date_of_birth) {
            item.date_of_birth = f.date_of_birth;
          }
        }
      });

    return Array.from(map.values()).sort((a, b) => {
      const aIsOwner = a.role === 'owner';
      const bIsOwner = b.role === 'owner';
      if (aIsOwner && !bIsOwner) return -1;
      if (!aIsOwner && bIsOwner) return 1;
      return 0;
    });
  }, [families, familyMembersRoster, activeMember]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Quản lý Không gian Gia đình</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* TÊN NHÓM GIA ĐÌNH HIỂN THỊ RÕ RÀNG */}
          <View style={styles.groupBanner}>
            <View style={styles.groupBannerRow}>
              <View style={styles.groupIconCircle}>
                <Text style={styles.groupIconText}>🏠</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.groupBannerLabel}>Nhóm gia đình hiện tại:</Text>
                <Text style={styles.groupBannerTitle}>
                  {activeMember?.familyName || 'Gia đình 3 Thế Hệ Hạnh Phúc'}
                </Text>
              </View>
              <View style={styles.groupCodeBadge}>
                <Text style={styles.groupCodeLabel}>MÃ NHÓM</Text>
                <Text style={styles.groupCodeValue}>
                  {families.find((f) => f.family_id === activeMember?.familyId)?.invite_code || 'FH8888'}
                </Text>
              </View>
            </View>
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

            <TouchableOpacity
              style={styles.qrHeaderBtn}
              onPress={() => setShowJoinCodeModal(true)}
            >
              <Text style={styles.qrHeaderIcon}>✍️</Text>
              <Text style={styles.qrHeaderText}>Nhập mã nhóm</Text>
            </TouchableOpacity>
          </View>

          {/* Navigation Tabs - Chỉ giữ Thành viên và + Thêm người phụ thuộc */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'select' && styles.tabBtnActive]}
              onPress={() => setTab('select')}
            >
              <Text style={[styles.tabText, tab === 'select' && styles.tabTextActive]}>👥 Thành viên ({currentFamilyMembers.length})</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'dependent' && styles.tabBtnActive]}
              onPress={() => {
                setDisplayName('');
                setRelationship('');
                setMemberDob('');
                setTab('dependent');
              }}
            >
              <Text style={[styles.tabText, tab === 'dependent' && styles.tabTextActive]}>＋ Thêm người phụ thuộc</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content}>
            {tab === 'select' && (
              <View style={styles.section}>
                <View style={styles.listHeaderRow}>
                  <Text style={styles.sectionTitle}>Tất cả thành viên trong nhóm gia đình:</Text>
                  {loadingRoster ? <ActivityIndicator size="small" color={colors.primary} /> : null}
                </View>

                {currentFamilyMembers.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>Bạn chưa tham gia không gian gia đình nào.</Text>
                    <Button title="Tạo gia đình mới" onPress={() => setTab('create')} size="sm" style={styles.mtSm} />
                  </View>
                ) : (
                  currentFamilyMembers.map((fam) => {
                    const isSelected = activeMember?.memberId === fam.member_id;
                    const isOwner = fam.role === 'owner' || fam.display_name === 'Đào Trọng Khương' || (fam.relationship || '').includes('Chủ hộ');
                    const isDeputy = !isOwner && (fam.role === 'deputy' || fam.role === 'caregiver' || (fam.relationship || '').includes('Phó chủ'));
                    const isDependent = Boolean(fam.is_dependent) || (!isOwner && !isDeputy && (fam.relationship === 'Ông (ngoại)' || fam.relationship === 'Bà (ngoại)'));

                    // Tên hiển thị sạch sẽ theo đúng yêu cầu
                    const titleText = fam.display_name;
                    const roleBadgeLabel = isOwner
                      ? '👑 Chủ hộ'
                      : isDeputy
                        ? '🛡️ Phó chủ'
                        : isDependent
                          ? 'Người phụ thuộc'
                          : 'Thành viên';

                    const relText = isOwner
                      ? 'Ba (Chủ hộ)'
                      : (fam.relationship && fam.relationship !== 'Thành viên'
                        ? fam.relationship
                        : (isDeputy ? 'Mẹ (Phó chủ)' : 'Thành viên'));

                    return (
                      <TouchableOpacity
                        key={fam.member_id}
                        style={[
                          styles.memberCard,
                          isDependent && styles.memberCardDependent,
                          isSelected && (isDependent ? styles.memberCardDependentSelected : styles.memberCardSelected),
                        ]}
                        onPress={() => {
                          setActiveMember({
                            memberId: fam.member_id,
                            displayName: fam.display_name,
                            familyId: fam.family_id,
                            familyName: fam.family_name,
                            role: fam.role,
                            relationship: fam.relationship,
                            userId: fam.user_id,
                            dateOfBirth: fam.date_of_birth,
                          });
                          onClose();
                        }}
                        activeOpacity={0.8}
                      >
                        {/* Avatar */}
                        <View
                          style={[
                            styles.avatar,
                            isDependent && styles.avatarDependent,
                            isOwner && styles.avatarOwner,
                            isDeputy && styles.avatarDeputy,
                          ]}
                        >
                          <Text style={styles.avatarText}>
                            {isOwner ? '👑' : isDeputy ? '⭐' : isDependent ? '🛡️' : fam.display_name.charAt(0).toUpperCase()}
                          </Text>
                        </View>

                        <View style={styles.memberMeta}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text
                              style={[
                                styles.memberTitle,
                                isDependent && styles.memberTitleDependent,
                              ]}
                            >
                              {titleText}
                            </Text>

                            {isOwner && (
                              <View style={styles.badgeOwner}>
                                <Text style={styles.badgeOwnerText}>👑 Chủ hộ</Text>
                              </View>
                            )}
                            {isDeputy && (
                              <View style={styles.badgeDeputy}>
                                <Text style={styles.badgeDeputyText}>🛡️ Phó chủ</Text>
                              </View>
                            )}
                            {isDependent && (
                              <View style={styles.badgeDependentHighlight}>
                                <Text style={styles.badgeDependentHighlightText}>
                                  Người phụ thuộc
                                </Text>
                              </View>
                            )}
                            {!isOwner && !isDeputy && !isDependent && (
                              <View style={styles.badgeIndependent}>
                                <Text style={styles.badgeIndependentText}>Thành viên</Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.memberSubRow}>
                            <Text style={styles.memberSub}>
                              Mối quan hệ: <Text style={{ fontWeight: '600', color: colors.textPrimary }}>{relText}</Text>
                            </Text>

                            {(() => {
                              const ageInfo = formatAgeAndDob(fam.date_of_birth);
                              if (ageInfo) {
                                return (
                                  <View style={styles.ageBadge}>
                                    <Text style={styles.ageBadgeText}>
                                      🎂 {ageInfo.ageText} ({ageInfo.dobFormatted})
                                    </Text>
                                  </View>
                                );
                              }
                              return (
                                <TouchableOpacity
                                  onPress={(e) => {
                                    e.stopPropagation();
                                    startEditMember(fam);
                                  }}
                                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                  style={styles.addDobPill}
                                >
                                  <Text style={styles.addDobPillText}>+ Thêm ngày sinh</Text>
                                </TouchableOpacity>
                              );
                            })()}
                          </View>
                        </View>

                        {/* Nút 3 chấm tùy chọn & phân quyền thành viên */}
                        <TouchableOpacity
                          style={styles.settingsRoleBtn}
                          onPress={(e) => {
                            e.stopPropagation();
                            setSelectedMemberForRole(fam);
                          }}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                          <Text style={styles.settingsRoleBtnText}>⋮</Text>
                        </TouchableOpacity>

                        {isSelected ? <Text style={styles.checkIcon}>✓</Text> : null}
                      </TouchableOpacity>
                    );
                  })
                )}

                {/* Toàn quyền Chủ hộ & Rời nhóm gộp ở chân danh sách */}
                <View style={styles.roleActionBox}>
                  {currentUserRole === 'owner' && (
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

            {tab === 'edit' && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Chỉnh sửa thông tin thành viên</Text>
                <InputField
                  label="Tên hiển thị *"
                  placeholder="VD: Ba Văn / Bé Bo"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <View style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>
                    Chọn danh xưng chuẩn (Chuẩn hóa Relationship):
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {['Ông', 'Bà', 'Bố', 'Mẹ', 'Con', 'Cháu', 'Chắt'].map((rel) => (
                      <TouchableOpacity
                        key={rel}
                        onPress={() => setRelationship(rel)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 16,
                          backgroundColor: relationship === rel ? colors.primary : '#F3F4F6',
                          borderWidth: 1,
                          borderColor: relationship === rel ? colors.primary : '#E5E7EB',
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: relationship === rel ? '700' : '500', color: relationship === rel ? '#FFFFFF' : '#374151' }}>
                          {rel}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                <InputField
                  label="Quan hệ trong gia đình *"
                  placeholder="VD: Chủ hộ / Vợ / Con trai / Ông nội"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <InputField
                  label="Ngày sinh (YYYY-MM-DD)"
                  placeholder="VD: 1954-08-15 hoặc 2010-09-18"
                  value={memberDob}
                  onChangeText={setMemberDob}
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
                <View style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>
                    Chọn danh xưng chuẩn của bạn:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {['Ông', 'Bà', 'Bố', 'Mẹ', 'Con', 'Cháu', 'Chắt'].map((rel) => (
                      <TouchableOpacity
                        key={rel}
                        onPress={() => setRelationship(rel)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 16,
                          backgroundColor: relationship === rel ? colors.primary : '#F3F4F6',
                          borderWidth: 1,
                          borderColor: relationship === rel ? colors.primary : '#E5E7EB',
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: relationship === rel ? '700' : '500', color: relationship === rel ? '#FFFFFF' : '#374151' }}>
                          {rel}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                <InputField
                  label="Quan hệ trong gia đình"
                  placeholder="VD: Bố / Chủ hộ"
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
                <View style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>
                    Chọn quan hệ danh xưng với gia đình:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {['Ông', 'Bà', 'Bố', 'Mẹ', 'Con', 'Cháu', 'Chắt'].map((rel) => (
                      <TouchableOpacity
                        key={rel}
                        onPress={() => setRelationship(rel)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 16,
                          backgroundColor: relationship === rel ? colors.primary : '#F3F4F6',
                          borderWidth: 1,
                          borderColor: relationship === rel ? colors.primary : '#E5E7EB',
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: relationship === rel ? '700' : '500', color: relationship === rel ? '#FFFFFF' : '#374151' }}>
                          {rel}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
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
                    • Thành viên phụ thuộc (Trẻ em, Người cao tuổi) không cần tài khoản riêng.{'\n'}
                    • Bạn sẽ là Người chăm sóc chính chịu trách nhiệm quản lý sinh hiệu, lịch khám và nhắc nhở thuốc cho hồ sơ này.
                  </Text>
                </View>

                <InputField
                  label="Tên thành viên phụ thuộc *"
                  placeholder="VD: Bé Bông / Ông Nội"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <View style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>
                    Chọn danh xưng quan hệ chuẩn:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {['Ông', 'Bà', 'Bố', 'Mẹ', 'Con', 'Cháu', 'Chắt'].map((rel) => (
                      <TouchableOpacity
                        key={rel}
                        onPress={() => setRelationship(rel)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 16,
                          backgroundColor: relationship === rel ? colors.primary : '#F3F4F6',
                          borderWidth: 1,
                          borderColor: relationship === rel ? colors.primary : '#E5E7EB',
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: relationship === rel ? '700' : '500', color: relationship === rel ? '#FFFFFF' : '#374151' }}>
                          {rel}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                <InputField
                  label="Quan hệ với bạn *"
                  placeholder="VD: Con trai / Mẹ ruột"
                  value={relationship}
                  onChangeText={setRelationship}
                />
                <InputField
                  label="Ngày sinh (YYYY-MM-DD)"
                  placeholder="VD: 1954-08-15 hoặc 2012-06-01"
                  value={memberDob}
                  onChangeText={setMemberDob}
                />
                <Button title="Tạo hồ sơ phụ thuộc" onPress={handleCreateDependent} loading={loading} />
              </View>
            )}

            {tab === 'edit' && (
              <View style={styles.section}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm }}>
                  <Text style={styles.sectionTitle}>Chỉnh sửa thông tin thành viên</Text>
                  <TouchableOpacity onPress={() => setTab('select')} style={{ padding: 4 }}>
                    <Text style={{ fontSize: 13, color: colors.primary, fontWeight: '700' }}>← Quay lại danh sách</Text>
                  </TouchableOpacity>
                </View>

                <InputField
                  label="Tên hiển thị *"
                  placeholder="VD: Bé Bông / Bố"
                  value={displayName}
                  onChangeText={setDisplayName}
                />

                <View style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>
                    Chọn danh xưng quan hệ:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {['Ông', 'Bà', 'Bố', 'Mẹ', 'Con', 'Cháu', 'Chắt', 'Vợ', 'Chồng', 'Anh', 'Chị', 'Em'].map((rel) => (
                      <TouchableOpacity
                        key={rel}
                        onPress={() => setRelationship(rel)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 16,
                          backgroundColor: relationship === rel ? colors.primary : '#F3F4F6',
                          borderWidth: 1,
                          borderColor: relationship === rel ? colors.primary : '#E5E7EB',
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: relationship === rel ? '700' : '500', color: relationship === rel ? '#FFFFFF' : '#374151' }}>
                          {rel}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <InputField
                  label="Quan hệ với gia đình *"
                  placeholder="VD: Con trai / Mẹ ruột"
                  value={relationship}
                  onChangeText={setRelationship}
                />

                <InputField
                  label="Ngày sinh (YYYY-MM-DD) - Để hệ thống tính tuổi tự động"
                  placeholder="VD: 1980-05-12 hoặc 2018-09-25"
                  value={memberDob}
                  onChangeText={setMemberDob}
                />

                <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.sm }}>
                  <Button
                    title="Hủy"
                    variant="outline"
                    onPress={() => {
                      setTab('select');
                      setEditingMemberId(null);
                    }}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Lưu thông tin"
                    onPress={handleUpdateMember}
                    loading={loading}
                    style={{ flex: 2 }}
                  />
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </TouchableWithoutFeedback>
    </TouchableOpacity>

      {/* MODAL CÀI ĐẶT VAI TRÒ & PHÂN QUYỀN TRỰC TIẾP INLINE */}
      {selectedMemberForRole && (
        <Modal
          visible={Boolean(selectedMemberForRole)}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedMemberForRole(null)}
        >
          <TouchableOpacity
            style={styles.roleModalOverlay}
            activeOpacity={1}
            onPress={() => setSelectedMemberForRole(null)}
          >
            <TouchableWithoutFeedback>
              <View style={styles.roleModalSheet}>
              <View style={styles.roleModalHeader}>
                <Text style={styles.roleModalTitle}>Cài đặt vai trò & Phân quyền</Text>
                <TouchableOpacity onPress={() => setSelectedMemberForRole(null)}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.roleModalMemberInfo}>
                <Text style={styles.roleModalMemberName}>
                  {selectedMemberForRole.display_name}
                </Text>
                <Text style={styles.roleModalCurrentRole}>
                  Vai trò hiện tại: {selectedMemberForRole.role === 'owner' ? '👑 Chủ hộ' : selectedMemberForRole.role === 'deputy' ? '⭐ Phó chủ hộ' : selectedMemberForRole.is_dependent ? '🛡️ Thành viên phụ thuộc' : '👤 Thành viên'}
                </Text>
                {selectedMemberForRole.is_dependent ? (
                  <Text style={styles.roleModalCaregiverText}>
                    Chăm sóc chính: {selectedMemberForRole.manager_name || 'Chủ hộ'}
                  </Text>
                ) : null}
              </View>

              <View style={styles.roleOptionsList}>
                {/* Chỉ Chủ hộ mới có thể phân quyền cấp bậc */}
                {currentUserRole === 'owner' && selectedMemberForRole.role !== 'owner' && (
                  <>
                    <TouchableOpacity
                      style={styles.roleActionBtn}
                      onPress={() => {
                        const targetId = selectedMemberForRole.member_id;
                        const newRole = selectedMemberForRole.role === 'deputy' ? 'member' : 'deputy';
                        setSelectedMemberForRole(null);
                        handleAssignRole(targetId, newRole);
                      }}
                    >
                      <Text style={styles.roleActionBtnIcon}>
                        {selectedMemberForRole.role === 'deputy' ? '👤' : '⭐'}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.roleActionBtnTitle}>
                          {selectedMemberForRole.role === 'deputy'
                            ? 'Chuyển về Thành viên thường'
                            : 'Chỉ định làm Phó chủ hộ (Quản trị viên)'}
                        </Text>
                        <Text style={styles.roleActionBtnDesc}>
                          {selectedMemberForRole.role === 'deputy'
                            ? 'Thu hồi quyền quản lý và phân quyền thành viên'
                            : 'Được quyền quản lý thành viên và xem hồ sơ y tế'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.roleActionBtn}
                      onPress={() => {
                        const targetId = selectedMemberForRole.member_id;
                        const targetName = selectedMemberForRole.display_name;
                        setSelectedMemberForRole(null);
                        handleTransferOwner(targetId, targetName);
                      }}
                    >
                      <Text style={styles.roleActionBtnIcon}>👑</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.roleActionBtnTitle}>Chuyển giao quyền Chủ hộ</Text>
                        <Text style={styles.roleActionBtnDesc}>
                          Trao toàn quyền quản lý tối cao nhóm gia đình
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </>
                )}

                {/* Đổi người chăm sóc chính cho thành viên phụ thuộc */}
                {selectedMemberForRole.is_dependent && (
                  <TouchableOpacity
                    style={styles.roleActionBtn}
                    onPress={() => {
                      const target = selectedMemberForRole;
                      setSelectedMemberForRole(null);
                      setTransferDependentTarget(target);
                    }}
                  >
                    <Text style={styles.roleActionBtnIcon}>🤝</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.roleActionBtnTitle}>Đổi người chăm sóc chính</Text>
                      <Text style={styles.roleActionBtnDesc}>
                        Chuyển quyền quản lý và chăm sóc cho 1 thành viên độc lập khác
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}

                {/* Sửa thông tin hiển thị */}
                <TouchableOpacity
                  style={styles.roleActionBtn}
                  onPress={() => {
                    const target = selectedMemberForRole;
                    setSelectedMemberForRole(null);
                    startEditMember(target);
                  }}
                >
                  <Text style={styles.roleActionBtnIcon}>✏️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.roleActionBtnTitle}>Chỉnh sửa tên & mối quan hệ</Text>
                    <Text style={styles.roleActionBtnDesc}>
                      Cập nhật danh xưng và quan hệ gia đình
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Xóa thành viên (Chủ hộ, Phó chủ hộ hoặc người quản lý trực tiếp) */}
                {(currentUserRole === 'owner' || currentUserRole === 'deputy' || selectedMemberForRole.managed_by === user?.id || selectedMemberForRole.managed_by === selfMember?.member_id) && selectedMemberForRole.role !== 'owner' && (
                  <TouchableOpacity
                    style={[styles.roleActionBtn, styles.roleActionBtnDanger]}
                    onPress={() => {
                      const targetId = selectedMemberForRole.member_id;
                      const targetName = selectedMemberForRole.display_name;
                      setSelectedMemberForRole(null);
                      handleRemoveMember(targetId, targetName);
                    }}
                  >
                    <Text style={styles.roleActionBtnIcon}>🗑️</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.roleActionBtnTitle, { color: colors.error }]}>
                        Xóa khỏi không gian gia đình
                      </Text>
                      <Text style={styles.roleActionBtnDesc}>
                        Loại bỏ hồ sơ thành viên này ra khỏi nhóm gia đình
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>

              <Button
                title="Đóng"
                variant="outline"
                onPress={() => setSelectedMemberForRole(null)}
                style={{ marginTop: spacing.md }}
              />
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    )}

    {/* MODAL CHỌN NGƯỜI CHĂM SÓC CHÍNH MỚI */}
    {transferDependentTarget && (
      <Modal
        visible={Boolean(transferDependentTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setTransferDependentTarget(null)}
      >
        <TouchableOpacity
          style={styles.roleModalOverlay}
          activeOpacity={1}
          onPress={() => setTransferDependentTarget(null)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.roleModalSheet}>
              <View style={styles.roleModalHeader}>
                <Text style={styles.roleModalTitle}>Chọn người chăm sóc chính mới</Text>
                <TouchableOpacity onPress={() => setTransferDependentTarget(null)}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={{ ...typography.caption, color: colors.textSecondary, marginBottom: spacing.sm }}>
                Đang chuyển quyền chăm sóc cho thành viên: <Text style={{ fontWeight: '700', color: colors.textPrimary }}>{transferDependentTarget.display_name}</Text>
              </Text>

              <ScrollView style={{ maxHeight: 300, marginBottom: spacing.md }}>
                {currentFamilyMembers
                  .filter((m) => !m.is_dependent)
                  .map((m) => {
                    const isCurrentManager = m.user_id === transferDependentTarget.managed_by || m.member_id === transferDependentTarget.managed_by;
                    return (
                      <TouchableOpacity
                        key={m.member_id}
                        style={[
                          styles.roleActionBtn,
                          { marginBottom: spacing.xs },
                          isCurrentManager && { borderColor: colors.primary, backgroundColor: colors.primaryLight + '20' }
                        ]}
                        disabled={isCurrentManager}
                        onPress={() => {
                          Alert.alert(
                            'Xác nhận chuyển quyền',
                            `Bạn có chắc chắn muốn chuyển quyền chăm sóc "${transferDependentTarget.display_name}" cho ${m.display_name}?`,
                            [
                              { text: 'Hủy', style: 'cancel' },
                              {
                                text: 'Chuyển giao',
                                onPress: () => handleTransferDependentManager(m),
                              }
                            ]
                          );
                        }}
                      >
                        <Text style={styles.roleActionBtnIcon}>{m.role === 'owner' ? '👑' : m.role === 'deputy' ? '⭐' : '👤'}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.roleActionBtnTitle}>
                            {m.display_name} {isCurrentManager ? '(Đang chăm sóc)' : ''}
                          </Text>
                          <Text style={styles.roleActionBtnDesc}>
                            {m.role === 'owner' ? 'Chủ hộ' : m.role === 'deputy' ? 'Phó chủ hộ' : 'Thành viên'} • {m.relationship || 'Thành viên'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
              </ScrollView>

              <Button
                title="Hủy"
                variant="outline"
                onPress={() => setTransferDependentTarget(null)}
              />
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    )}

      {/* Modal Nhập Mã Nhóm Tham Gia */}
      <Modal visible={showJoinCodeModal} transparent animationType="fade" onRequestClose={() => { setShowJoinCodeModal(false); setJoinCodeInput(''); }}>
        <TouchableOpacity
          style={styles.roleModalOverlay}
          activeOpacity={1}
          onPress={() => {
            setShowJoinCodeModal(false);
            setJoinCodeInput('');
          }}
        >
          <TouchableWithoutFeedback>
            <View style={styles.joinDialogContainer}>
              <Text style={styles.joinDialogTitle}>✍️ Nhập Mã Nhóm Gia Đình</Text>
              <Text style={styles.joinDialogDesc}>
                Nhập mã nhóm (6 ký tự) được Chủ hộ hoặc Phó chủ hộ cung cấp để gửi yêu cầu gia nhập:
              </Text>
              <InputField
                label="Mã mời gia đình (*)"
                placeholder="Ví dụ: FH8888"
                value={joinCodeInput}
                onChangeText={(t) => setJoinCodeInput(t.toUpperCase())}
                autoCapitalize="characters"
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <Button
                  title="Hủy"
                  variant="outline"
                  style={{ flex: 1 }}
                  onPress={() => {
                    setShowJoinCodeModal(false);
                    setJoinCodeInput('');
                  }}
                />
                <Button
                  title="Gia nhập"
                  style={{ flex: 1 }}
                  loading={loading}
                  onPress={async () => {
                    if (!joinCodeInput.trim()) {
                      Alert.alert('Lỗi', 'Vui lòng nhập mã mời gia đình.');
                      return;
                    }
                    await handleJoinFamily(joinCodeInput.trim());
                    setShowJoinCodeModal(false);
                    setJoinCodeInput('');
                  }}
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <QRCodeModal
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        inviteCode={families.find((f) => f.family_id === activeMember?.familyId)?.invite_code || 'FH8888'}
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
    fontSize: 11,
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
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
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
  // Nổi bật cho Thành viên phụ thuộc
  memberCardDependent: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
    borderWidth: 1.8,
  },
  memberCardDependentSelected: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
    borderWidth: 2,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarOwner: {
    backgroundColor: '#f59e0b',
  },
  avatarDeputy: {
    backgroundColor: '#0284c7',
  },
  avatarDependent: {
    backgroundColor: '#F59E0B',
    borderWidth: 2,
    borderColor: '#D97706',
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
    fontSize: 14,
  },
  memberTitleDependent: {
    color: '#92400E',
    fontWeight: '800',
  },
  caregiverInfoText: {
    fontSize: 11,
    color: '#B45309',
    marginTop: 2,
  },
  memberSub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  codeText: {
    ...typography.caption,
    color: colors.primary,
    fontSize: 11,
    marginTop: 1,
  },
  checkIcon: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
  settingsRoleBtn: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.xs,
  },
  settingsRoleBtnText: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textSecondary,
    marginTop: -3,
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
  badgeDeputy: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeDeputyText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0369a1',
  },
  badgeDependentHighlight: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeDependentHighlightText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  badgeIndependent: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeIndependentText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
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
  // Role Setting Modal
  roleModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  roleModalSheet: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    width: '100%',
    maxWidth: 400,
  },
  roleModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  roleModalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  roleModalMemberInfo: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  roleModalMemberName: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  roleModalCurrentRole: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  roleModalCaregiverText: {
    ...typography.caption,
    color: '#B45309',
    fontWeight: '700',
    marginTop: 4,
  },
  roleOptionsList: {
    gap: spacing.xs,
  },
  roleActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm + 2,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  roleActionBtnDanger: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  roleActionBtnIcon: {
    fontSize: 20,
  },
  roleActionBtnTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  roleActionBtnDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  groupBanner: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  groupBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  groupIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupIconText: {
    fontSize: 20,
  },
  groupBannerLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#166534',
    textTransform: 'uppercase',
  },
  groupBannerTitle: {
    ...typography.h3,
    color: '#14532D',
    marginTop: 1,
  },
  groupCodeBadge: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: borderRadius.md,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  groupCodeLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#166534',
  },
  groupCodeValue: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 1,
  },
  joinDialogContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    width: '100%',
    maxWidth: 380,
  },
  joinDialogTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: 6,
  },
  joinDialogDesc: {
    ...typography.bodyRegular,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  memberSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  ageBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  ageBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
  },
  addDobPill: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  addDobPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
  },
});
