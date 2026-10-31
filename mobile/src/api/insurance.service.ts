import { apiClient } from './client';
import { HealthInsurance } from '../types';

export interface InsurancePayload {
  familyMemberId?: string;
  family_member_id?: string;
  cardNumber?: string;
  card_number?: string;
  registeredHospital?: string | null;
  registered_hospital?: string | null;
  expiryDate?: string | null;
  expiry_date?: string | null;
  cardImageUrl?: string | null;
  card_image_url?: string | null;
}

export const insuranceService = {
  async addOrUpdateInsurance(data: InsurancePayload): Promise<HealthInsurance> {
    const rawImg = data.cardImageUrl !== undefined ? data.cardImageUrl : data.card_image_url;
    const cleanImg = rawImg && typeof rawImg === 'string' && rawImg.trim() ? rawImg.trim() : null;

    const rawHospital = data.registeredHospital !== undefined ? data.registeredHospital : data.registered_hospital;
    const cleanHospital = rawHospital && typeof rawHospital === 'string' && rawHospital.trim() ? rawHospital.trim() : null;

    const rawExpiry = data.expiryDate !== undefined ? data.expiryDate : data.expiry_date;
    const cleanExpiry = rawExpiry && typeof rawExpiry === 'string' && rawExpiry.trim() ? rawExpiry.trim() : null;

    const formatted = {
      familyMemberId: data.familyMemberId || data.family_member_id,
      cardNumber: data.cardNumber || data.card_number,
      registeredHospital: cleanHospital,
      expiryDate: cleanExpiry,
      cardImageUrl: cleanImg,
    };
    const res = await apiClient.post('/insurances', formatted);
    return res.data.insurance;
  },

  async getMemberInsurance(memberId: string): Promise<HealthInsurance | null> {
    const res = await apiClient.get(`/insurances/member/${memberId}`);
    return res.data.insurance;
  },

  async getExpiringInsurances(): Promise<any[]> {
    const res = await apiClient.get('/insurances/expiring');
    return res.data.insurances || [];
  },
};
