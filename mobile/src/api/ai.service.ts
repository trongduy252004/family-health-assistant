import { apiClient } from './client';
import { AIChatMessage, OCRResultData } from '../types';

export interface AskAssistantPayload {
  familyMemberId?: string;
  question: string;
  presetIntent?: 'general_qa' | 'lab_analysis' | 'record_summary' | 'vitals_trend';
}

export interface AskAssistantResponseData {
  answer: string;
  intent?: string;
  disclaimer?: string;
}

export const aiService = {
  async chatWithAssistant(payload: AskAssistantPayload): Promise<AskAssistantResponseData> {
    const response = await apiClient.post<{ success: boolean; data: AskAssistantResponseData }>('/ai/chat', payload);
    return response.data.data;
  },

  async ocrScanDocument(payload: { imageBase64?: string; imageUrl?: string; documentType?: string }): Promise<OCRResultData> {
    const response = await apiClient.post<{ success: boolean; extractedData: OCRResultData }>('/ai/ocr-scan', payload, {
      timeout: 60000,
    });
    return response.data.extractedData;
  },

  async getChatHistory(): Promise<AIChatMessage[]> {
    const response = await apiClient.get<{ history: AIChatMessage[] }>('/ai/history');
    return response.data.history;
  },

  async symptomTriage(payload: {
    bodyPart?: string;
    symptoms: string[];
    duration?: string;
    severity?: string;
    patientAge?: number;
    patientGender?: string;
    underlyingConditions?: string;
  }) {
    const response = await apiClient.post<{ success: boolean; data: any }>('/ai/symptom-triage', payload);
    return response.data.data;
  },

  async checkDrugInteractions(medications: string[]) {
    const response = await apiClient.post<{ success: boolean; data: any }>('/ai/drug-interaction', { medications });
    return response.data.data;
  },

  async getFamilyHealthScore(familyId: string) {
    const response = await apiClient.get<{ success: boolean; data: any }>(`/ai/family-health-score/${familyId}`);
    return response.data.data;
  },
};

