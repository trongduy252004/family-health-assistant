import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from 'react';
import { MyFamilyItem } from '../types';
import { familyService } from '../api/family.service';
import { useAuth } from './AuthContext';
import { sendNewMemberNotification } from '../utils/notifications';

export interface ActiveMemberInfo {
  memberId: string;
  displayName: string;
  familyId: string;
  familyName: string;
  role: string;
  relationship?: string;
  userId?: string | null;
  dateOfBirth?: string | null;
}

interface FamilyContextType {
  families: MyFamilyItem[];
  activeMember: ActiveMemberInfo | null;
  selfMember: MyFamilyItem | null;
  currentUserRole: 'owner' | 'deputy' | 'member';
  isLoading: boolean;
  refreshFamilies: () => Promise<void>;
  setActiveMember: (member: ActiveMemberInfo | null) => void;
}

const FamilyContext = createContext<FamilyContextType | undefined>(undefined);

export const FamilyProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, user } = useAuth();
  const [families, setFamilies] = useState<MyFamilyItem[]>([]);
  const [activeMember, setActiveMember] = useState<ActiveMemberInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const lastUserIdRef = useRef<string | undefined>(undefined);
  const activeMemberRef = useRef<ActiveMemberInfo | null>(activeMember);
  const knownMemberIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef<boolean>(true);

  useEffect(() => {
    activeMemberRef.current = activeMember;
  }, [activeMember]);

  const refreshFamilies = useCallback(async () => {
    if (!isAuthenticated) {
      setFamilies([]);
      setActiveMember(null);
      return;
    }

    // Chỉ hiển thị loading ở lần đầu tải để không làm giật màn hình khi sync ngầm
    setFamilies((prev) => {
      if (prev.length === 0) setIsLoading(true);
      return prev;
    });

    try {
      const list = await familyService.getMyFamilies();
      const sortedList = [...list].sort((a, b) => {
        const roleOrder = (r?: string) => (r === 'owner' ? 1 : r === 'deputy' ? 2 : 3);
        return roleOrder(a.role) - roleOrder(b.role);
      });

      // Phát hiện thành viên mới tham gia nhóm theo thời gian thực
      if (!isInitialLoadRef.current && knownMemberIdsRef.current.size > 0) {
        const brandNewMembers = sortedList.filter(
          (m) => !knownMemberIdsRef.current.has(m.member_id) && m.user_id !== user?.id
        );
        if (brandNewMembers.length > 0) {
          brandNewMembers.forEach((newMem) => {
            sendNewMemberNotification({
              title: '👋 Thành viên mới gia nhập gia đình',
              body: `${newMem.display_name} (${newMem.relationship || newMem.role}) vừa tham gia nhóm gia đình của bạn!`,
              data: { memberId: newMem.member_id, familyId: newMem.family_id },
            });
          });
        }
      }
      knownMemberIdsRef.current = new Set(sortedList.map((m) => m.member_id));
      isInitialLoadRef.current = false;

      setFamilies(sortedList);

      if (sortedList.length > 0) {
        const userChanged = user?.id && lastUserIdRef.current !== user.id;
        if (user?.id) {
          lastUserIdRef.current = user.id;
        }

        const selfMatch = user?.id
          ? sortedList.find(
              (f) => f && String((f as any).user_id || '').toLowerCase() === String(user.id).toLowerCase()
            ) ||
            sortedList.find(
              (f) =>
                f &&
                ((user.fullName && f.display_name?.trim().toLowerCase() === user.fullName?.trim().toLowerCase()) ||
                  (user.full_name && f.display_name?.trim().toLowerCase() === user.full_name?.trim().toLowerCase()))
            )
          : undefined;

        const currentActive = activeMemberRef.current;
        if (!currentActive || userChanged) {
          const target = selfMatch || sortedList[0];
          setActiveMember({
            memberId: target.member_id,
            displayName: target.display_name,
            familyId: target.family_id,
            familyName: target.family_name,
            role: target.role,
            relationship: target.relationship,
            userId: (target as any).user_id,
            dateOfBirth: (target as any).date_of_birth,
          });
        } else {
          const matched = sortedList.find((f) => f.member_id === currentActive.memberId);
          const fallback = selfMatch || sortedList[0];
          const chosen = matched || fallback;
          setActiveMember({
            memberId: chosen.member_id,
            displayName: chosen.display_name,
            familyId: chosen.family_id,
            familyName: chosen.family_name,
            role: chosen.role,
            relationship: chosen.relationship,
            userId: (chosen as any).user_id,
            dateOfBirth: (chosen as any).date_of_birth,
          });
        }
      } else {
        setActiveMember(null);
      }
    } catch (error) {
      console.warn('Lỗi lấy danh sách gia đình:', error);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.id, user?.fullName, user?.full_name]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshFamilies();
      // Đồng bộ thời gian thực mỗi 5 giây
      const pollTimer = setInterval(() => {
        refreshFamilies();
      }, 5000);
      return () => clearInterval(pollTimer);
    } else {
      lastUserIdRef.current = undefined;
      isInitialLoadRef.current = true;
      knownMemberIdsRef.current.clear();
      setFamilies([]);
      setActiveMember(null);
    }
  }, [isAuthenticated, user?.id, refreshFamilies]);

  const selfMember = useMemo(() => {
    if (!user?.id || families.length === 0) return null;
    const currentFamId = activeMember?.familyId || families[0]?.family_id;
    return (
      families.find(
        (f) =>
          f &&
          f.family_id === currentFamId &&
          (String((f as any).user_id || '').toLowerCase() === String(user.id).toLowerCase() ||
            (user.fullName && f.display_name?.trim().toLowerCase() === user.fullName?.trim().toLowerCase()) ||
            (user.full_name && f.display_name?.trim().toLowerCase() === user.full_name?.trim().toLowerCase()))
      ) || null
    );
  }, [families, activeMember?.familyId, user?.id, user?.fullName, user?.full_name]);

  const currentUserRole: 'owner' | 'deputy' | 'member' = useMemo(() => {
    const rawRole = selfMember?.role || 'member';
    if (rawRole === 'owner' || rawRole === 'deputy') return rawRole;
    return 'member';
  }, [selfMember]);

  return (
    <FamilyContext.Provider
      value={{
        families,
        activeMember,
        selfMember,
        currentUserRole,
        isLoading,
        refreshFamilies,
        setActiveMember,
      }}
    >
      {children}
    </FamilyContext.Provider>
  );
};

export const useFamily = (): FamilyContextType => {
  const context = useContext(FamilyContext);
  if (!context) {
    throw new Error('useFamily phải được sử dụng bên trong FamilyProvider');
  }
  return context;
};
