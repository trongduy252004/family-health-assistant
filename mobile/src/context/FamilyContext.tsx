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
      setFamilies(list);

      // Nếu chưa chọn active member, tự động chọn thành viên đầu tiên trong danh sách gia đình
      if (list.length > 0 && !activeMember) {
        const first = list[0];
        setActiveMember({
          memberId: first.member_id,
          displayName: first.display_name,
          familyId: first.family_id,
          familyName: first.family_name,
          role: first.role,
          relationship: first.relationship,
        });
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
