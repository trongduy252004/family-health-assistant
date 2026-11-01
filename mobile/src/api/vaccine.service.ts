import { apiClient } from './client';
import { VaccineScheduleItem, VaccineScheduleResponse, UpcomingVaccineItem } from '../types';

export interface VaccineDiseaseInfo {
  disease_key: string;
  summary: string;
  transmission: string;
  concern: string;
  causative_agent?: string;
  recommended_age?: string;
  vaccine_schedule_detail?: string;
  source_url?: string;
  strain_details?: string;
  catalog_templates?: Array<{
    id: string;
    plan_key: string;
    disease_name: string;
    vaccine_label: string;
    dose_order: number;
    dose_count: number;
    dose_name: string;
    target_age_months: number;
    target_age_days: number;
    target_age_group: string;
    route: 'injection' | 'oral' | 'nasal' | 'other';
    recurrence_months: number | null;
    is_active: boolean;
  }>;
}

export const vaccineService = {
  async getDiseaseInfo(): Promise<VaccineDiseaseInfo[]> {
    const res = await apiClient.get<{ diseases: VaccineDiseaseInfo[] }>('/vaccine/diseases');
    return res.data.diseases || [];
  },

  /**
   * Lấy toàn bộ danh mục phác đồ tiêm chủng chuẩn trong database (master catalog).
   * Dùng để hiển thị danh mục các mũi tiêm một người phải tiêm trong đời.
   */
  async getCatalog(): Promise<any[]> {
    const res = await apiClient.get<{ templates: any[] }>('/vaccine/catalog');
    return res.data.templates || [];
  },
  /**
   * Lấy lịch tiêm chủng của thành viên.
   * Response mới có thêm needsBirthDate flag.
   */
  async getMemberSchedule(memberId: string): Promise<VaccineScheduleResponse> {
    const res = await apiClient.get<VaccineScheduleResponse>(`/vaccine/schedule/${memberId}`);
    return {
      vaccines: res.data.vaccines || [],
      needsBirthDate: res.data.needsBirthDate ?? false,
      memberName: res.data.memberName,
      birthDate: res.data.birthDate,
      message: res.data.message,
    };
  },

  /**
   * Sinh lại lịch tiêm chủng theo ngày sinh.
   * Bắt buộc phải truyền birthDate (YYYY-MM-DD).
   * Bảo toàn các mũi đã completed.
   */
  async generateSchedule(memberId: string, birthDate: string): Promise<VaccineScheduleItem[]> {
    const res = await apiClient.post<{ message: string; vaccines: VaccineScheduleItem[]; preservedCount: number }>(
      `/vaccine/generate/${memberId}`,
      { birthDate }
    );
    return res.data.vaccines || [];
  },

  /**
   * Ghi nhận mũi tiêm thực tế.
   * administeredDate là bắt buộc.
   */
  async recordShot(
    id: string,
    payload: {
      administeredDate: string;
      administeredLocation?: string;
      batchNumber?: string;
      notes?: string;
      status?: 'completed' | 'upcoming' | 'overdue';
    }
  ): Promise<VaccineScheduleItem> {
    const res = await apiClient.put<{ message: string; vaccine: VaccineScheduleItem }>(`/vaccine/record/${id}`, payload);
    return res.data.vaccine;
  },

  /**
   * Thêm mũi tiêm tùy chỉnh ngoài phác đồ hoặc theo hãng/liều lượng cụ thể.
   */
  async addCustomVaccine(payload: {
    familyMemberId: string;
    vaccineName: string;
    diseasePrevented?: string;
    doseName?: string;
    doseOrder?: number;
    targetAgeGroup?: string;
    scheduledDate: string;
    administeredDate?: string;
    administeredLocation?: string;
    batchNumber?: string;
    notes?: string;
    status?: 'completed' | 'upcoming' | 'scheduled';
    applyToAll?: boolean;
  }): Promise<VaccineScheduleItem> {
    const res = await apiClient.post<{ message: string; vaccine: VaccineScheduleItem }>('/vaccine/custom', payload);
    return res.data.vaccine;
  },

  /**
   * Xóa mũi tiêm chưa ghi nhận.
   */
  async deleteVaccine(id: string): Promise<void> {
    await apiClient.delete(`/vaccine/${id}`);
  },

  /**
   * Lấy danh sách mũi tiêm sắp đến hạn (≤30 ngày) của tất cả trẻ trong gia đình.
   * Dùng cho widget trang chủ.
   */
  async getUpcomingForFamily(familyId: string): Promise<UpcomingVaccineItem[]> {
    const res = await apiClient.get<{ upcoming: UpcomingVaccineItem[] }>(
      `/vaccine/upcoming/family/${familyId}`
    );
    return res.data.upcoming || [];
  },
};
