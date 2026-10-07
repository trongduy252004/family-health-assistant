import { apiClient } from './client';
import { VaccineScheduleItem } from '../types';

export const vaccineService = {
  async getMemberSchedule(memberId: string): Promise<VaccineScheduleItem[]> {
    const res = await apiClient.get<{ vaccines: VaccineScheduleItem[] }>(`/vaccine/schedule/${memberId}`);
    return res.data.vaccines || [];
  },

  async generateSchedule(memberId: string, birthDate?: string): Promise<VaccineScheduleItem[]> {
    const res = await apiClient.post<{ message: string; vaccines: VaccineScheduleItem[] }>(`/vaccine/generate/${memberId}`, {
      birthDate,
    });
    return res.data.vaccines || [];
  },

  async recordShot(
    id: string,
    payload: {
      administeredDate?: string;
      administeredLocation?: string;
      batchNumber?: string;
      notes?: string;
      status?: 'completed' | 'upcoming' | 'overdue';
    }
  ): Promise<VaccineScheduleItem> {
    const res = await apiClient.put<{ message: string; vaccine: VaccineScheduleItem }>(`/vaccine/record/${id}`, payload);
    return res.data.vaccine;
  },

  async addCustomVaccine(payload: {
    familyMemberId: string;
    vaccineName: string;
    diseasePrevented?: string;
    doseName?: string;
    scheduledDate: string;
    administeredDate?: string;
    administeredLocation?: string;
    batchNumber?: string;
    notes?: string;
  }): Promise<VaccineScheduleItem> {
    const res = await apiClient.post<{ message: string; vaccine: VaccineScheduleItem }>('/vaccine/custom', payload);
    return res.data.vaccine;
  },

  async deleteVaccine(id: string): Promise<void> {
    await apiClient.delete(`/vaccine/${id}`);
  },
};
