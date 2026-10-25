import { apiClient } from './client';
import { HealthInsurance, MedicalExpense, ExpenseSummary, FamilyExpenseStats } from '../types';

export interface UpsertInsurancePayload {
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

export interface AddExpensePayload {
  familyMemberId?: string;
  family_member_id?: string;
  medicalRecordId?: string;
  category?: string;
  amount?: number;
  consultationFee?: number;
  consultation_fee?: number;
  labTestFee?: number;
  lab_test_fee?: number;
  medicineFee?: number;
  medicine_fee?: number;
  insuranceCovered?: number;
  insurance_covered?: number;
  expenseDate?: string;
  expense_date?: string;
  notes?: string;
  receiptUrl?: string;
  receipt_url?: string;
}

export const expensesService = {
  async upsertInsurance(payload: UpsertInsurancePayload): Promise<{ message: string; insurance: HealthInsurance }> {
    const formatted = {
      familyMemberId: payload.familyMemberId || payload.family_member_id,
      cardNumber: payload.cardNumber || payload.card_number,
      registeredHospital: payload.registeredHospital || payload.registered_hospital,
      expiryDate: payload.expiryDate || payload.expiry_date,
      cardImageUrl: payload.cardImageUrl,
    };
    const response = await apiClient.post('/expenses/insurance', formatted);
    return response.data;
  },

  async createExpense(payload: AddExpensePayload): Promise<{ message: string; expense: MedicalExpense }> {
    const formatted = {
      familyMemberId: payload.familyMemberId || payload.family_member_id,
      medicalRecordId: payload.medicalRecordId,
      category: payload.category || 'Khám bệnh',
      amount: payload.amount,
      consultationFee: payload.consultationFee ?? payload.consultation_fee,
      labTestFee: payload.labTestFee ?? payload.lab_test_fee,
      medicineFee: payload.medicineFee ?? payload.medicine_fee,
      insuranceCovered: payload.insuranceCovered ?? payload.insurance_covered,
      expenseDate: payload.expenseDate || payload.expense_date,
      notes: payload.notes,
      receiptUrl: payload.receiptUrl || payload.receipt_url,
    };
    const response = await apiClient.post('/expenses', formatted);
    return response.data;
  },

  async addExpense(payload: AddExpensePayload): Promise<{ message: string; expense: MedicalExpense }> {
    return this.createExpense(payload);
  },

  async getMemberExpenses(familyMemberId: string): Promise<{ summary: ExpenseSummary; expenses: MedicalExpense[] }> {
    const response = await apiClient.get<{ summary: ExpenseSummary; expenses: MedicalExpense[] }>(`/expenses/member/${familyMemberId}`);
    return response.data;
  },

  async getFamilyExpensesStats(familyId: string): Promise<FamilyExpenseStats> {
    const response = await apiClient.get<FamilyExpenseStats>(`/expenses/family-stats/${familyId}`);
    return response.data;
  },

  async deleteExpense(id: string): Promise<{ message: string }> {
    const response = await apiClient.delete<{ message: string }>(`/expenses/${id}`);
    return response.data;
  },
};
