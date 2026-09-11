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

export const familyService = {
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

  async createDependent(payload: CreateDependentPayload): Promise<{ message: string; member: FamilyMember }> {
    const response = await apiClient.post('/family/dependent', payload);
    return response.data;
  },

  async assignRole(familyId: string, targetMemberId: string, role: string): Promise<{ message: string }> {
    const response = await apiClient.put(`/family/${familyId}/members/${targetMemberId}/role`, { role });
    return response.data;
  },

  async removeMember(familyId: string, memberId: string): Promise<{ message: string }> {
    const response = await apiClient.delete(`/family/${familyId}/members/${memberId}`);
    return response.data;
  },

  async transferOwner(familyId: string, newOwnerMemberId: string): Promise<{ message: string }> {
    const response = await apiClient.put(`/family/${familyId}/transfer-owner`, { newOwnerMemberId });
    return response.data;
  },

  async dissolveFamily(familyId: string): Promise<{ message: string }> {
    const response = await apiClient.delete(`/family/${familyId}`);
    return response.data;
  },

  async getFamilyQRCode(familyId: string): Promise<{ inviteCode: string; qrCodeUrl: string }> {
    const response = await apiClient.get(`/family/${familyId}/qrcode`);
    return response.data;
  },
};
