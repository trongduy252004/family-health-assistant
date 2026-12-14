import { apiClient } from './client';
import { MedicalExpense, ExpenseTotals, FamilyExpenseStats } from '../types';

export interface AddExpensePayload {
  familyMemberId?: string;
  medicalRecordId?: string;
  category?: string;
  totalAmount?: number;
  consultationFee?: number;
  labTestFee?: number;
  medicineFee?: number;
  expenseDate?: string;
  notes?: string;
  receiptUrl?: string;
}

export const expensesService = {
  async createExpense(payload: AddExpensePayload): Promise<{ message: string; expense: MedicalExpense }> {
    const response = await apiClient.post('/expenses', { ...payload, category: payload.category || 'Khám bệnh' });
    return response.data;
  },

  async getMemberExpenses(familyMemberId: string): Promise<{ summary: ExpenseTotals; expenses: MedicalExpense[] }> {
    const response = await apiClient.get<{ summary: ExpenseTotals; expenses: MedicalExpense[] }>(`/expenses/member/${familyMemberId}`);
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
