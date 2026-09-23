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
      return 0;
    });
  }, [families]);

  if (!sortedFamilies || sortedFamilies.length === 0) {
    return null;
  }

  const getRoleIcon = (role?: string, relationship?: string) => {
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
          const initial = m.display_name ? m.display_name.charAt(0).toUpperCase() : 'U';

          return (
            <TouchableOpacity
              key={m.member_id}
              activeOpacity={0.8}
              style={[
                styles.memberChip,
                isSelected ? styles.memberChipSelected : styles.memberChipDefault,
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
                  isSelected ? styles.avatarWrapperSelected : styles.avatarWrapperDefault,
                ]}
              >
                <Text style={styles.avatarIcon}>{getRoleIcon(m.role, m.relationship)}</Text>
                {isSelected ? (
                  <View style={styles.checkBadge}>
                    <Text style={styles.checkText}>✓</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.nameCol}>
                <Text
                  style={[
                    styles.displayName,
                    isSelected ? styles.displayNameSelected : styles.displayNameDefault,
                  ]}
                  numberOfLines={1}
                >
                  {m.display_name}
                </Text>
                <Text
                  style={[
                    styles.relationshipText,
                    isSelected ? styles.relationshipTextSelected : styles.relationshipTextDefault,
                  ]}
                  numberOfLines={1}
                >
                  {m.relationship || (m.role === 'owner' ? 'Chủ hộ' : 'Thành viên')}
                </Text>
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
  checkText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: 'bold',
    lineHeight: 11,
  },
  nameCol: {
    marginLeft: 8,
    maxWidth: 95,
  },
  displayName: {
    ...typography.caption,
    fontWeight: '600',
  },
  displayNameDefault: {
    color: colors.textPrimary,
  },
  displayNameSelected: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  relationshipText: {
    fontSize: 10,
    marginTop: -1,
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
