import { apiClient } from './client';

export const reportService = {
  async getClinicalSummary(memberId: string) {
    const response = await apiClient.get<{ success: boolean; report: any }>(
      `/reports/clinical-summary/${memberId}`
    );
    return response.data.report;
  },
};
