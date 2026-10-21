import { apiClient } from './client';

export interface ParsedHealthLogResult {
  logType: 'vitals' | 'medication_dose' | 'unknown';
  confidence: number;
  extractedVitals?: {
    systolicBp?: number;
    diastolicBp?: number;
    heartRate?: number;
    spO2?: number;
    bloodGlucose?: number;
    glucoseState?: 'fasting' | 'after_meal' | 'random';
    temperature?: number;
    weight?: number;
    height?: number;
    warningLevel?: 'normal' | 'warning' | 'danger';
  };
  extractedMedication?: {
    medicationName?: string;
    dosage?: string;
    timeSlot?: 'morning' | 'noon' | 'afternoon' | 'evening' | 'bedtime';
    status?: 'taken' | 'skipped';
  };
  displayText: string;
  clinicalNote: string;
}

export interface ProactiveBriefingData {
  memberId: string;
  memberName: string;
  dateStr: string;
  overallStatus: 'excellent' | 'stable' | 'needs_attention' | 'critical';
  overallStatusLabel: string;
  score: number;
  vitalsSummary: {
    bloodPressureTrend: string;
    avgSysBp: number;
    avgDiaBp: number;
    avgHeartRate: number;
    avgSpo2: number;
    stabilityText: string;
  };
  treatmentAdherence: {
    activeRoadmapTitle?: string;
    adherenceRate: number;
    cyclePhaseText: string;
    nextDoseInfo: string;
  };
  vaccineStatus: {
    totalShots: number;
    completedShots: number;
    overdueCount: number;
    summaryText: string;
  };
  aiPrognosis: {
    cardioRiskLevel: 'Thấp' | 'Trung bình' | 'Cần lưu ý' | 'Báo động';
    prognosisText: string;
    keyRecommendations: string[];
  };
}

export interface DoctorVisitSummaryData {
  patientInfo: {
    name: string;
    relationship: string;
    dob?: string;
    age: number;
    gender?: string;
    bloodType?: string;
    allergies?: string;
    underlyingConditions?: string;
  };
  clinicalHighlights: string[];
  vitals30DaysStats: {
    totalMeasurements: number;
    bpRange: string;
    avgBp: string;
    avgHeartRate: number;
    avgSpo2: number;
    maxSysBp: number;
    minSysBp: number;
  };
  currentActiveMedications: {
    roadmapTitle: string;
    hospital: string;
    doctor: string;
    medications: {
      name: string;
      dosage: string;
      instructions: string;
      timing: string;
    }[];
  }[];
  recentMedicalRecords: {
    date: string;
    facility: string;
    diagnosis: string;
    doctorConclusion: string;
  }[];
  aiPhysicianNote: string;
}

export const aiAutomationService = {
  async parseVoiceOrTextHealthLog(text: string, memberId?: string): Promise<ParsedHealthLogResult> {
    const res = await apiClient.post<{ success: boolean; data: ParsedHealthLogResult }>('/ai/voice-health-parse', {
      text,
      memberId,
    });
    return res.data.data;
  },

  async parseMeterImageHealthLog(imageBase64: string, memberId?: string): Promise<ParsedHealthLogResult> {
    const res = await apiClient.post<{ success: boolean; data: ParsedHealthLogResult }>('/ai/meter-image-parse', {
      imageBase64,
      memberId,
    }, { timeout: 60000 });
    return res.data.data;
  },

  async getProactiveBriefing(memberId: string): Promise<ProactiveBriefingData> {
    const res = await apiClient.get<{ success: boolean; data: ProactiveBriefingData }>(`/ai/proactive-briefing/${memberId}`);
    return res.data.data;
  },

  async getDoctorVisitSummary(memberId: string): Promise<DoctorVisitSummaryData> {
    const res = await apiClient.get<{ success: boolean; data: DoctorVisitSummaryData }>(`/ai/doctor-visit-summary/${memberId}`);
    return res.data.data;
  },
};
