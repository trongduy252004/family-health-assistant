import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api/client';
import type { User, Family, FamilyMember } from '../types';

interface AuthContextType {
  user: User | null;
  family: Family | null;
  activeMember: FamilyMember | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    relationship?: string;
    role?: string;
  }) => Promise<{ needOtp: boolean; message: string }>;
  verifyOtp: (email: string, otp: string) => Promise<void>;
  logout: () => void;
  setActiveMember: (member: FamilyMember) => void;
  refreshFamily: () => Promise<void>;
  joinFamily: (code: string) => Promise<void>;
  createFamily: (name: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('family_health_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [family, setFamily] = useState<Family | null>(null);
  const [activeMember, setActiveMemberState] = useState<FamilyMember | null>(() => {
    try {
      const saved = localStorage.getItem('family_health_active_member');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('family_health_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const setActiveMember = (member: FamilyMember) => {
    setActiveMemberState(member);
    localStorage.setItem('family_health_active_member', JSON.stringify(member));
  };

  const refreshFamily = useCallback(async () => {
    try {
      const res = await apiClient.get('/family/my-families');
      const rows = res.data?.families || [];
      if (rows.length > 0) {
        const firstRow = rows[0];
        const famId = firstRow.family_id;
        
        let membersList: any[] = [];
        try {
          const membersRes = await apiClient.get(`/family/${famId}/members`);
          membersList = membersRes.data?.members || [];
        } catch {
          membersList = rows;
        }

        if (membersList.length === 0) {
          membersList = rows;
        }

        const fam: Family = {
          id: famId,
          name: firstRow.family_name,
          family_code: firstRow.invite_code,
          members: membersList.map((m: any) => ({
            id: m.id || m.member_id || m.user_id,
            name: m.display_name || m.name || m.full_name || 'Thành viên',
            role: (m.role?.toLowerCase() === 'owner' ? 'OWNER' : m.role?.toLowerCase() === 'deputy' || m.role?.toLowerCase() === 'caregiver' ? 'CAREGIVER' : 'MEMBER'),
            relationship: m.relationship || 'Thành viên',
            email: m.email,
            phone: m.phone,
            blood_type: m.blood_type,
            allergies: m.allergies,
            underlying_conditions: m.underlying_conditions,
            gender: m.gender,
            date_of_birth: m.date_of_birth,
          })),
        };

        setFamily(fam);
        setActiveMemberState((prev) => {
          if (prev && fam.members.some((m) => m.id === prev.id)) {
            return prev;
          }
          const savedActive = localStorage.getItem('family_health_active_member');
          if (savedActive) {
            try {
              const parsed = JSON.parse(savedActive);
              const found = fam.members.find((m) => m.id === parsed.id);
              if (found) return found;
            } catch {}
          }
          return fam.members[0] || null;
        });
      }
    } catch (err) {
      console.error('Error refreshing family:', err);
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await apiClient.get('/auth/me');
      if (res.data?.user) {
        const raw = res.data.user;
        const normalizedUser: User = {
          ...raw,
          name: raw.fullName || raw.full_name || raw.name || 'Người dùng',
        };
        setUser(normalizedUser);
        localStorage.setItem('family_health_user', JSON.stringify(normalizedUser));
        await refreshFamily();
      }
    } catch (err: any) {
      if (err.response?.status === 401) {
        localStorage.removeItem('family_health_token');
        localStorage.removeItem('family_health_user');
        localStorage.removeItem('family_health_active_member');
        setToken(null);
        setUser(null);
        setFamily(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [refreshFamily]);

  useEffect(() => {
    if (token) {
      fetchProfile();
    } else {
      setIsLoading(false);
    }
  }, [token, fetchProfile]);

  const login = async (email: string, password: string) => {
    const res = await apiClient.post('/auth/login', { email, password });
    if (res.data?.token) {
      localStorage.setItem('family_health_token', res.data.token);
      setToken(res.data.token);
      setUser(res.data.user);
      if (res.data.family) {
        setFamily(res.data.family);
        const curMember = res.data.family.members?.find((m: FamilyMember) => m.id === res.data.user.id);
        setActiveMember(curMember || res.data.family.members?.[0] || res.data.user);
      } else {
        await refreshFamily();
      }
    }
  };

  const register = async (data: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    relationship?: string;
    role?: string;
  }) => {
    const res = await apiClient.post('/auth/register', data);
    return {
      needOtp: res.data?.needOtp !== false,
      message: res.data?.message || 'Mã OTP đã được gửi về email của bạn!',
    };
  };

  const verifyOtp = async (email: string, otp: string) => {
    const res = await apiClient.post('/auth/verify-otp', { email, otp });
    if (res.data?.token) {
      localStorage.setItem('family_health_token', res.data.token);
      setToken(res.data.token);
      setUser(res.data.user);
      await refreshFamily();
    }
  };

  const logout = () => {
    localStorage.removeItem('family_health_token');
    localStorage.removeItem('family_health_active_member');
    setToken(null);
    setUser(null);
    setFamily(null);
    setActiveMemberState(null);
  };

  const joinFamily = async (code: string) => {
    await apiClient.post('/family/join', {
      inviteCode: code,
      displayName: user?.name || 'Thành viên',
      relationship: 'Thành viên',
    });
    await refreshFamily();
  };

  const createFamily = async (name: string) => {
    await apiClient.post('/family/create', { name });
    await refreshFamily();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        family,
        activeMember,
        token,
        isLoading,
        login,
        register,
        verifyOtp,
        logout,
        setActiveMember,
        refreshFamily,
        joinFamily,
        createFamily,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
