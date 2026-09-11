import { apiClient } from './client';
import { HealthInsurance } from '../types';

export interface InsurancePayload {
  familyMemberId?: string;
  family_member_id?: string;
  cardNumber?: string;
  card_number?: string;
  registeredHospital?: string;
  registered_hospital?: string;
  expiryDate?: string;
  expiry_date?: string;
  cardImageUrl?: string;
}

export const insuranceService = {
  async addOrUpdateInsurance(data: InsurancePayload): Promise<HealthInsurance> {
    const formatted = {
      familyMemberId: data.familyMemberId || data.family_member_id,
      cardNumber: data.cardNumber || data.card_number,
      registeredHospital: data.registeredHospital || data.registered_hospital,
      expiryDate: data.expiryDate || data.expiry_date,
      cardImageUrl: data.cardImageUrl,
    };
    const res = await apiClient.post('/insurances', formatted);
    return res.data.insurance;
  },

  async getMemberInsurance(memberId: string): Promise<HealthInsurance | null> {
    const res = await apiClient.get(`/insurances/member/${memberId}`);
    return res.data.insurance;
  },
};
