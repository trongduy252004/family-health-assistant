import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from 'react';
import { MyFamilyItem } from '../types';
import { familyService } from '../api/family.service';
import { useAuth } from './AuthContext';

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

  const refreshFamilies = useCallback(async () => {
    if (!isAuthenticated) {
      setFamilies([]);
      setActiveMember(null);
      return;
    }

    setIsLoading(true);
    try {
      const list = await familyService.getMyFamilies();
      const sortedList = [...list].sort((a, b) => {
        const roleOrder = (r?: string) => (r === 'owner' ? 1 : r === 'deputy' ? 2 : 3);
        return roleOrder(a.role) - roleOrder(b.role);
      });
      setFamilies(sortedList);

      if (sortedList.length > 0) {
        const userChanged = user?.id && lastUserIdRef.current !== user.id;
        if (user?.id) {
          lastUserIdRef.current = user.id;
        }

        const selfMatch = user?.id
          ? sortedList.find(
              (f) =>
                (f as any).user_id === user.id ||
                (user.fullName && f.display_name?.toLowerCase().includes(user.fullName.toLowerCase())) ||
                (user.full_name && f.display_name?.toLowerCase().includes(user.full_name.toLowerCase()))
            )
          : undefined;

        if (!activeMember || userChanged) {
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
          const matched = sortedList.find((f) => f.member_id === activeMember.memberId);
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
  }, [isAuthenticated, user?.id, user?.fullName, user?.full_name, activeMember]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshFamilies();
    } else {
      lastUserIdRef.current = undefined;
      setFamilies([]);
      setActiveMember(null);
    }
  }, [isAuthenticated, user?.id]);

  const selfMember = useMemo(() => {
    if (!user?.id || families.length === 0) return null;
    const currentFamId = activeMember?.familyId || families[0]?.family_id;
    return (
      families.find(
        (f) =>
          f.family_id === currentFamId &&
          ((f as any).user_id === user.id ||
            (user.fullName && f.display_name?.toLowerCase().includes(user.fullName.toLowerCase())) ||
            (user.full_name && f.display_name?.toLowerCase().includes(user.full_name.toLowerCase())))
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
