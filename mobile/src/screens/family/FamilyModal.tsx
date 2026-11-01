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
  Image,
  Share,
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
import { getStandardQRCodeUrl } from '../../utils/qrcode';

interface FamilyModalProps {
  visible: boolean;
  onClose: () => void;
}

export const FamilyModal: React.FC<FamilyModalProps> = ({ visible, onClose }) => {
  const { user } = useAuth();
  const { families, activeMember, selfMember, currentUserRole, setActiveMember, refreshFamilies } = useFamily();
  const [tab, setTab] = useState<'select' | 'qr' | 'join' | 'dependent' | 'create' | 'edit'>('select');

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
  const [showTransferSuccessorModal, setShowTransferSuccessorModal] = useState(false);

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
    if (visible) {
      const isActualFamily = Boolean(
        activeMember?.familyId &&
        families &&
        families.length > 0 &&
        families.some((f) => Boolean(f.family_id))
      );
      if (!isActualFamily) {
        setTab('join');
      } else {
        fetchRoster();
        setTab('select');
      }
    }
  }, [visible, activeMember?.familyId, families]);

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
    const target = currentFamilyMembers.find((m) => m.member_id === targetMemberId);
    if (target?.is_dependent) {
      Alert.alert('Không thể phân quyền', 'Thành viên phụ thuộc không thể đảm nhận chức vụ Chủ hộ hay Phó chủ hộ.');
      return;
    }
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
    const target = currentFamilyMembers.find((m) => m.member_id === targetMemberId);
    if (target?.is_dependent) {
      Alert.alert('Không thể chuyển giao', 'Thành viên phụ thuộc không thể đảm nhận chức vụ Chủ hộ.');
      return;
    }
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
        invite_code: families.find((f) => f.family_id === activeMember.familyId)?.invite_code || '',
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

  const hasFamily = Boolean(
    activeMember?.familyId &&
    families &&
    families.length > 0 &&
    families.some((f) => Boolean(f.family_id))
  );
  const currentInviteCode = families.find((f) => f.family_id === activeMember?.familyId)?.invite_code || '';
  const currentFamilyName = activeMember?.familyName || '';

  // Danh sách các thành viên hợp lệ có thể kế nhiệm chức Chủ hộ (Độc lập, có tài khoản riêng, không phải người phụ thuộc)
  const eligibleSuccessors = React.useMemo(() => {
    return currentFamilyMembers.filter(
      (m) => m.member_id !== activeMember?.memberId && !m.is_dependent
    );
  }, [currentFamilyMembers, activeMember?.memberId]);

  const handleDissolveFamily = async () => {
    if (!activeMember?.familyId) return;
    const isSoleMember = eligibleSuccessors.length === 0;

    Alert.alert(
      'Giải tán nhóm gia đình',
      isSoleMember
        ? `Bạn là thành viên duy nhất. Khi giải tán, nhóm gia đình "${currentFamilyName}" sẽ bị xóa hoàn toàn khỏi hệ thống. Toàn bộ dữ liệu cá nhân của bạn vẫn được bảo toàn nguyên vẹn.`
        : `CẢNH BÁO: Bạn đang là Chủ hộ. Việc giải tán sẽ hủy toàn bộ nhóm gia đình "${currentFamilyName}" đối với TẤT CẢ các thành viên. Toàn bộ dữ liệu cá nhân của từng thành viên vẫn được bảo toàn nguyên vẹn trên hệ thống.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: isSoleMember ? 'Xác nhận xóa nhóm' : 'Giải tán ngay',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              const res = await familyService.dissolveFamily(activeMember.familyId!);
              Alert.alert('Thành công', res.message || 'Đã giải tán nhóm gia đình thành công. Dữ liệu cá nhân của bạn được bảo toàn.');
              setActiveMember(null);
              await refreshFamilies();
              onClose();
            } catch (e: any) {
              Alert.alert('Lỗi', e?.response?.data?.message || 'Chỉ Chủ hộ mới có quyền giải tán gia đình.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const executeTransferAndLeave = async (successor: any) => {
    if (!activeMember?.familyId) return;
    setLoading(true);
    try {
      const res = await familyService.leaveFamily(activeMember.familyId, successor.member_id);
      Alert.alert(
        'Thành công',
        res.message || `Đã chuyển giao quyền Chủ hộ cho "${successor.display_name}" và rời khỏi nhóm gia đình thành công. Dữ liệu cá nhân của bạn được bảo toàn.`
      );
      setShowTransferSuccessorModal(false);
      setActiveMember(null);
      await refreshFamilies();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể hoàn tất chuyển quyền và rời nhóm.');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveFamily = async () => {
    if (!activeMember?.familyId || !activeMember?.memberId) return;

    const isCurrentOwner = currentUserRole === 'owner' || activeMember.role === 'owner';

    // 1. Nếu KHÔNG PHẢI là Chủ hộ (Thành viên hoặc Phó chủ hộ) -> Rời nhóm thông thường
    if (!isCurrentOwner) {
      Alert.alert(
        'Rời khỏi gia đình',
        `Bạn có chắc chắn muốn rời khỏi nhóm gia đình "${currentFamilyName}"? Toàn bộ dữ liệu cá nhân của bạn vẫn được bảo toàn nguyên vẹn trên hệ thống.`,
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Rời nhóm',
            style: 'destructive',
            onPress: async () => {
              setLoading(true);
              try {
                const res = await familyService.leaveFamily(activeMember.familyId!);
                Alert.alert('Thành công', res.message || 'Đã rời khỏi nhóm gia đình thành công. Dữ liệu cá nhân của bạn được bảo toàn.');
                setActiveMember(null);
                await refreshFamilies();
                onClose();
              } catch (e: any) {
                Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể rời gia đình.');
              } finally {
                setLoading(false);
              }
            },
          },
        ]
      );
      return;
    }

    // 2. Nếu LÀ CHỦ HỘ:
    // Trường hợp 2A: Nhóm chỉ còn 1 mình Chủ hộ -> Tự động xóa/hủy nhóm hoàn toàn
    if (eligibleSuccessors.length === 0) {
      Alert.alert(
        'Rời nhóm & Hủy nhóm gia đình',
        `Bạn là thành viên duy nhất trong nhóm gia đình "${currentFamilyName}". Khi bạn rời nhóm, nhóm gia đình này sẽ TỰ ĐỘNG BỊ HỦY HOÀN TOÀN.\n\nToàn bộ dữ liệu cá nhân của bạn vẫn được bảo toàn nguyên vẹn trên hệ thống.`,
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Xác nhận rời & Hủy nhóm',
            style: 'destructive',
            onPress: async () => {
              setLoading(true);
              try {
                const res = await familyService.leaveFamily(activeMember.familyId!);
                Alert.alert('Thành công', res.message || 'Đã rời và giải tán nhóm gia đình thành công. Dữ liệu của bạn được bảo toàn.');
                setActiveMember(null);
                await refreshFamilies();
                onClose();
              } catch (e: any) {
                Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể rời nhóm.');
              } finally {
                setLoading(false);
              }
            },
          },
        ]
      );
      return;
    }

    // Trường hợp 2B: Nhóm còn thành viên khác -> Mở Modal phân quyền (Hỗ trợ Tự động phân quyền ưu tiên Phó nhóm -> Thành viên, hoặc chọn thủ công)
    setShowTransferSuccessorModal(true);
  };

  const handleCopyInviteCode = (code: string) => {
    if (!code) return;
    Alert.alert('Đã sao chép', `Đã sao chép mã mời: ${code}`);
  };

  const handleShareInviteCode = async (famName: string, code: string) => {
    if (!code) return;
    try {
      await Share.share({
        message: `Tham gia nhóm gia đình "${famName}" trên Family Health Assistant với mã mời: ${code}`,
        title: 'Mã mời gia đình',
      });
    } catch (e) {
      console.warn('Lỗi chia sẻ mã:', e);
    }
  };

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

            {/* THÔNG TIN NHÓM GIA ĐÌNH HOẶC THÔNG BÁO CHƯA CÓ NHÓM */}
            {hasFamily ? (
              <View style={styles.groupBanner}>
                <View style={styles.groupBannerRow}>
                  <View style={styles.groupIconCircle}>
                    <Text style={styles.groupIconText}>🏠</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupBannerLabel}>Nhóm gia đình hiện tại:</Text>
                    <Text style={styles.groupBannerTitle}>
                      {currentFamilyName || 'Gia đình của tôi'}
                    </Text>
                  </View>
                  {currentInviteCode ? (
                    <View style={styles.groupCodeBadge}>
                      <Text style={styles.groupCodeLabel}>MÃ NHÓM</Text>
                      <Text style={styles.groupCodeValue}>
                        {currentInviteCode}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : (
              <View style={styles.unjoinedBanner}>
                <View style={styles.unjoinedIconCircle}>
                  <Text style={styles.unjoinedIconText}>👥</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.unjoinedBannerTitle}>Chưa có nhóm gia đình</Text>
                  <Text style={styles.unjoinedBannerSub}>
                    Bạn có thể tạo nhóm mới hoặc nhập mã mời / quét QR để vào nhóm người thân.
                  </Text>
                </View>
              </View>
            )}

            {/* THANH CHỨC NĂNG: Khi chưa có nhóm -> CHỈ HIỆN 2 CHỨC NĂNG (Tham gia nhóm / Tạo nhóm mới) */}
            {!hasFamily ? (
              <View style={styles.tabRowTwo}>
                <TouchableOpacity
                  style={[styles.tabBtnTwo, tab === 'join' && styles.tabBtnActive]}
                  onPress={() => {
                    setInviteCode('');
                    setDisplayName(user?.fullName || user?.full_name || '');
                    setRelationship('');
                    setTab('join');
                  }}
                >
                  <Text style={[styles.tabTextTwo, tab === 'join' && styles.tabTextActive]}>
                    📲 Tham gia nhóm
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.tabBtnTwo, tab === 'create' && styles.tabBtnActive]}
                  onPress={() => {
                    setFamilyName('');
                    setDisplayName(user?.fullName || user?.full_name || '');
                    setRelationship('');
                    setTab('create');
                  }}
                >
                  <Text style={[styles.tabTextTwo, tab === 'create' && styles.tabTextActive]}>
                    ➕ Tạo nhóm mới
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.tabBarWrapper}>
                <View style={styles.tabRowThree}>
                  <TouchableOpacity
                    style={[styles.tabBtnThree, tab === 'select' && styles.tabBtnActive]}
                    onPress={() => setTab('select')}
                  >
                    <Text style={[styles.tabTextThree, tab === 'select' && styles.tabTextActive]}>
                      👥 Thành viên ({currentFamilyMembers.length})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.tabBtnThree, tab === 'qr' && styles.tabBtnActive]}
                    onPress={() => setTab('qr')}
                  >
                    <Text style={[styles.tabTextThree, tab === 'qr' && styles.tabTextActive]}>
                      📱 Mã QR nhóm
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.tabBtnThree, tab === 'dependent' && styles.tabBtnActive]}
                    onPress={() => {
                      setDisplayName('');
                      setRelationship('');
                      setMemberDob('');
                      setTab('dependent');
                    }}
                  >
                    <Text style={[styles.tabTextThree, tab === 'dependent' && styles.tabTextActive]}>
                      👶 Người phụ thuộc
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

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
                      const isOwner = fam.role === 'owner' || (fam.relationship || '').includes('Chủ hộ');
                      const isDeputy = !isOwner && (fam.role === 'deputy' || fam.role === 'caregiver' || (fam.relationship || '').includes('Phó chủ'));
                      const isDependent = Boolean(fam.is_dependent);

                      // Tên hiển thị sạch sẽ theo đúng yêu cầu
                      const titleText = fam.display_name;
                      const roleBadgeLabel = isOwner
                        ? 'Chủ hộ'
                        : isDeputy
                          ? 'Phó chủ'
                          : isDependent
                            ? 'Phụ thuộc'
                            : 'Thành viên';

                      const relText = fam.relationship || (isOwner ? 'Chủ hộ' : isDeputy ? 'Phó chủ' : 'Thành viên');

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
                              {fam.display_name ? fam.display_name.trim().charAt(0).toUpperCase() : '?'}
                            </Text>
                          </View>

                          <View style={styles.memberMeta}>
                            <View style={styles.memberNameRow}>
                              <Text
                                style={[
                                  styles.memberTitle,
                                  isDependent && styles.memberTitleDependent,
                                ]}
                                numberOfLines={1}
                              >
                                {titleText}
                              </Text>

                              {isOwner && (
                                <View style={styles.badgeOwner}>
                                  <Text style={styles.badgeOwnerText}>Chủ hộ</Text>
                                </View>
                              )}
                              {isDeputy && (
                                <View style={styles.badgeDeputy}>
                                  <Text style={styles.badgeDeputyText}>Phó chủ</Text>
                                </View>
                              )}
                              {isDependent && (
                                <View style={styles.badgeDependentHighlight}>
                                  <Text style={styles.badgeDependentHighlightText}>
                                    Phụ thuộc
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
                        </TouchableOpacity>
                      );
                    })
                  )}

                  {/* Thao tác Rời nhóm / Giải tán nhóm ở chân danh sách */}
                  <View style={styles.roleActionBox}>
                    {currentUserRole === 'owner' ? (
                      eligibleSuccessors.length === 0 ? (
                        // Chủ hộ là thành viên độc lập duy nhất -> Chỉ hiển thị DUY NHẤT nút Giải tán nhóm
                        <View style={{ width: '100%' }}>
                          <Button
                            title="Giải tán nhóm gia đình"
                            variant="outline"
                            onPress={handleDissolveFamily}
                            style={{ borderColor: colors.error }}
                            textStyle={{ color: colors.error }}
                          />
                          <Text style={styles.controlDesc}>
                            Bạn là thành viên duy nhất. Giải tán nhóm sẽ xóa hoàn toàn không gian gia đình này.
                          </Text>
                        </View>
                      ) : (
                        // Chủ hộ nhóm có nhiều người -> Cho phép Rời nhóm (bàn giao quyền) hoặc Giải tán nhóm
                        <View style={{ width: '100%', gap: spacing.xs }}>
                          <Button
                            title="Rời khỏi gia đình này"
                            variant="outline"
                            onPress={handleLeaveFamily}
                          />
                          <View style={{ marginTop: spacing.xs }}>
                            <Button
                              title="Giải tán nhóm gia đình"
                              variant="outline"
                              onPress={handleDissolveFamily}
                              style={{ borderColor: colors.error }}
                              textStyle={{ color: colors.error }}
                            />
                            <Text style={styles.controlDesc}>
                              Toàn quyền Chủ hộ: Hủy và giải tán nhóm gia đình đối với tất cả thành viên.
                            </Text>
                          </View>
                        </View>
                      )
                    ) : (
                      // Thành viên thường hoặc Phó chủ hộ -> Chỉ có nút Rời khỏi gia đình
                      <Button
                        title="Rời khỏi gia đình này"
                        variant="outline"
                        onPress={handleLeaveFamily}
                      />
                    )}
                  </View>
                </View>
              )}

              {/* 2. TAB: MÃ QR NHÓM */}
              {tab === 'qr' && (
                <View style={styles.section}>
                  <View style={styles.qrTabCard}>
                    <View style={styles.familyBadge}>
                      <Text style={styles.familyBadgeText}>🏠 {currentFamilyName}</Text>
                    </View>

                    <Text style={styles.qrTabTitle}>Mã QR Tham Gia Nhóm</Text>
                    <Text style={styles.qrTabSub}>
                      Mở ứng dụng Family Health Assistant trên máy khác và quét mã QR này để vào nhóm gia đình.
                    </Text>

                    <View style={styles.qrWrapper}>
                      <Image
                        source={{ uri: getStandardQRCodeUrl(currentInviteCode, 240) }}
                        style={styles.qrImage}
                        resizeMode="contain"
                      />
                      <View style={[styles.cornerBox, styles.cornerTL]} />
                      <View style={[styles.cornerBox, styles.cornerTR]} />
                      <View style={[styles.cornerBox, styles.cornerBL]} />
                      <View style={[styles.cornerBox, styles.cornerBR]} />
                    </View>

                    <View style={styles.codeContainer}>
                      <View style={styles.codeTextBox}>
                        <Text style={styles.codeTextLabel}>MÃ MỜI GIA ĐÌNH</Text>
                        <Text style={styles.codeNumberText}>{currentInviteCode}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.copyBtn}
                        onPress={() => handleCopyInviteCode(currentInviteCode)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.copyBtnText}>Sao chép</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.qrActionsRow}>
                      <Button
                        title="📤 Chia sẻ mã mời"
                        onPress={() => handleShareInviteCode(currentFamilyName, currentInviteCode)}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </View>
                </View>
              )}

              {/* TAB: THAM GIA NHÓM (Chỉ hiển thị khi chưa có nhóm gia đình) */}
              {!hasFamily && tab === 'join' && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Tham gia nhóm gia đình</Text>
                  <Text style={styles.helperText}>
                    Quét mã QR từ màn hình người thân hoặc nhập mã mời để gửi yêu cầu gia nhập nhóm:
                  </Text>

                  {/* Quét mã QR lớn trực tiếp */}
                  <TouchableOpacity
                    style={styles.scanQrBigBtn}
                    onPress={() => setCameraScannerVisible(true)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.scanQrBigIconCircle}>
                      <Text style={styles.scanQrBigIcon}>📷</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.scanQrBigTitle}>Quét mã QR bằng Camera</Text>
                      <Text style={styles.scanQrBigSub}>
                        Tự động quét và gia nhập nhanh nhóm gia đình không cần nhập mã
                      </Text>
                    </View>
                    <Text style={{ fontSize: 18, color: colors.primary, fontWeight: '700' }}>→</Text>
                  </TouchableOpacity>

                  <View style={styles.orDividerRow}>
                    <View style={styles.orDividerLine} />
                    <Text style={styles.orDividerText}>HOẶC NHẬP MÃ THỦ CÔNG</Text>
                    <View style={styles.orDividerLine} />
                  </View>

                  <InputField
                    label="Mã mời gia đình *"
                    placeholder="VD: FH8888"
                    value={inviteCode}
                    onChangeText={(t) => setInviteCode(t.toUpperCase())}
                    autoCapitalize="characters"
                  />
                  <InputField
                    label="Tên hiển thị của bạn *"
                    placeholder="VD: Mẹ Mây / Bố Tuấn"
                    value={displayName}
                    onChangeText={setDisplayName}
                  />
                  <View style={{ marginBottom: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>
                      Chọn quan hệ danh xưng với gia đình:
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {['Ông', 'Bà', 'Bố', 'Mẹ', 'Con', 'Cháu', 'Chắt', 'Vợ', 'Chồng'].map((rel) => (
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
                    placeholder="VD: Mẹ / Con gái / Vợ"
                    value={relationship}
                    onChangeText={setRelationship}
                  />
                  <Button title="Gia nhập nhóm ngay" onPress={() => handleJoinFamily()} loading={loading} />

                  <View style={styles.createFamilyHintBox}>
                    <Text style={styles.createFamilyHintText}>Bạn muốn tạo nhóm gia đình? </Text>
                    <TouchableOpacity onPress={() => setTab('create')}>
                      <Text style={styles.createFamilyHintLink}>Tạo không gian gia đình mới</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* TAB: TẠO KHÔNG GIAN GIA ĐÌNH MỚI (Chỉ hiển thị khi chưa có nhóm) */}
              {!hasFamily && tab === 'create' && (
                <View style={styles.section}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm }}>
                    <Text style={styles.sectionTitle}>Tạo không gian gia đình mới</Text>
                  </View>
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
                            borderColor: relationship === rel ? colors.primary : '#E5E7EB',
                            borderWidth: 1,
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

                  <View style={styles.createFamilyHintBox}>
                    <Text style={styles.createFamilyHintText}>Đã có mã mời từ người thân? </Text>
                    <TouchableOpacity onPress={() => setTab('join')}>
                      <Text style={styles.createFamilyHintLink}>Tham gia nhóm có sẵn</Text>
                    </TouchableOpacity>
                  </View>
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
                    Vai trò hiện tại: {selectedMemberForRole.role === 'owner' ? 'Chủ hộ' : selectedMemberForRole.role === 'deputy' ? 'Phó chủ hộ' : selectedMemberForRole.is_dependent ? 'Thành viên phụ thuộc' : 'Thành viên'}
                  </Text>
                  {selectedMemberForRole.is_dependent ? (
                    <Text style={styles.roleModalCaregiverText}>
                      Chăm sóc chính: {selectedMemberForRole.manager_name || 'Chủ hộ'}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.roleOptionsList}>
                  {/* Thành viên phụ thuộc KHÔNG thể được chuyển chức năng Chủ hộ hay Phó chủ hộ */}
                  {selectedMemberForRole.is_dependent && (
                    <View style={styles.dependentNoticeBox}>
                      <Text style={styles.dependentNoticeText}>
                        🛡️ Thành viên phụ thuộc không thể chuyển chức vụ Chủ hộ hay Phó chủ hộ.
                      </Text>
                    </View>
                  )}

                  {/* Chỉ Chủ hộ mới có thể phân quyền cấp bậc và chỉ áp dụng cho thành viên độc lập (không áp dụng cho người phụ thuộc) */}
                  {currentUserRole === 'owner' && selectedMemberForRole.role !== 'owner' && !selectedMemberForRole.is_dependent && (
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
                              : 'Chỉ định làm Phó chủ hộ'}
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

      {/* MODAL CHỌN NGƯỜI KẾ NHIỆM CHỦ HỘ TRƯỚC KHI RỜI NHÓM */}
      {showTransferSuccessorModal && (
        <Modal
          visible={showTransferSuccessorModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowTransferSuccessorModal(false)}
        >
          <TouchableOpacity
            style={styles.roleModalOverlay}
            activeOpacity={1}
            onPress={() => setShowTransferSuccessorModal(false)}
          >
            <TouchableWithoutFeedback>
              <View style={styles.roleModalSheet}>
                <View style={styles.roleModalHeader}>
                  <Text style={styles.roleModalTitle}>Chọn Chủ hộ mới để rời nhóm</Text>
                  <TouchableOpacity onPress={() => setShowTransferSuccessorModal(false)}>
                    <Text style={styles.closeText}>✕</Text>
                  </TouchableOpacity>
                </View>

                <Text style={{ ...typography.caption, color: colors.textSecondary, marginBottom: spacing.md }}>
                  Bạn có thể để hệ thống tự động phân quyền theo thứ tự ưu tiên hoặc chỉ định đích danh thành viên:
                </Text>

                {/* TÙY CHỌN 1: TỰ ĐỘNG PHÂN QUYỀN THEO THỨ TỰ ƯU TIÊN */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: '#EFF6FF',
                    borderColor: colors.primary,
                    borderWidth: 1.5,
                    borderRadius: borderRadius.md,
                    padding: spacing.sm + 2,
                    marginBottom: spacing.sm,
                  }}
                  onPress={() => {
                    Alert.alert(
                      'Tự động phân quyền & Rời nhóm',
                      'Hệ thống sẽ tự động chuyển quyền Chủ hộ theo thứ tự ưu tiên:\n1. Phó chủ hộ (nếu có)\n2. Thành viên tham gia sớm nhất\n\nToàn bộ dữ liệu cá nhân của bạn vẫn được bảo toàn nguyên vẹn.',
                      [
                        { text: 'Hủy', style: 'cancel' },
                        {
                          text: 'Đồng ý & Rời nhóm',
                          style: 'destructive',
                          onPress: async () => {
                            if (!activeMember?.familyId) return;
                            setLoading(true);
                            try {
                              const res = await familyService.leaveFamily(activeMember.familyId);
                              Alert.alert('Thành công', res.message || 'Hệ thống đã tự động chuyển quyền Chủ hộ và bạn đã rời nhóm thành công.');
                              setShowTransferSuccessorModal(false);
                              setActiveMember(null);
                              await refreshFamilies();
                              onClose();
                            } catch (e: any) {
                              Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể rời nhóm.');
                            } finally {
                              setLoading(false);
                            }
                          },
                        },
                      ]
                    );
                  }}
                >
                  <Text style={{ fontSize: 22, marginRight: spacing.sm }}>⚡</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: colors.primary }}>
                      Tự động phân quyền & Rời nhóm
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                      Hệ thống tự động chọn: Phó chủ hộ ➔ Thành viên
                    </Text>
                  </View>
                  <Text style={{ fontSize: 16, color: colors.primary, fontWeight: '700' }}>→</Text>
                </TouchableOpacity>

                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: spacing.xs }}>
                  <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                  <Text style={{ fontSize: 11, color: colors.textSecondary, marginHorizontal: 8 }}>
                    HOẶC CHỈ ĐỊNH ĐÍCH DANH THÀNH VIÊN
                  </Text>
                  <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                </View>

                <ScrollView style={{ maxHeight: 260, marginBottom: spacing.md, marginTop: spacing.xs }}>
                  {eligibleSuccessors
                    .sort((a, b) => (a.role === 'deputy' ? -1 : b.role === 'deputy' ? 1 : 0))
                    .map((m) => (
                      <TouchableOpacity
                        key={m.member_id}
                        style={[styles.roleActionBtn, { marginBottom: spacing.xs }]}
                        onPress={() => {
                          Alert.alert(
                            'Xác nhận chuyển giao & Rời nhóm',
                            `Chuyển quyền Chủ hộ cho "${m.display_name}" và rời khỏi nhóm ngay lập tức?`,
                            [
                              { text: 'Hủy', style: 'cancel' },
                              {
                                text: 'Đồng ý & Rời nhóm',
                                style: 'destructive',
                                onPress: () => executeTransferAndLeave(m),
                              },
                            ]
                          );
                        }}
                      >
                        <Text style={styles.roleActionBtnIcon}>
                          {m.role === 'deputy' ? '⭐' : '👤'}
                        </Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.roleActionBtnTitle}>
                            {m.display_name} {m.role === 'deputy' ? '(Phó chủ)' : ''}
                          </Text>
                          <Text style={styles.roleActionBtnDesc}>
                            {m.role === 'deputy' ? 'Phó chủ hộ' : 'Thành viên'} • {m.relationship || 'Thành viên'}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 16, color: colors.primary, fontWeight: '700' }}>→</Text>
                      </TouchableOpacity>
                    ))}
                </ScrollView>

                <Button
                  title="Hủy"
                  variant="outline"
                  onPress={() => setShowTransferSuccessorModal(false)}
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
        inviteCode={families.find((f) => f.family_id === activeMember?.familyId)?.invite_code || ''}
        familyName={activeMember?.familyName}
        onOpenScanner={() => setCameraScannerVisible(true)}
      />

      <CameraScannerModal
        visible={cameraScannerVisible}
        onClose={() => setCameraScannerVisible(false)}
        onCodeScanned={async (code) => {
          setCameraScannerVisible(false);
          const nameToUse = displayName.trim() || user?.fullName || user?.full_name || 'Thành viên';
          setDisplayName(nameToUse);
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
  tabBarWrapper: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: borderRadius.md,
    padding: 3,
    marginBottom: spacing.md,
  },
  tabScrollContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabBtn: {
    paddingVertical: spacing.xs + 3,
    paddingHorizontal: 12,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  tabBtnActive: {
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  tabText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  // QR Tab & Join Tab Styles
  qrTabCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  familyBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: spacing.xs,
  },
  familyBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  qrTabTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: 4,
    marginBottom: 2,
  },
  qrTabSub: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  qrWrapper: {
    width: 200,
    height: 200,
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrImage: {
    width: 180,
    height: 180,
  },
  cornerBox: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderColor: colors.primary,
  },
  cornerTL: {
    top: 4,
    left: 4,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 4,
  },
  cornerTR: {
    top: 4,
    right: 4,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 4,
  },
  cornerBL: {
    bottom: 4,
    left: 4,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 4,
  },
  cornerBR: {
    bottom: 4,
    right: 4,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 4,
  },
  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    width: '100%',
    marginBottom: spacing.md,
  },
  codeTextBox: {
    flex: 1,
  },
  codeTextLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  codeNumberText: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 2,
  },
  copyBtn: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: borderRadius.sm,
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  qrActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
  },
  scanQrBigBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight + '25',
    borderWidth: 1.5,
    borderColor: colors.primary + '50',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: 12,
  },
  scanQrBigIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanQrBigIcon: {
    fontSize: 22,
  },
  scanQrBigTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scanQrBigSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  orDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.sm,
    gap: 8,
  },
  orDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  orDividerText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 1,
  },
  createFamilyHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    flexWrap: 'wrap',
  },
  createFamilyHintText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  createFamilyHintLink: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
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
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memberTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    fontSize: 14,
    flexShrink: 1,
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
    flexShrink: 0,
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
    flexShrink: 0,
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
    flexShrink: 0,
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
    flexShrink: 0,
  },
  badgeIndependentText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  dependentNoticeBox: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    marginBottom: spacing.xs,
  },
  dependentNoticeText: {
    ...typography.caption,
    color: '#92400E',
    fontWeight: '700',
    fontSize: 12,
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
  controlDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 4,
    textAlign: 'center',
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
  tabRowTwo: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: borderRadius.md,
    padding: 3,
    marginBottom: spacing.md,
    gap: 4,
  },
  tabBtnTwo: {
    flex: 1,
    paddingVertical: spacing.xs + 3,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  tabTextTwo: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  tabRowThree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabBtnThree: {
    flex: 1,
    paddingVertical: spacing.xs + 3,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderRadius: borderRadius.sm,
  },
  tabTextThree: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  unjoinedBanner: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  unjoinedIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unjoinedIconText: {
    fontSize: 20,
  },
  unjoinedBannerTitle: {
    ...typography.h3,
    color: '#92400E',
    fontSize: 15,
  },
  unjoinedBannerSub: {
    ...typography.caption,
    color: '#B45309',
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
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
