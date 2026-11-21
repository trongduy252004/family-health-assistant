import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ViewStyle,
  Image,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { formatAgeAndDob } from '../../utils/datetime';

import { AppIcon } from './AppIcon';
interface MemberSelectorBarProps {
  onAddPress?: () => void;
  style?: ViewStyle;
}

export const MemberSelectorBar: React.FC<MemberSelectorBarProps> = ({ onAddPress, style }) => {
  const { families, activeMember, setActiveMember, canOperateMember } = useFamily();

  const sortedFamilies = React.useMemo(() => {
    if (!families) return [];
    return [...families].sort((a, b) => {
      const aIsOwner = a.role === 'owner';
      const bIsOwner = b.role === 'owner';
      if (aIsOwner && !bIsOwner) return -1;
      if (!aIsOwner && bIsOwner) return 1;
      // Thành viên phụ thuộc ưu tiên hiển thị cạnh người quản lý
      return 0;
    });
  }, [families]);

  if (!sortedFamilies || sortedFamilies.length === 0) {
    return null;
  }

  return (
    <View style={[styles.container, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {sortedFamilies.map((m) => {
          const isSelected = activeMember?.memberId === m.member_id;
          const isDependent = m.is_dependent;
          const isReadOnly = !canOperateMember(m);
          const managerName = m.manager_name || 'Trưởng nhóm';

          // Tên hiển thị sạch sẽ theo đúng yêu cầu
          const displayNameText = m.display_name;
          const ageInfo = formatAgeAndDob(m.date_of_birth);
          const avatarUri = (m as any).avatar_url || (m as any).avatarUrl || (m as any).avatar;
          const initialLetter = (displayNameText || '?').trim().charAt(0).toUpperCase();

          let roleOrRel = m.role === 'owner'
            ? (m.relationship || 'Trưởng nhóm')
            : (m.relationship && m.relationship !== 'Thành viên'
              ? m.relationship
              : (m.role === 'deputy' ? 'Phó nhóm' : 'Thành viên'));
          if (roleOrRel === 'Chủ hộ') roleOrRel = 'Trưởng nhóm';
          if (roleOrRel === 'Phó chủ' || roleOrRel === 'Phó chủ hộ') roleOrRel = 'Phó nhóm';

          return (
            <TouchableOpacity
              key={m.member_id}
              activeOpacity={0.8}
              style={[
                styles.memberChip,
                isDependent
                  ? isSelected
                    ? styles.memberChipDependentSelected
                    : styles.memberChipDependent
                  : isSelected
                    ? styles.memberChipSelected
                    : styles.memberChipDefault,
                shadows.soft,
              ]}
              onPress={() => {
                setActiveMember({
                  memberId: m.member_id,
                  displayName: m.display_name,
                  familyId: m.family_id,
                  familyName: m.family_name,
                  role: m.role,
                  relationship: m.relationship,
                  userId: (m as any).user_id,
                  dateOfBirth: (m as any).date_of_birth,
                  isDependent: m.is_dependent,
                  managedBy: m.managed_by,
                  managerIds: m.manager_ids || m.managerIds,
                });
              }}
            >
              <View
                style={[
                  styles.avatarWrapper,
                  isDependent
                    ? isSelected
                      ? styles.avatarWrapperDependentSelected
                      : styles.avatarWrapperDependent
                    : isSelected
                      ? styles.avatarWrapperSelected
                      : styles.avatarWrapperDefault,
                ]}
              >
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
                ) : (
                  <Text
                    style={[
                      styles.avatarInitial,
                      isDependent
                        ? isSelected
                          ? styles.avatarInitialDependentSelected
                          : styles.avatarInitialDependent
                        : isSelected
                          ? styles.avatarInitialSelected
                          : styles.avatarInitialDefault,
                    ]}
                  >
                    {initialLetter}
                  </Text>
                )}
                {isSelected ? (
                  <View style={[styles.checkBadge, isDependent && styles.checkBadgeDependent]}>
                    <AppIcon color="#FFFFFF" name="check" style={styles.checkText} />
                  </View>
                ) : null}
              </View>

              <View style={styles.nameCol}>
                <View style={styles.nameRow}>
                  <Text
                    style={[
                      styles.displayName,
                      isDependent
                        ? isSelected
                          ? styles.displayNameDependentSelected
                          : styles.displayNameDependent
                        : isSelected
                          ? styles.displayNameSelected
                          : styles.displayNameDefault,
                    ]}
                    numberOfLines={1}
                  >
                    {displayNameText}
                  </Text>
                  {isDependent ? (
                    <View style={styles.dependentTag}>
                      <Text style={styles.dependentTagText}>Phụ thuộc</Text>
                    </View>
                  ) : isReadOnly ? (
                    <View style={styles.readOnlyTag}>
                      <Text style={styles.readOnlyTagText}>Chỉ xem</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.subRow}>
                  <Text
                    style={[
                      styles.relationshipText,
                      isSelected ? styles.relationshipTextSelected : styles.relationshipTextDefault,
                    ]}
                    numberOfLines={1}
                  >
                    {roleOrRel}{ageInfo ? ` • ${ageInfo.ageText}` : ''}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}

        {onAddPress ? (
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.addMemberBtn}
            onPress={onAddPress}
          >
            <View style={styles.addIconCircle}>
              <Text style={styles.addIconText}>+</Text>
            </View>
            <Text style={styles.addLabel}>Thêm</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  scrollContainer: {
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: borderRadius.full,
    marginRight: spacing.sm,
    borderWidth: 1.5,
  },
  memberChipDefault: {
    backgroundColor: colors.surfaceSecondary,
    borderColor: colors.border,
  },
  memberChipSelected: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  // Visual nổi bật đặc biệt cho Thành viên phụ thuộc
  memberChipDependent: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
    borderWidth: 1.8,
  },
  memberChipDependentSelected: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
    borderWidth: 2,
  },
  avatarWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  avatarWrapperDefault: {
    backgroundColor: '#E0E7FF',
  },
  avatarWrapperSelected: {
    backgroundColor: colors.primary,
  },
  avatarWrapperDependent: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  avatarWrapperDependentSelected: {
    backgroundColor: '#F59E0B',
    borderWidth: 1.5,
    borderColor: '#D97706',
  },
  avatarInitial: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  avatarInitialDefault: {
    color: '#3730A3',
  },
  avatarInitialSelected: {
    color: '#FFFFFF',
  },
  avatarInitialDependent: {
    color: '#92400E',
  },
  avatarInitialDependentSelected: {
    color: '#FFFFFF',
  },
  avatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  checkBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: colors.primary,
    width: 13,
    height: 13,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBadgeDependent: {
    backgroundColor: '#D97706',
  },
  checkText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: 'bold',
    lineHeight: 11,
  },
  nameCol: {
    marginLeft: 8,
    maxWidth: 220,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  displayName: {
    ...typography.caption,
    fontWeight: '600',
    fontSize: 12,
  },
  displayNameDefault: {
    color: colors.textPrimary,
  },
  displayNameSelected: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  displayNameDependent: {
    color: '#92400E',
    fontWeight: '700',
  },
  displayNameDependentSelected: {
    color: '#78350F',
    fontWeight: '800',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  dependentTag: {
    backgroundColor: '#FDE68A',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  dependentTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#92400E',
  },
  readOnlyTag: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    marginLeft: 4,
    borderWidth: 0.5,
    borderColor: '#D1D5DB',
  },
  readOnlyTagText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#6B7280',
  },
  relationshipText: {
    fontSize: 10,
  },
  relationshipTextDefault: {
    color: colors.textSecondary,
  },
  relationshipTextSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  addMemberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  addIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIconText: {
    color: colors.primaryDark,
    fontSize: 16,
    fontWeight: 'bold',
    lineHeight: 18,
  },
  addLabel: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
    marginLeft: 6,
  },
});
