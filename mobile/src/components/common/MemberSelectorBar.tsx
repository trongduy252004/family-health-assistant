import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { formatAgeAndDob } from '../../utils/datetime';

interface MemberSelectorBarProps {
  onAddPress?: () => void;
  style?: ViewStyle;
}

export const MemberSelectorBar: React.FC<MemberSelectorBarProps> = ({ onAddPress, style }) => {
  const { families, activeMember, setActiveMember } = useFamily();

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

  const getRoleIcon = (role?: string, relationship?: string, isDependent?: boolean) => {
    if (isDependent) return '🛡️';
    const rel = (relationship || '').toLowerCase();
    if (rel.includes('bố') || rel.includes('cha') || rel.includes('ba')) return '👴';
    if (rel.includes('mẹ') || rel.includes('má')) return '👵';
    if (rel.includes('con') || rel.includes('bé')) return '👶';
    if (rel.includes('vợ')) return '👩';
    if (rel.includes('chồng')) return '👨';
    if (role === 'owner') return '👑';
    return '👤';
  };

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
          const managerName = m.manager_name || 'Chủ hộ';

          // Tên hiển thị sạch sẽ theo đúng yêu cầu
          const displayNameText = m.display_name;
          const ageInfo = formatAgeAndDob(m.date_of_birth);

          const roleOrRel = m.role === 'owner'
            ? 'Chủ hộ'
            : (m.relationship && m.relationship !== 'Thành viên'
              ? m.relationship
              : (m.role === 'deputy' ? 'Mẹ (Phó chủ)' : 'Thành viên'));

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
                });
              }}
            >
              <View
                style={[
                  styles.avatarWrapper,
                  isDependent
                    ? styles.avatarWrapperDependent
                    : isSelected
                      ? styles.avatarWrapperSelected
                      : styles.avatarWrapperDefault,
                ]}
              >
                <Text style={styles.avatarIcon}>
                  {getRoleIcon(m.role, m.relationship, isDependent)}
                </Text>
                {isSelected ? (
                  <View style={[styles.checkBadge, isDependent && styles.checkBadgeDependent]}>
                    <Text style={styles.checkText}>✓</Text>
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
                </View>

                <View style={styles.subRow}>
                  {isDependent ? (
                    <View style={styles.dependentTag}>
                      <Text style={styles.dependentTagText}>Phụ thuộc</Text>
                    </View>
                  ) : null}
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
  },
  avatarWrapperDefault: {
    backgroundColor: colors.surface,
  },
  avatarWrapperSelected: {
    backgroundColor: colors.surface,
  },
  avatarWrapperDependent: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  avatarIcon: {
    fontSize: 16,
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
