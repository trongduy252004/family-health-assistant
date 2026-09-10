import { apiClient } from './client';
import { HealthInsurance, MedicalExpense, ExpenseSummary } from '../types';

export interface UpsertInsurancePayload {
  familyMemberId: string;
  cardNumber: string;
  registeredHospital: string;
  expiryDate: string;
  cardImageUrl?: string;
}

export interface AddExpensePayload {
  familyMemberId: string;
  medicalRecordId?: string;
  consultationFee?: number;
  labTestFee?: number;
  medicineFee?: number;
  insuranceCovered?: number;
  expenseDate: string;
}

export const expensesService = {
  async upsertInsurance(payload: UpsertInsurancePayload): Promise<{ message: string; insurance: HealthInsurance }> {
    const response = await apiClient.post('/expenses/insurance', payload);
    return response.data;
  },

  async addExpense(payload: AddExpensePayload): Promise<{ message: string; expense: MedicalExpense }> {
    const response = await apiClient.post('/expenses', payload);
    return response.data;
  },

  async getMemberExpenses(familyMemberId: string): Promise<{ summary: ExpenseSummary; expenses: MedicalExpense[] }> {
    const response = await apiClient.get<{ summary: ExpenseSummary; expenses: MedicalExpense[] }>(`/expenses/member/${familyMemberId}`);
    return response.data;
  },
};
