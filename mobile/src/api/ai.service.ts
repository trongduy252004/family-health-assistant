import type { AIAgentAction } from '../types';
import { apiClient } from './client';
import { AIChatMessage, OCRResultData } from '../types';

/** Chuyển đoạn ghi âm câu hỏi thành văn bản */
export const transcribeAudio = async (audioBase64: string, mimeType: string): Promise<string> => {
  const res = await apiClient.post<{ success: boolean; text: string }>(
    '/ai/transcribe',
    { audioBase64, mimeType },
    { timeout: 60000 }
  );
  return res.data?.text || '';
};

export interface AskAssistantPayload {
  familyMemberId?: string;
  question: string;
  presetIntent?: 'general_qa' | 'lab_analysis' | 'record_summary' | 'vitals_trend' | 'medication' | 'vaccination' | 'symptom_check';
}

export interface AskAssistantResponseData {
  answer: string;
  intent?: string;
  disclaimer?: string;
  isAiGenerated?: boolean;
  sources?: string[];
  memberName?: string;
  isEmergency?: boolean;
  actions?: AIAgentAction[];
}

/** Quét đơn thuốc chỉ trả đúng 3 trường cho mỗi thuốc */
export interface ExtractedPrescriptionMedication {
  name: string;
  /** Tổng số lượng, VD "14 viên" */
  totalQuantity: string;
  /** Cách dùng, VD "Uống sáng 1 viên, tối 1 viên sau ăn" */
  usageInstructions: string;
}

export interface ReceiptScanResult {
  /** Tổng tiền phải trả (VNĐ, số nguyên) */
  totalAmount: number;
  /** Một trong: Khám bệnh, Mua thuốc, Xét nghiệm, Tiền viện phí, Tiêm phòng, Thiết bị y tế, Bảo hiểm, Khác */
  category: string;
  expenseDate?: string;
  medicalFacility?: string;
  items: { name: string; amount: number }[];
}

export interface PrescriptionScanResult {
  medications: ExtractedPrescriptionMedication[];
  isSample?: boolean;
  interactionWarning?: {
    hasInteraction: boolean;
    severity: 'none' | 'moderate' | 'severe' | 'critical';
    conflictingDrugs: string[];
    warningMessage: string;
    clinicalAdvice: string;
  };
}

export const aiService = {
  async chatWithAssistant(payload: AskAssistantPayload): Promise<AskAssistantResponseData> {
    const response = await apiClient.post<{ success: boolean; data: AskAssistantResponseData }>('/ai/chat', payload);
    return response.data.data;
  },

  /** Tư vấn y tế từ ảnh người dùng chụp hoặc gửi */
  async imageAdvice(payload: { imageBase64: string; question?: string; familyMemberId?: string }): Promise<AskAssistantResponseData> {
    const response = await apiClient.post<{ success: boolean; data: AskAssistantResponseData }>('/ai/image-advice', payload, {
      timeout: 90000,
    });
    return response.data.data;
  },

  /** Xác nhận thao tác xoá mà AI agent đề xuất */
  async confirmAgentAction(token: string): Promise<AIAgentAction> {
    try {
      const response = await apiClient.post<{ success: boolean; data: AIAgentAction }>('/ai/agent/confirm', { token });
      return response.data.data;
    } catch (e: any) {
      return e?.response?.data?.data || { tool: 'delete_item', ok: false, message: e?.response?.data?.message || 'Không thực hiện được thao tác.' };
    }
  },

  async ocrScanDocument(payload: { imageBase64?: string; images?: string[]; imageUrl?: string; documentType?: string }): Promise<OCRResultData> {
    const response = await apiClient.post<{ success: boolean; extractedData: OCRResultData }>('/ai/ocr-scan', payload, {
      timeout: 150000,
    });
    return response.data.extractedData;
  },

  async scanPrescription(payload: { imageBase64?: string; imageUrl?: string }): Promise<PrescriptionScanResult> {
    const response = await apiClient.post<{ success: boolean; message: string; data: PrescriptionScanResult }>(
      '/ai/scan-prescription',
      payload,
      {
        timeout: 90000,
      }
    );
    return response.data.data;
  },

  /** AI đọc ảnh hóa đơn / biên lai chi phí y tế */
  async scanReceipt(payload: { imageBase64: string }): Promise<ReceiptScanResult> {
    const response = await apiClient.post<{ success: boolean; message: string; data: ReceiptScanResult }>(
      '/ai/scan-receipt',
      payload,
      { timeout: 90000 }
    );
    return response.data.data;
  },

  /** Lịch sử chat theo trang: before = createdAt của tin cũ nhất đang hiển thị (bỏ trống = trang mới nhất) */
  async getChatHistory(limit = 20, before?: string): Promise<{
    history: AIChatMessage[];
    hasMore: boolean;
  }> {
    const response = await apiClient.get<{
      history: AIChatMessage[];
      hasMore: boolean;
    }>('/ai/history', { params: before ? { limit, before } : { limit } });
    return {
      history: response.data.history,
      hasMore: response.data.hasMore,
    };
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

};

