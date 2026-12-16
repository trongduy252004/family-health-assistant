import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from 'react';
import { FamilyMember } from '../types';
import { familyService } from '../api/family.service';
import { useAuth } from './AuthContext';
import { sendNewMemberNotification } from '../utils/notifications';

interface FamilyContextType {
  families: FamilyMember[];
  activeMember: FamilyMember | null;
  selfMember: FamilyMember | null;
  currentUserRole: 'owner' | 'deputy' | 'member';
  canOperateMember: (target?: FamilyMember | string | null) => boolean;
  canOperateActiveMember: boolean;
  isLoading: boolean;
  refreshFamilies: () => Promise<void>;
  setActiveMember: (member: FamilyMember | null) => void;
}

const FamilyContext = createContext<FamilyContextType | undefined>(undefined);

export const FamilyProvider = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, user } = useAuth();
  const [families, setFamilies] = useState<FamilyMember[]>([]);
  const [activeMember, setActiveMember] = useState<FamilyMember | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const lastUserIdRef = useRef<string | undefined>(undefined);
  const activeMemberRef = useRef<FamilyMember | null>(activeMember);
  const knownMemberIdsRef = useRef<Set<string>>(new Set());
  const knownFamilyIdRef = useRef<string | null>(null);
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

      const currentFamId = sortedList[0]?.familyId || null;
      const currentFamName = sortedList[0]?.familyName || 'Gia đình';
      const selfItem = sortedList.find(
        (f) =>
          f &&
          (String(f.userId || '').toLowerCase() === String(user?.id || '').toLowerCase() ||
            (user?.fullName && f.displayName?.trim().toLowerCase() === user.fullName?.trim().toLowerCase()))
      );

      // Phát hiện thay đổi nhóm hoặc thành viên mới tham gia nhóm theo thời gian thực
      if (!isInitialLoadRef.current) {
        if (knownFamilyIdRef.current && currentFamId && knownFamilyIdRef.current !== currentFamId) {
          // Trường hợp 1: Chính người dùng vừa tham gia hoặc chuyển sang nhóm gia đình mới
          sendNewMemberNotification({
            title: selfItem?.role === 'owner' ? '🎉 Đã tạo nhóm gia đình' : '🎉 Tham gia nhóm gia đình thành công',
            body:
              selfItem?.role === 'owner'
                ? `Bạn đã tạo nhóm "${currentFamName}" và là Trưởng nhóm.`
                : `Bạn đã tham gia thành công vào nhóm "${currentFamName}" với vai trò ${selfItem?.relationship || 'Thành viên'}!`,
            data: { familyId: currentFamId },
          });
        } else if (knownFamilyIdRef.current === currentFamId && knownMemberIdsRef.current.size > 0) {
          // Trường hợp 2: Vẫn ở trong cùng một nhóm, có người khác mới tham gia nhóm của bạn
          const brandNewMembers = sortedList.filter(
            (m) => !knownMemberIdsRef.current.has(m.id) && m.userId !== user?.id
          );
          if (brandNewMembers.length > 0) {
            brandNewMembers.forEach((newMem) => {
              sendNewMemberNotification({
                title: newMem.isDependent ? '👋 Đã thêm hồ sơ phụ thuộc' : '👋 Thành viên mới gia nhập gia đình',
                body: newMem.isDependent
                  ? `Đã thêm hồ sơ ${newMem.displayName}${newMem.relationship ? ` (${newMem.relationship})` : ''} vào nhóm gia đình.`
                  : `${newMem.displayName} (${newMem.relationship || 'Thành viên'}) vừa tham gia nhóm gia đình của bạn!`,
                data: { memberId: newMem.id, familyId: newMem.familyId },
              });
            });
          }
        }
      }
      knownFamilyIdRef.current = currentFamId;
      knownMemberIdsRef.current = new Set(sortedList.map((m) => m.id));
      isInitialLoadRef.current = false;

      setFamilies(sortedList);

      if (sortedList.length > 0) {
        const userChanged = user?.id && lastUserIdRef.current !== user.id;
        if (user?.id) {
          lastUserIdRef.current = user.id;
        }

        const selfMatch = user?.id
          ? sortedList.find(
              (f) => f && String(f.userId || '').toLowerCase() === String(user.id).toLowerCase()
            ) ||
            sortedList.find(
              (f) =>
                f &&
                Boolean(user.fullName) &&
                f.displayName?.trim().toLowerCase() === user.fullName?.trim().toLowerCase()
            )
          : undefined;

        const currentActive = activeMemberRef.current;
        if (!currentActive || userChanged) {
          const target = selfMatch || sortedList[0];
          setActiveMember(target);
        } else {
          const matched = sortedList.find((f) => f.id === currentActive.id);
          const fallback = selfMatch || sortedList[0];
          const chosen = matched || fallback;
          // Chỉ cập nhật khi hồ sơ đang chọn thực sự thay đổi, tránh render lại cả app
          const unchanged = JSON.stringify(currentActive) === JSON.stringify(chosen);

          if (!unchanged) {
            setActiveMember(chosen);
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
      knownFamilyIdRef.current = null;
      setFamilies([]);
      setActiveMember(null);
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
        activeMember,
        selfMember,
        currentUserRole,
        canOperateMember,
        canOperateActiveMember,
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
