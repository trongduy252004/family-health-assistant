import { GlucoseState, WarningLevel } from '../types';

export interface HealthAssessmentInput {
  systolicBp?: number;
  diastolicBp?: number;
  bloodGlucose?: number;
  glucoseState?: GlucoseState;
  heartRate?: number;
  height?: number; // cm
  weight?: number; // kg
}

export const calculateBMI = (heightCm?: number, weightKg?: number): number | undefined => {
  if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return undefined;
  const heightM = heightCm / 100;
  return parseFloat((weightKg / (heightM * heightM)).toFixed(2));
};

export const assessVitalWarningLevel = (data: HealthAssessmentInput): WarningLevel => {
  let level: WarningLevel = 'normal';

  // 1. Đánh giá Huyết áp theo tiêu chuẩn AHA
  if (data.systolicBp && data.diastolicBp) {
    if (data.systolicBp >= 180 || data.diastolicBp >= 120) {
      return 'danger'; // Cơn tăng huyết áp khẩn cấp
    }
    if (
      (data.systolicBp >= 130 && data.systolicBp < 180) ||
      (data.diastolicBp >= 80 && data.diastolicBp < 120)
    ) {
      level = 'warning';
    }
  }

  // 2. Đánh giá Đường huyết (mmol/L) theo ADA
  if (data.bloodGlucose) {
    const glucose = data.bloodGlucose;
    if (data.glucoseState === 'fasting') {
      if (glucose >= 7.0 || glucose < 3.9) level = 'warning';
      if (glucose >= 11.1 || glucose < 2.8) return 'danger';
    } else if (data.glucoseState === 'after_meal') {
      if (glucose >= 11.1) level = 'warning';
      if (glucose >= 16.7 || glucose < 3.0) return 'danger';
    }
  }

  // 3. Đánh giá Nhịp tim lúc nghỉ ngơi (BPM)
  if (data.heartRate) {
    if (data.heartRate > 100 || data.heartRate < 60) {
      if (level === 'normal') level = 'warning';
    }
    if (data.heartRate > 140 || data.heartRate < 45) {
      return 'danger';
    }
  }

  return level;
};