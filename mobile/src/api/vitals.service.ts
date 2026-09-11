import { apiClient } from './client';
import { VitalSign, GlucoseState, TempLocation } from '../types';

export interface AddVitalSignPayload {
  familyMemberId: string;
  systolicBp?: number;
  diastolicBp?: number;
  bloodGlucose?: number;
  glucoseState?: GlucoseState | string;
  temperature?: number;
  tempLocation?: TempLocation | string;
  heartRate?: number;
  height?: number;
  weight?: number;
  notes?: string;
  measuredAt?: string;
}

export const vitalsService = {
  async addVitalSign(payload: AddVitalSignPayload): Promise<{ message: string; vitalSign: VitalSign }> {
    const response = await apiClient.post('/vitals', payload);
    return response.data;
  },

  async getMemberVitalSigns(familyMemberId: string): Promise<VitalSign[]> {
    const response = await apiClient.get<{ vitalSigns: VitalSign[] }>(`/vitals/member/${familyMemberId}`);
    return response.data.vitalSigns;
  },
};
