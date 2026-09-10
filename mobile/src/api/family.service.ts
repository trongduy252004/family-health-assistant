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
};
