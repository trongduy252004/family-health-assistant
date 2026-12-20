import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from 'react';
import { FamilyMember } from '../types';
import { familyService } from '../api/family.service';
import { useAuth } from './AuthContext';
import { sendNewMemberNotification } from '../utils/notifications';

export interface FamilyGroupSummary {
  familyId: string;
  familyName: string;
  inviteCode?: string | null;
  role: 'owner' | 'deputy' | 'member';
  memberCount: number;
}

interface FamilyContextType {
  families: FamilyMember[];
  allMembers: FamilyMember[];
  familyGroups: FamilyGroupSummary[];
  activeFamilyId: string | null;
  activeMember: FamilyMember | null;
  selfMember: FamilyMember | null;
  currentUserRole: 'owner' | 'deputy' | 'member';
  canOperateMember: (target?: FamilyMember | string | null) => boolean;
  canOperateActiveMember: boolean;
  isLoading: boolean;
  refreshFamilies: (preferredFamilyId?: string | null) => Promise<void>;
  selectFamily: (familyId: string) => void;
  setActiveMember: (member: FamilyMember | null) => void;
}

const FamilyContext = createContext<FamilyContextType | undefined>(undefined);

export const FamilyProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, user } = useAuth();
  const [allMembers, setAllMembers] = useState<FamilyMember[]>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string | null>(null);
  const [activeMember, setActiveMemberState] = useState<FamilyMember | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const lastUserIdRef = useRef<string | undefined>(undefined);
  const activeMemberRef = useRef<FamilyMember | null>(activeMember);
  const activeFamilyIdRef = useRef<string | null>(activeFamilyId);
  const knownMemberIdsRef = useRef<Set<string>>(new Set());
  const knownFamilyIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef<boolean>(true);

  useEffect(() => {
    activeMemberRef.current = activeMember;
  }, [activeMember]);

  useEffect(() => {
    activeFamilyIdRef.current = activeFamilyId;
  }, [activeFamilyId]);

  const setActiveMember = useCallback((member: FamilyMember | null) => {
    setActiveMemberState(member);
    if (member?.familyId) {
      setActiveFamilyId(member.familyId);
    }
  }, []);

  const familyGroups = useMemo<FamilyGroupSummary[]>(() => {
    const map = new Map<string, FamilyGroupSummary>();
    const uid = String(user?.id || '').toLowerCase();
    for (const m of allMembers) {
      if (!m?.familyId) continue;
      const existing = map.get(m.familyId);
      const isMe = Boolean(uid && m.userId && String(m.userId).toLowerCase() === uid);
      const myRole: 'owner' | 'deputy' | 'member' =
        m.role === 'owner' || m.role === 'deputy' ? m.role : 'member';
      if (!existing) {
        map.set(m.familyId, {
          familyId: m.familyId,
          familyName: m.familyName || 'Gia đình',
          inviteCode: m.inviteCode ?? null,
          role: isMe ? myRole : 'member',
          memberCount: 1,
        });
      } else {
        existing.memberCount += 1;
        if (isMe) existing.role = myRole;
        if (!existing.inviteCode && m.inviteCode) existing.inviteCode = m.inviteCode;
      }
    }
    return Array.from(map.values());
  }, [allMembers, user?.id]);

  // Danh sách thành viên thuộc nhóm gia đình đang chọn (giữ tương thích 100% với mọi màn hình)
  const families = useMemo(() => {
    if (allMembers.length === 0) return [];
    if (!activeFamilyId) {
      const personal = allMembers.filter((m) => !m.familyId);
      return personal.length > 0 ? personal : allMembers;
    }
    const scoped = allMembers.filter((m) => m.familyId === activeFamilyId);
    return scoped.length > 0 ? scoped : allMembers;
  }, [allMembers, activeFamilyId]);

  const selectFamily = useCallback(
    (familyId: string) => {
      setActiveFamilyId(familyId);
      const groupMembers = allMembers.filter((m) => m.familyId === familyId);
      if (groupMembers.length > 0) {
        const uid = String(user?.id || '').toLowerCase();
        const selfInGroup =
          groupMembers.find((m) => uid && m.userId && String(m.userId).toLowerCase() === uid) ||
          groupMembers[0];
        setActiveMemberState(selfInGroup);
      }
    },
    [allMembers, user?.id]
  );

  const refreshFamilies = useCallback(async (preferredFamilyId?: string | null) => {
    if (!isAuthenticated) {
      setAllMembers([]);
      setActiveFamilyId(null);
      setActiveMemberState(null);
      return;
    }

    // Chỉ hiển thị loading ở lần đầu tải để không làm giật màn hình khi sync ngầm
    setAllMembers((prev) => {
      if (prev.length === 0) setIsLoading(true);
      return prev;
    });

    try {
      const list = await familyService.getMyFamilies();
      const sortedList = [...list].sort((a, b) => {
        const roleOrder = (r?: string) => (r === 'owner' ? 1 : r === 'deputy' ? 2 : 3);
        return roleOrder(a.role) - roleOrder(b.role);
      });

      const distinctFamilyIds = Array.from(
        new Set(sortedList.map((m) => m.familyId).filter(Boolean) as string[])
      );

      // Phát hiện nhóm mới hoặc thành viên mới tham gia theo thời gian thực
      if (!isInitialLoadRef.current) {
        const addedFamilyIds = distinctFamilyIds.filter((fid) => !knownFamilyIdsRef.current.has(fid));
        if (addedFamilyIds.length > 0) {
          const newFamId = addedFamilyIds[0];
          const newFamMembers = sortedList.filter((m) => m.familyId === newFamId);
          const newFamName = newFamMembers[0]?.familyName || 'Gia đình';
          const selfInNew = newFamMembers.find(
            (f) => String(f.userId || '').toLowerCase() === String(user?.id || '').toLowerCase()
          );
          sendNewMemberNotification({
            title: selfInNew?.role === 'owner' ? '🎉 Đã tạo nhóm gia đình' : '🎉 Tham gia nhóm gia đình thành công',
            body:
              selfInNew?.role === 'owner'
                ? `Bạn đã tạo nhóm "${newFamName}" và là Trưởng nhóm.`
                : `Bạn đã tham gia thành công vào nhóm "${newFamName}" với vai trò ${selfInNew?.relationship || 'Thành viên'}!`,
            data: { familyId: newFamId },
          });
        } else if (knownMemberIdsRef.current.size > 0) {
          const brandNewMembers = sortedList.filter(
            (m) => !knownMemberIdsRef.current.has(m.id) && m.userId !== user?.id
          );
          brandNewMembers.forEach((newMem) => {
            sendNewMemberNotification({
              title: newMem.isDependent ? '👋 Đã thêm hồ sơ phụ thuộc' : '👋 Thành viên mới gia nhập gia đình',
              body: newMem.isDependent
                ? `Đã thêm hồ sơ ${newMem.displayName}${newMem.relationship ? ` (${newMem.relationship})` : ''} vào nhóm "${newMem.familyName || 'gia đình'}".`
                : `${newMem.displayName} (${newMem.relationship || 'Thành viên'}) vừa tham gia nhóm "${newMem.familyName || 'gia đình'}"!`,
              data: { memberId: newMem.id, familyId: newMem.familyId },
            });
          });
        }
      }
      knownFamilyIdsRef.current = new Set(distinctFamilyIds);
      knownMemberIdsRef.current = new Set(sortedList.map((m) => m.id));
      isInitialLoadRef.current = false;

      setAllMembers(sortedList);

      if (sortedList.length > 0) {
        const userChanged = user?.id && lastUserIdRef.current !== user.id;
        if (user?.id) {
          lastUserIdRef.current = user.id;
        }

        // Xác định nhóm đang chọn (ưu tiên preferredFamilyId -> nhóm hiện tại nếu vẫn còn -> nhóm đầu tiên)
        let targetFamId: string | null = null;
        if (preferredFamilyId && distinctFamilyIds.includes(preferredFamilyId)) {
          targetFamId = preferredFamilyId;
        } else if (!userChanged && activeFamilyIdRef.current && distinctFamilyIds.includes(activeFamilyIdRef.current)) {
          targetFamId = activeFamilyIdRef.current;
        } else {
          targetFamId = distinctFamilyIds[0] || null;
        }
        setActiveFamilyId(targetFamId);

        const groupMembers = targetFamId
          ? sortedList.filter((m) => m.familyId === targetFamId)
          : sortedList;

        const selfMatch = user?.id
          ? groupMembers.find(
              (f) => f && String(f.userId || '').toLowerCase() === String(user.id).toLowerCase()
            ) ||
            groupMembers.find(
              (f) =>
                f &&
                Boolean(user.fullName) &&
                f.displayName?.trim().toLowerCase() === user.fullName?.trim().toLowerCase()
            )
          : undefined;

        const currentActive = activeMemberRef.current;
        const switchedFamily = Boolean(preferredFamilyId && currentActive?.familyId !== targetFamId);
        if (!currentActive || userChanged || switchedFamily) {
          const target = selfMatch || groupMembers[0];
          setActiveMemberState(target);
        } else {
          const matched = groupMembers.find((f) => f.id === currentActive.id);
          const fallback = selfMatch || groupMembers[0];
          const chosen = matched || fallback;
          const unchanged = JSON.stringify(currentActive) === JSON.stringify(chosen);
          if (!unchanged) {
            setActiveMemberState(chosen);
          }
        }
      } else {
        setActiveFamilyId(null);
        setActiveMemberState(null);
      }
    } catch (error) {
      console.warn('Lỗi lấy danh sách gia đình:', error);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user?.id, user?.fullName]);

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
      knownFamilyIdsRef.current.clear();
      setAllMembers([]);
      setActiveFamilyId(null);
      setActiveMemberState(null);
    }
  }, [isAuthenticated, user?.id, refreshFamilies]);

  const selfMember = useMemo(() => {
    if (!user?.id || families.length === 0) return null;
    if (families.length === 1 && !families[0].familyId) {
      return families[0];
    }
    const currentFamId = activeMember?.familyId || families[0]?.familyId || null;
    return (
      families.find(
        (f) =>
          f &&
          (f.familyId || null) === currentFamId &&
          (String(f.userId || '').toLowerCase() === String(user.id).toLowerCase() ||
            (!f.isDependent &&
              !f.userId &&
              ((user.fullName && f.displayName?.trim().toLowerCase() === user.fullName?.trim().toLowerCase()) ||
                (user.fullName && f.displayName?.trim().toLowerCase() === user.fullName?.trim().toLowerCase()))))
      ) || null
    );
  }, [families, activeMember?.familyId, user?.id, user?.fullName, user?.fullName]);

  const currentUserRole: 'owner' | 'deputy' | 'member' = useMemo(() => {
    const rawRole = selfMember?.role || 'member';
    if (rawRole === 'owner' || rawRole === 'deputy') return rawRole;
    return 'member';
  }, [selfMember]);

  const canOperateMember = useCallback(
    (target?: FamilyMember | string | null): boolean => {
      // Nếu người dùng mới tạo tài khoản chưa tham gia nhóm gia đình nào -> Toàn quyền trên hồ sơ cá nhân của mình
      const hasJoinedFamily = families.some((f) => Boolean(f.familyId));
      if (!hasJoinedFamily) {
        return true;
      }

      let candidate = target;
      if (!candidate) {
        if (!activeMember) return true;
        candidate = activeMember;
      }

      // Trưởng nhóm có toàn quyền quản lý mọi thành viên trong nhóm
      if (currentUserRole === 'owner') {
        return true;
      }

      // Lấy bản mới nhất của thành viên trong danh sách gia đình
      const candidateId = typeof candidate === 'string' ? candidate : candidate.id;
      const item = families.find((f) => f.id === candidateId) || (typeof candidate === 'string' ? undefined : candidate);
      if (!item) return false;

      // Nếu hồ sơ cá nhân độc lập chưa thuộc nhóm gia đình nào
      if (!item.familyId) {
        return true;
      }

      // 1. Thao tác với chính mình
      const isSelf =
        (user?.id && item.userId && String(item.userId).toLowerCase() === String(user.id).toLowerCase()) ||
        (selfMember && item.id === selfMember.id);
      if (isSelf) {
        return true;
      }

      // 2. Phó nhóm: có quyền thao tác với thành viên thường và thành viên phụ thuộc (không được sửa Trưởng nhóm hoặc Phó nhóm khác)
      if (currentUserRole === 'deputy') {
        return Boolean(item.isDependent) || item.role === 'member';
      }

      // 3. Thành viên thường: chỉ thao tác được với thành viên phụ thuộc do mình phụ trách
      if (item.isDependent) {
        const currentUserId = user?.id ? String(user.id).toLowerCase() : '';
        const selfMemberId = selfMember?.id ? String(selfMember.id).toLowerCase() : '';
        const managedBy = String(item.managedBy || '').toLowerCase();
        const managerIds = (item.managerIds || []).map((m: any) => String(m).toLowerCase());

        const isManager =
          (currentUserId && managedBy === currentUserId) ||
          (selfMemberId && managedBy === selfMemberId) ||
          (currentUserId && managerIds.includes(currentUserId)) ||
          (selfMemberId && managerIds.includes(selfMemberId));

        return !!isManager;
      }

      // 4. Đối với thành viên độc lập khác trong nhóm: chỉ có quyền XEM (Read-only)
      return false;
    },
    [families, activeMember, currentUserRole, user?.id, selfMember]
  );

  const canOperateActiveMember = useMemo(() => {
    const hasJoinedFamily = families.some((f) => Boolean(f.familyId));
    if (!hasJoinedFamily) return true;
    if (!activeMember || !activeMember.familyId) return true;
    return canOperateMember(activeMember);
  }, [families, activeMember, canOperateMember]);

  return (
    <FamilyContext.Provider
      value={{
        families,
        allMembers,
        familyGroups,
        activeFamilyId,
        activeMember,
        selfMember,
        currentUserRole,
        canOperateMember,
        canOperateActiveMember,
        isLoading,
        refreshFamilies,
        selectFamily,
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
