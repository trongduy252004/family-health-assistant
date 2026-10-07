import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { MyFamilyItem, FamilyMember } from '../types';
import { familyService } from '../api/family.service';
import { useAuth } from './AuthContext';

interface ActiveMemberInfo {
  memberId: string;
  displayName: string;
  familyId: string;
  familyName: string;
  role: string;
  relationship?: string;
}

interface FamilyContextType {
  families: MyFamilyItem[];
  activeMember: ActiveMemberInfo | null;
  isLoading: boolean;
  refreshFamilies: () => Promise<void>;
  setActiveMember: (member: ActiveMemberInfo | null) => void;
}

const FamilyContext = createContext<FamilyContextType | undefined>(undefined);

export const FamilyProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated } = useAuth();
  const [families, setFamilies] = useState<MyFamilyItem[]>([]);
  const [activeMember, setActiveMember] = useState<ActiveMemberInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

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
        const aIsOwner = a.role === 'owner';
        const bIsOwner = b.role === 'owner';
        if (aIsOwner && !bIsOwner) return -1;
        if (!aIsOwner && bIsOwner) return 1;
        return 0;
      });
      setFamilies(sortedList);

      // Nếu chưa chọn active member, tự động chọn chủ tài khoản (thành viên đầu tiên)
      if (sortedList.length > 0) {
        if (!activeMember) {
          const first = sortedList[0];
          setActiveMember({
            memberId: first.member_id,
            displayName: first.display_name,
            familyId: first.family_id,
            familyName: first.family_name,
            role: first.role,
            relationship: first.relationship,
          });
        } else {
          // Cập nhật lại thông tin mới nhất nếu thành viên hiện tại vẫn còn trong danh sách
          const matched = sortedList.find((f) => f.member_id === activeMember.memberId);
          if (matched) {
            setActiveMember({
              memberId: matched.member_id,
              displayName: matched.display_name,
              familyId: matched.family_id,
              familyName: matched.family_name,
              role: matched.role,
              relationship: matched.relationship,
            });
          } else if (sortedList.length > 0) {
            const first = sortedList[0];
            setActiveMember({
              memberId: first.member_id,
              displayName: first.display_name,
              familyId: first.family_id,
              familyName: first.family_name,
              role: first.role,
              relationship: first.relationship,
            });
          } else {
            setActiveMember(null);
          }
        }
      } else {
        setActiveMember(null);
      }
    } catch (error) {
      console.warn('Lỗi lấy danh sách gia đình:', error);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, activeMember]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshFamilies();
    } else {
      setFamilies([]);
      setActiveMember(null);
    }
  }, [isAuthenticated]);

  return (
    <FamilyContext.Provider
      value={{
        families,
        activeMember,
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
