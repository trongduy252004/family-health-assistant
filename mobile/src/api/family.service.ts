import { apiClient } from './client';
import { FamilyMember, MyFamilyItem } from '../types';

export interface CreateFamilyPayload {
  familyName: string;
  memberDisplayName: string;
  relationship?: string;
}

export interface JoinFamilyPayload {
  inviteCode: string;
  displayName: string;
  relationship?: string;
}

export interface CreateDependentPayload {
  familyId: string;
  displayName: string;
  relationship?: string;
}

export interface UpdateMemberPayload {
  memberId: string;
  displayName: string;
  relationship?: string;
}

export const familyService = {
  async updateMember(payload: UpdateMemberPayload): Promise<{ message: string; member: FamilyMember }> {
    const response = await apiClient.post('/family/update-member', payload);
    return response.data;
  },

  async createFamily(payload: CreateFamilyPayload): Promise<{ message: string; family: any; membership: FamilyMember }> {
    const response = await apiClient.post('/family/create', payload);
    return response.data;
  },

  async joinFamily(payload: JoinFamilyPayload): Promise<{ message: string; family: any; membership: FamilyMember }> {
    const response = await apiClient.post('/family/join', payload);
    return response.data;
  },

  async getMyFamilies(): Promise<MyFamilyItem[]> {
    const response = await apiClient.get<{ families: MyFamilyItem[] }>('/family/my-families');
    return response.data.families;
  },

  async getFamilyMembers(familyId: string): Promise<FamilyMember[]> {
    const response = await apiClient.get<{ members: FamilyMember[] }>(`/family/${familyId}/members`);
    return response.data.members;
  },

  async createDependent(payload: CreateDependentPayload): Promise<{ message: string; member: FamilyMember }> {
    const response = await apiClient.post('/family/dependent', payload);
    return response.data;
  },

  async assignRole(familyId: string, targetMemberId: string, newRole: string): Promise<{ message: string }> {
    const response = await apiClient.post('/family/assign-role', { familyId, targetMemberId, newRole });
    return response.data;
  },

  async removeMember(familyId: string, targetMemberId: string): Promise<{ message: string }> {
    const response = await apiClient.post('/family/remove-member', { familyId, targetMemberId });
    return response.data;
  },

  async transferOwner(familyId: string, targetMemberId: string): Promise<{ message: string }> {
    const response = await apiClient.post('/family/transfer-owner', { familyId, targetMemberId });
    return response.data;
  },

  async transferDependentManager(familyId: string, targetMemberId: string, newManagerUserId: string): Promise<{ message: string }> {
    const response = await apiClient.post('/family/transfer-manager', { familyId, targetMemberId, newManagerUserId });
    return response.data;
  },

  async dissolveFamily(familyId: string): Promise<{ message: string }> {
    const response = await apiClient.post('/family/dissolve', { familyId });
    return response.data;
  },

  async leaveFamily(familyId: string): Promise<{ message: string }> {
    const response = await apiClient.post('/family/leave', { familyId });
    return response.data;
  },

  async getFamilyQRCode(familyId: string): Promise<{ family: any; inviteCode: string; qrPayload: string }> {
    const response = await apiClient.get(`/family/qr/${familyId}`);
    return response.data;
  },
};
