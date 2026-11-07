import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { useFamily } from '../../context/FamilyContext';
import { useToast } from '../../context/ToastContext';
import { vitalsService, AddVitalSignPayload } from '../../api/vitals.service';
import {
  aiAutomationService,
  extractVitalsFromTextLocal,
  ParsedHealthLogResult,
} from '../../api/aiAutomation.service';
import { takePhotoWithCamera, pickPhotoFromGallery } from '../../utils/cameraHelper';
import { VitalSign, GlucoseState, MyFamilyItem } from '../../types';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { CalendarPicker } from '../../components/common/CalendarPicker';

export type VitalInputMode = 'manual' | 'voice' | 'camera';

interface AddVitalModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialData?: VitalSign | null;
}

export type VitalType =
  | 'blood_pressure'
  | 'heart_rate'
  | 'blood_glucose'
  | 'spo2'
  | 'temperature'
  | 'weight'
  | 'height'
  | 'other';

interface VitalTypeOption {
  key: VitalType;
  label: string;
  unit: string;
}

const VITAL_TYPES: VitalTypeOption[] = [
  { key: 'blood_pressure', label: '1. Huyết áp (Tâm thu / Tâm trương)', unit: 'mmHg' },
  { key: 'heart_rate', label: '2. Nhịp tim (BPM)', unit: 'bpm' },
  { key: 'blood_glucose', label: '3. Đường huyết', unit: 'mg/dL' },
  { key: 'spo2', label: '4. Nồng độ Oxy trong máu (SpO2)', unit: '%' },
  { key: 'temperature', label: '5. Nhiệt độ', unit: '°C' },
  { key: 'weight', label: '6. Cân nặng', unit: 'kg' },
  { key: 'height', label: '7. Chiều cao', unit: 'cm' },
  { key: 'other', label: '8. Khác (Tùy chỉnh)', unit: '' },
];

const GLUCOSE_OPTIONS: { key: GlucoseState; label: string }[] = [
  { key: 'fasting', label: 'Lúc đói' },
  { key: 'before_meal', label: 'Trước ăn' },
  { key: 'after_meal', label: 'Sau ăn' },
  { key: 'before_sleep', label: 'Trước khi ngủ' },
  { key: 'other', label: 'Khác' },
];

export const AddVitalModal: React.FC<AddVitalModalProps> = ({
  visible,
  onClose,
  onSuccess,
  initialData,
}) => {
  const { families, activeMember, setActiveMember } = useFamily();

  // Selected state
  const [selectedMember, setSelectedMember] = useState<{
    memberId: string;
    displayName: string;
  } | null>(null);

  const [vitalType, setVitalType] = useState<VitalType>('blood_pressure');
  const [measuredAt, setMeasuredAt] = useState<Date>(new Date());

  // Values
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [systolicBp, setSystolicBp] = useState('');
  const [diastolicBp, setDiastolicBp] = useState('');
  const [bloodGlucose, setBloodGlucose] = useState('');
  const [glucoseState, setGlucoseState] = useState<GlucoseState>('fasting');
  const [temperature, setTemperature] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [spo2, setSpo2] = useState('');
  const [customVitalName, setCustomVitalName] = useState('');
  const [customVitalValue, setCustomVitalValue] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);

  // 3 chế độ đo sinh hiệu: Nhập tay | Nói trực tiếp trên app | Chụp ảnh bóc tách
  const [inputMode, setInputMode] = useState<VitalInputMode>('manual');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [isListeningLive, setIsListeningLive] = useState(false);
  const [listenSeconds, setListenSeconds] = useState(0);
  const [aiExtracting, setAiExtracting] = useState(false);
  const [aiStatusBanner, setAiStatusBanner] = useState<string | null>(null);
  const [capturedImageUri, setCapturedImageUri] = useState<string | null>(null);

  const webSpeechRef = useRef<any>(null);
  const listenTimerRef = useRef<any>(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  // Dropdown Picker Modals
  const [pickerType, setPickerType] = useState<
    'member' | 'vitalType' | 'glucose' | 'date' | 'time' | null
  >(null);

  // Wheel time picker state
  const [tempHour, setTempHour] = useState('08');
  const [tempMinute, setTempMinute] = useState('00');

  // Synchronize active member
  useEffect(() => {
    if (activeMember) {
      setSelectedMember({
        memberId: activeMember.memberId,
        displayName: activeMember.displayName,
      });
    } else if (families && families.length > 0) {
      setSelectedMember({
        memberId: families[0].member_id,
        displayName: families[0].display_name,
      });
    }
  }, [activeMember, families, visible]);

  useEffect(() => {
    if (!visible) {
      setLoading(false);
      stopLiveListeningSilently();
    }
  }, [visible]);

  const stopLiveListeningSilently = async () => {
    if (listenTimerRef.current) {
      clearInterval(listenTimerRef.current);
      listenTimerRef.current = null;
    }
    if (webSpeechRef.current) {
      try {
        webSpeechRef.current.stop();
      } catch {}
      webSpeechRef.current = null;
    }
    try {
      if (audioRecorder.isRecording) {
        await audioRecorder.stop();
      }
    } catch {}
    setIsListeningLive(false);
    setListenSeconds(0);
  };

  // Tự động điền các chỉ số bóc tách được từ Giọng nói hoặc Ảnh chụp vào đúng ô nhập liệu
  const applyExtractedVitalsToForm = (
    extracted?: ParsedHealthLogResult['extractedVitals'],
    clinicalNote?: string,
    source: 'voice' | 'camera' = 'voice'
  ) => {
    if (!extracted) return false;

    const hasBp = Boolean(extracted.systolicBp || extracted.diastolicBp);
    const hasGlu = extracted.bloodGlucose !== undefined && extracted.bloodGlucose !== null;
    const hasSpo2 = extracted.spO2 !== undefined && extracted.spO2 !== null;
    const hasTemp = extracted.temperature !== undefined && extracted.temperature !== null;
    const hasHr = extracted.heartRate !== undefined && extracted.heartRate !== null;
    const hasWeight = extracted.weight !== undefined && extracted.weight !== null;
    const hasHeight = extracted.height !== undefined && extracted.height !== null;

    // Kiểm tra nếu server trả về mẫu tổng hợp khi chụp ảnh (có cả HA, Đường huyết, Nhiệt độ cùng lúc)
    // thì ưu tiên điền đúng vào Loại chỉ số mà người dùng đang chọn
    const distinctDeviceTypes = [hasBp, hasGlu, hasTemp, hasWeight].filter(Boolean).length;
    const isFallbackMultiDevice = source === 'camera' && distinctDeviceTypes >= 3;

    const filledSummary: string[] = [];

    if (isFallbackMultiDevice) {
      if (vitalType === 'blood_pressure') {
        if (extracted.systolicBp) setSystolicBp(String(extracted.systolicBp));
        if (extracted.diastolicBp) setDiastolicBp(String(extracted.diastolicBp));
        if (extracted.heartRate) setHeartRate(String(extracted.heartRate));
        filledSummary.push(`Huyết áp ${extracted.systolicBp}/${extracted.diastolicBp} mmHg`);
        if (extracted.heartRate) filledSummary.push(`Nhịp tim ${extracted.heartRate} bpm`);
      } else if (vitalType === 'blood_glucose' && hasGlu) {
        setBloodGlucose(String(extracted.bloodGlucose));
        if (extracted.glucoseState) {
          setGlucoseState(extracted.glucoseState === 'after_meal' ? 'after_meal' : 'fasting');
        }
        filledSummary.push(`Đường huyết ${extracted.bloodGlucose} mg/dL`);
      } else if (vitalType === 'spo2' && hasSpo2) {
        setSpo2(String(extracted.spO2));
        filledSummary.push(`SpO2 ${extracted.spO2}%`);
      } else if (vitalType === 'temperature' && hasTemp) {
        setTemperature(String(extracted.temperature));
        filledSummary.push(`Nhiệt độ ${extracted.temperature}°C`);
      } else if (vitalType === 'heart_rate' && hasHr) {
        setHeartRate(String(extracted.heartRate));
        filledSummary.push(`Nhịp tim ${extracted.heartRate} bpm`);
      } else if (vitalType === 'weight' && hasWeight) {
        setWeight(String(extracted.weight));
        filledSummary.push(`Cân nặng ${extracted.weight} kg`);
      } else if (vitalType === 'height' && hasHeight) {
        setHeight(String(extracted.height));
        filledSummary.push(`Chiều cao ${extracted.height} cm`);
      } else {
        if (extracted.systolicBp) setSystolicBp(String(extracted.systolicBp));
        if (extracted.diastolicBp) setDiastolicBp(String(extracted.diastolicBp));
        if (extracted.heartRate) setHeartRate(String(extracted.heartRate));
        setVitalType('blood_pressure');
        filledSummary.push(`Huyết áp ${extracted.systolicBp}/${extracted.diastolicBp} mmHg`);
      }
    } else {
      if (extracted.systolicBp) setSystolicBp(String(extracted.systolicBp));
      if (extracted.diastolicBp) setDiastolicBp(String(extracted.diastolicBp));
      if (hasBp) filledSummary.push(`Huyết áp ${extracted.systolicBp || '--'}/${extracted.diastolicBp || '--'} mmHg`);

      if (hasHr) {
        setHeartRate(String(extracted.heartRate));
        filledSummary.push(`Nhịp tim ${extracted.heartRate} bpm`);
      }
      if (hasGlu) {
        setBloodGlucose(String(extracted.bloodGlucose));
        if (extracted.glucoseState) {
          setGlucoseState(extracted.glucoseState === 'after_meal' ? 'after_meal' : 'fasting');
        }
        filledSummary.push(`Đường huyết ${extracted.bloodGlucose}`);
      }
      if (hasSpo2) {
        setSpo2(String(extracted.spO2));
        filledSummary.push(`SpO2 ${extracted.spO2}%`);
      }
      if (hasTemp) {
        setTemperature(String(extracted.temperature));
        filledSummary.push(`Nhiệt độ ${extracted.temperature}°C`);
      }
      if (hasWeight) {
        setWeight(String(extracted.weight));
        filledSummary.push(`Cân nặng ${extracted.weight} kg`);
      }
      if (hasHeight) {
        setHeight(String(extracted.height));
        filledSummary.push(`Chiều cao ${extracted.height} cm`);
      }

      // Tự động chuyển sang đúng phần Loại chỉ số tương ứng với dữ liệu vừa bóc tách
      if (hasBp) {
        setVitalType('blood_pressure');
      } else if (hasGlu) {
        setVitalType('blood_glucose');
      } else if (hasSpo2) {
        setVitalType('spo2');
      } else if (hasTemp) {
        setVitalType('temperature');
      } else if (hasHr) {
        setVitalType('heart_rate');
      } else if (hasWeight) {
        setVitalType('weight');
      } else if (hasHeight) {
        setVitalType('height');
      }
    }

    if (clinicalNote && !notes) {
      setNotes(clinicalNote.replace(/^[✅⚠️🚨ℹ️]\s*/, ''));
    }

    if (filledSummary.length > 0) {
      setAiStatusBanner(`✅ Đã tự động điền: ${filledSummary.join(' • ')}`);
      return true;
    }
    return false;
  };

  // Xử lý khi câu nói thay đổi (cập nhật tức thời trên app)
  const handleVoiceTranscriptChange = (text: string) => {
    setVoiceTranscript(text);
    const localVitals = extractVitalsFromTextLocal(text);
    if (localVitals && Object.keys(localVitals).length > 0) {
      applyExtractedVitalsToForm(localVitals, undefined, 'voice');
    }
  };

  // Phân tích câu nói bằng AI & điền vào form
  const handleAnalyzeVoiceText = async (textToAnalyze?: string) => {
    const targetText = (textToAnalyze ?? voiceTranscript).trim();
    if (!targetText) return;

    const localVitals = extractVitalsFromTextLocal(targetText);
    const filledLocal = applyExtractedVitalsToForm(localVitals, undefined, 'voice');

    setAiExtracting(true);
    try {
      const res = await aiAutomationService.parseVoiceOrTextHealthLog(
        targetText,
        selectedMember?.memberId
      );
      if (res?.extractedVitals) {
        applyExtractedVitalsToForm(res.extractedVitals, res.clinicalNote, 'voice');
      }
    } catch {
      if (!filledLocal) {
        setAiStatusBanner('⚠️ Chưa nhận diện được con số. Hãy nói rõ như: "Huyết áp 120 trên 80 nhịp tim 75".');
      }
    } finally {
      setAiExtracting(false);
    }
  };

  // Chuyển đổi file âm thanh sang base64
  const readAudioUriAsBase64 = async (uri: string): Promise<string> => {
    const response = await fetch(uri);
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  // Nút nói trực tiếp trên ứng dụng (Không mở trình ghi âm ngoài điện thoại)
  const handleToggleLiveSpeech = async () => {
    if (isListeningLive) {
      // Dừng nghe & bóc tách chỉ số
      if (listenTimerRef.current) {
        clearInterval(listenTimerRef.current);
        listenTimerRef.current = null;
      }

      if (webSpeechRef.current) {
        try {
          webSpeechRef.current.stop();
        } catch {}
        webSpeechRef.current = null;
        setIsListeningLive(false);
        if (voiceTranscript.trim()) {
          await handleAnalyzeVoiceText(voiceTranscript);
        }
        return;
      }

      setIsListeningLive(false);
      setAiExtracting(true);
      setAiStatusBanner('⏳ Đang nhận diện lời nói trực tiếp và điền vào biểu mẫu...');
      try {
        if (audioRecorder.isRecording) {
          await audioRecorder.stop();
        }
        const uri = audioRecorder.uri;
        if (uri) {
          const base64Audio = await readAudioUriAsBase64(uri);
          const mimeType = Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4';
          const res = await aiAutomationService.parseAudioHealthLog(
            base64Audio,
            mimeType,
            selectedMember?.memberId
          );
          if (res?.transcript) {
            setVoiceTranscript(res.transcript);
          }
          const filled = applyExtractedVitalsToForm(res?.extractedVitals, res?.clinicalNote, 'voice');
          if (!filled && res?.transcript) {
            const localV = extractVitalsFromTextLocal(res.transcript);
            applyExtractedVitalsToForm(localV, res?.clinicalNote, 'voice');
          }
        }
      } catch {
        if (voiceTranscript.trim()) {
          await handleAnalyzeVoiceText(voiceTranscript);
        } else {
          setAiStatusBanner('💡 Hãy đọc rõ chỉ số hoặc chạm vào các câu mẫu nhanh bên dưới để điền ngay.');
        }
      } finally {
        setAiExtracting(false);
      }
      return;
    }

    // Bắt đầu nghe trực tiếp trên ứng dụng
    setAiStatusBanner('🎙️ Đang nghe trực tiếp trên ứng dụng... Hãy đọc chỉ số của bạn (VD: "Huyết áp 120 trên 80 nhịp tim 75")');
    setListenSeconds(0);
    listenTimerRef.current = setInterval(() => {
      setListenSeconds((prev) => prev + 1);
    }, 1000);

    // 1. Ưu tiên Web Speech API trực tiếp nếu có (trình duyệt Web / Mobile Web)
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.lang = 'vi-VN';
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.onstart = () => setIsListeningLive(true);
          recognition.onresult = (event: any) => {
            let finalOrInterim = '';
            for (let i = 0; i < event.results.length; i++) {
              finalOrInterim += event.results[i][0].transcript + ' ';
            }
            const cleaned = finalOrInterim.trim();
            if (cleaned) {
              setVoiceTranscript(cleaned);
              const localV = extractVitalsFromTextLocal(cleaned);
              if (localV && Object.keys(localV).length > 0) {
                applyExtractedVitalsToForm(localV, undefined, 'voice');
              }
            }
          };
          recognition.onerror = () => {
            setIsListeningLive(false);
            if (listenTimerRef.current) clearInterval(listenTimerRef.current);
          };
          recognition.onend = () => {
            setIsListeningLive(false);
            if (listenTimerRef.current) clearInterval(listenTimerRef.current);
          };
          webSpeechRef.current = recognition;
          recognition.start();
          return;
        } catch {}
      }
    }

    // 2. Thu giọng nói trực tiếp ngay trong ứng dụng qua Micro (Expo Go iOS/Android & fallback)
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        if (listenTimerRef.current) clearInterval(listenTimerRef.current);
        setAiStatusBanner('⚠️ Vui lòng cấp quyền Micro cho ứng dụng để nói trực tiếp.');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setIsListeningLive(true);
    } catch {
      if (listenTimerRef.current) clearInterval(listenTimerRef.current);
      setIsListeningLive(false);
      setAiStatusBanner('💡 Bạn có thể đọc hoặc nhập nhanh câu nói vào ô bên dưới để tự động điền.');
    }
  };

  // Chụp ảnh hoặc chọn ảnh màn hình máy đo -> Tự động bóc tách và điền vào đúng phần
  const handleProcessMeterPhoto = async (mode: 'camera' | 'gallery') => {
    const photo = mode === 'camera' ? await takePhotoWithCamera() : await pickPhotoFromGallery();
    if (!photo || !photo.base64) return;

    setCapturedImageUri(photo.uri);
    setAiExtracting(true);
    setAiStatusBanner('🔍 AI đang đọc màn hình máy đo và bóc tách dữ liệu vào biểu mẫu...');
    try {
      const res = await aiAutomationService.parseMeterImageHealthLog(
        photo.base64,
        selectedMember?.memberId
      );
      if (res?.extractedVitals) {
        const ok = applyExtractedVitalsToForm(res.extractedVitals, res.clinicalNote, 'camera');
        if (!ok) {
          setAiStatusBanner('⚠️ Không tìm thấy con số rõ ràng trên ảnh. Vui lòng chụp rõ màn hình máy đo.');
        }
      }
    } catch {
      setAiStatusBanner('⚠️ Không thể phân tích ảnh lúc này. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setAiExtracting(false);
    }
  };

  // Pre-fill initialData or reset on open
  useEffect(() => {
    if (visible) {
      setLoading(false);
      if (initialData) {
        const sys = initialData.systolic_bp || initialData.systolicBp;
        const dia = initialData.diastolic_bp || initialData.diastolicBp;
        const glu = initialData.blood_glucose || initialData.bloodGlucose;
        const hr = initialData.heart_rate || initialData.heartRate;
        const sp = initialData.spo2 ?? initialData.spO2;
        const w = initialData.weight;
        const h = initialData.height;
        const t = initialData.temperature;
        const cName = initialData.custom_vital_name || (initialData as any).customVitalName;
        const cVal = initialData.custom_vital_value || (initialData as any).customVitalValue;

        setSystolicBp(sys ? String(sys) : '');
        setDiastolicBp(dia ? String(dia) : '');
        setBloodGlucose(glu !== undefined && glu !== null ? String(glu) : '');
        if (initialData.glucose_state || initialData.glucoseState) {
          setGlucoseState((initialData.glucose_state || initialData.glucoseState) as GlucoseState);
        }
        setHeartRate(hr !== undefined && hr !== null ? String(hr) : '');
        setSpo2(sp !== undefined && sp !== null ? String(sp) : '');
        setWeight(w ? String(w) : '');
        setHeight(h ? String(h) : '');
        setTemperature(t ? String(t) : '');
        const memId = initialData.family_member_id || (initialData as any).familyMemberId;
        if (memId && families.length > 0) {
          const foundMem = families.find((f) => f.member_id === memId);
          if (foundMem) {
            setSelectedMember({ memberId: foundMem.member_id, displayName: foundMem.display_name });
          }
        }
        setCustomVitalName(cName || '');
        setCustomVitalValue(cVal || '');
        setNotes(initialData.notes || '');

        if (cName) {
          setVitalType('other');
        } else if (sys || dia) {
          setVitalType('blood_pressure');
        } else if (glu !== undefined && glu !== null) {
          setVitalType('blood_glucose');
        } else if (hr !== undefined && hr !== null) {
          setVitalType('heart_rate');
        } else if (sp !== undefined && sp !== null) {
          setVitalType('spo2');
        } else if (w) {
          setVitalType('weight');
        } else if (h) {
          setVitalType('height');
        } else if (t) {
          setVitalType('temperature');
        }

        const mAt = initialData.measured_at || initialData.measuredAt;
        if (mAt) {
          const parsed = new Date(mAt);
          if (!isNaN(parsed.getTime())) setMeasuredAt(parsed);
        }
      } else {
        setSystolicBp('');
        setDiastolicBp('');
        setBloodGlucose('');
        setHeartRate('');
        setSpo2('');
        setWeight('');
        setHeight('');
        setTemperature('');
        setCustomVitalName('');
        setCustomVitalValue('');
        setNotes('');
        setMeasuredAt(new Date());
      }
      setInputMode('manual');
      setVoiceTranscript('');
      setAiStatusBanner(null);
      setCapturedImageUri(null);
    }
  }, [initialData, visible]);

  // Formatters
  const formatDateISO = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatDateOnly = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  };

  const formatTimeOnly = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openDatePicker = () => {
    setPickerType('date');
  };

  const openTimePicker = () => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    setTempHour(pad(measuredAt.getHours()));
    setTempMinute(pad(measuredAt.getMinutes()));
    setPickerType('time');
  };

  const currentVitalOption = VITAL_TYPES.find((v) => v.key === vitalType) || VITAL_TYPES[0];
  const currentGlucoseOption = GLUCOSE_OPTIONS.find((g) => g.key === glucoseState) || GLUCOSE_OPTIONS[0];

  const handleSubmit = async () => {
    if (!selectedMember?.memberId) {
      Alert.alert('Thông báo', 'Vui lòng chọn thành viên cần đo sinh hiệu.');
      return;
    }

    if (vitalType === 'weight' && !weight) {
      Alert.alert('Thông báo', 'Vui lòng nhập chỉ số cân nặng.');
      return;
    }
    if (vitalType === 'height' && !height) {
      Alert.alert('Thông báo', 'Vui lòng nhập chỉ số chiều cao.');
      return;
    }
    if (vitalType === 'blood_pressure' && (!systolicBp || !diastolicBp)) {
      Alert.alert('Thông báo', 'Vui lòng nhập đầy đủ chỉ số Tâm thu và Tâm trương.');
      return;
    }
    if (vitalType === 'blood_glucose' && !bloodGlucose) {
      Alert.alert('Thông báo', 'Vui lòng nhập chỉ số đường huyết.');
      return;
    }
    if (vitalType === 'temperature' && !temperature) {
      Alert.alert('Thông báo', 'Vui lòng nhập chỉ số nhiệt độ.');
      return;
    }
    if (vitalType === 'heart_rate' && !heartRate) {
      Alert.alert('Thông báo', 'Vui lòng nhập chỉ số nhịp tim.');
      return;
    }
    if (vitalType === 'spo2' && !spo2) {
      Alert.alert('Thông báo', 'Vui lòng nhập chỉ số nồng độ Oxy (SpO2).');
      return;
    }
    if (vitalType === 'other') {
      if (!customVitalName.trim()) {
        Alert.alert('Thông báo', 'Vui lòng nhập tên loại đo.');
        return;
      }
      if (!customVitalValue.trim()) {
        Alert.alert('Thông báo', 'Vui lòng nhập kết quả / chỉ số đo.');
        return;
      }
    }

    const now = new Date();
    if (measuredAt.getTime() > now.getTime() + 60000) {
      Alert.alert('Thời gian không hợp lệ', 'Không thể ghi nhận chỉ số sinh hiệu vào ngày hoặc giờ trong tương lai.');
      return;
    }

    if (loading) return;

    setLoading(true);
    try {
      const payload: AddVitalSignPayload = {
        familyMemberId: selectedMember.memberId,
        vitalType,
        weight: weight ? Number(weight) : undefined,
        height: height ? Number(height) : undefined,
        systolicBp: systolicBp ? Number(systolicBp) : undefined,
        diastolicBp: diastolicBp ? Number(diastolicBp) : undefined,
        bloodGlucose: bloodGlucose ? Number(bloodGlucose) : undefined,
        glucoseState: bloodGlucose ? glucoseState : undefined,
        temperature: temperature ? Number(temperature) : undefined,
        heartRate: heartRate ? Number(heartRate) : undefined,
        spO2: spo2 ? Number(spo2) : undefined,
        customVitalName: vitalType === 'other' ? customVitalName.trim() : undefined,
        customVitalValue: vitalType === 'other' ? customVitalValue.trim() : undefined,
        notes: notes.trim() || undefined,
        measuredAt: measuredAt.toISOString(),
      };

      if (initialData?.id) {
        await vitalsService.updateVitalSign(initialData.id, payload);
        Alert.alert('Thành công', 'Đã cập nhật chỉ số sinh hiệu!');
      } else {
        await vitalsService.addVitalSign(payload);
        Alert.alert('Thành công', 'Đã lưu chỉ số sinh hiệu!');
      }

      setWeight('');
      setHeight('');
      setSystolicBp('');
      setDiastolicBp('');
      setBloodGlucose('');
      setTemperature('');
      setHeartRate('');
      setSpo2('');
      setCustomVitalName('');
      setCustomVitalValue('');
      setNotes('');
      onSuccess();
      onClose();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể lưu chỉ số sinh hiệu.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMember = (item: MyFamilyItem) => {
    setSelectedMember({
      memberId: item.member_id,
      displayName: item.display_name,
    });
    setActiveMember({
      memberId: item.member_id,
      displayName: item.display_name,
      familyId: item.family_id,
      familyName: item.family_name,
      role: item.role,
      relationship: item.relationship,
    });
    setPickerType(null);
  };

  // iPhone Alarm Wheel Scroll Time Picker (Same as AddReminderModal)
  const ITEM_HEIGHT = 44;
  const hoursArray = Array.from({ length: 24 }, (_, i) => (i < 10 ? `0${i}` : `${i}`));
  const minutesArray = Array.from({ length: 60 }, (_, i) => (i < 10 ? `0${i}` : `${i}`));

  const renderiOSAlarmWheel = () => {
    const handleHourScroll = (e: any) => {
      const y = e.nativeEvent.contentOffset.y;
      const idx = Math.min(23, Math.max(0, Math.round(y / ITEM_HEIGHT)));
      setTempHour(hoursArray[idx]);
    };

    const handleMinuteScroll = (e: any) => {
      const y = e.nativeEvent.contentOffset.y;
      const idx = Math.min(59, Math.max(0, Math.round(y / ITEM_HEIGHT)));
      setTempMinute(minutesArray[idx]);
    };

    const handleConfirm = () => {
      const newDate = new Date(measuredAt);
      newDate.setHours(parseInt(tempHour, 10), parseInt(tempMinute, 10), 0, 0);
      const now = new Date();
      if (newDate.getTime() > now.getTime()) {
        Alert.alert('Giờ không hợp lệ', 'Không thể chọn thời gian trong tương lai.');
        return;
      }
      setMeasuredAt(newDate);
      setPickerType(null);
    };

    return (
      <View style={styles.alarmWheelContainer}>
        <Text style={styles.alarmWheelTitle}>Chọn giờ đo (Kiểu iPhone)</Text>

        <View style={styles.alarmWheelBox}>
          <View style={styles.alarmWheelHighlight} pointerEvents="none" />

          <View style={styles.alarmWheelColumn}>
            <ScrollView
              snapToInterval={ITEM_HEIGHT}
              decelerationRate="fast"
              showsVerticalScrollIndicator={false}
              onMomentumScrollEnd={handleHourScroll}
              onScrollEndDrag={handleHourScroll}
              contentContainerStyle={{
                paddingVertical: ITEM_HEIGHT * 2,
              }}
            >
              {hoursArray.map((h) => (
                <TouchableOpacity
                  key={h}
                  style={styles.alarmWheelItem}
                  onPress={() => setTempHour(h)}
                >
                  <Text
                    style={[
                      styles.alarmWheelItemText,
                      tempHour === h && styles.alarmWheelItemTextSelected,
                    ]}
                  >
                    {h}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <Text style={styles.alarmWheelSeparator}>:</Text>

          <View style={styles.alarmWheelColumn}>
            <ScrollView
              snapToInterval={ITEM_HEIGHT}
              decelerationRate="fast"
              showsVerticalScrollIndicator={false}
              onMomentumScrollEnd={handleMinuteScroll}
              onScrollEndDrag={handleMinuteScroll}
              contentContainerStyle={{
                paddingVertical: ITEM_HEIGHT * 2,
              }}
            >
              {minutesArray.map((m) => (
                <TouchableOpacity
                  key={m}
                  style={styles.alarmWheelItem}
                  onPress={() => setTempMinute(m)}
                >
                  <Text
                    style={[
                      styles.alarmWheelItemText,
                      tempMinute === m && styles.alarmWheelItemTextSelected,
                    ]}
                  >
                    {m}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        <TouchableOpacity style={styles.confirmAlarmBtn} onPress={handleConfirm}>
          <Text style={styles.confirmAlarmBtnText}>Xác nhận ({tempHour}:{tempMinute})</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>
              {initialData ? 'Chỉnh sửa sinh hiệu' : 'Đo sinh hiệu'}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={styles.closeIcon}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Thanh chọn 3 phương thức: Nhập tay | Nói | Chụp ảnh */}
          <View style={styles.modeTabsBar}>
            <TouchableOpacity
              style={[styles.modeTabBtn, inputMode === 'manual' && styles.modeTabBtnActive]}
              onPress={() => {
                stopLiveListeningSilently();
                setInputMode('manual');
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.modeTabText, inputMode === 'manual' && styles.modeTabTextActive]}>
                ✏️ Nhập tay
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTabBtn, inputMode === 'voice' && styles.modeTabBtnActive]}
              onPress={() => {
                setInputMode('voice');
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.modeTabText, inputMode === 'voice' && styles.modeTabTextActive]}>
                🎙️ Nói
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTabBtn, inputMode === 'camera' && styles.modeTabBtnActive]}
              onPress={() => {
                stopLiveListeningSilently();
                setInputMode('camera');
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.modeTabText, inputMode === 'camera' && styles.modeTabTextActive]}>
                📷 Chụp ảnh
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* PHẦN 2: NÓI TRỰC TIẾP TRÊN ỨNG DỤNG */}
            {inputMode === 'voice' && (
              <View style={styles.smartModeCard}>
                <Text style={styles.smartModeTitle}>🎙️ Nói trực tiếp trên ứng dụng</Text>
                <Text style={styles.smartModeSub}>
                  Bấm nút bên dưới và đọc chỉ số ngay trên ứng dụng (VD: &quot;Huyết áp 120 trên 80 nhịp tim 75&quot;). Hệ thống sẽ tự bóc tách và điền vào đúng phần bên dưới.
                </Text>

                <TouchableOpacity
                  style={[
                    styles.liveMicBtn,
                    isListeningLive && styles.liveMicBtnRecording,
                  ]}
                  onPress={handleToggleLiveSpeech}
                  activeOpacity={0.85}
                  disabled={aiExtracting}
                >
                  <Text style={styles.liveMicEmoji}>{isListeningLive ? '⏹️' : '🎙️'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.liveMicTitle}>
                      {isListeningLive
                        ? `Đang nghe trực tiếp (${String(Math.floor(listenSeconds / 60)).padStart(2, '0')}:${String(listenSeconds % 60).padStart(2, '0')})...`
                        : 'Chạm để nói trực tiếp trên app'}
                    </Text>
                    <Text style={styles.liveMicDesc}>
                      {isListeningLive
                        ? 'Nói xong hãy chạm lần nữa để tự động điền chỉ số'
                        : 'Không cần mở trình ghi âm ngoài của điện thoại'}
                    </Text>
                  </View>
                  {aiExtracting && <ActivityIndicator size="small" color="#FFFFFF" />}
                </TouchableOpacity>

                <View style={styles.voiceInputBoxWrap}>
                  <TextInput
                    style={styles.voiceTranscriptInput}
                    placeholder="Lời nói nhận diện trực tiếp sẽ hiện tại đây (có thể đọc hoặc sửa lại)..."
                    placeholderTextColor="#94A3B8"
                    value={voiceTranscript}
                    onChangeText={handleVoiceTranscriptChange}
                    multiline
                  />
                  {voiceTranscript.trim().length > 0 && (
                    <TouchableOpacity
                      style={styles.voiceApplyChip}
                      onPress={() => handleAnalyzeVoiceText(voiceTranscript)}
                      disabled={aiExtracting}
                    >
                      <Text style={styles.voiceApplyChipText}>
                        {aiExtracting ? 'Đang điền...' : '⚡ Điền vào biểu mẫu'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                  {[
                    'Huyết áp 120 trên 80 nhịp tim 75',
                    'Đường huyết lúc đói 98',
                    'SpO2 98 nhịp tim 72',
                    'Nhiệt độ 36.7 độ',
                    'Cân nặng 62 kg chiều cao 165 cm',
                  ].map((sample, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={styles.sampleVoiceTag}
                      onPress={() => {
                        setVoiceTranscript(sample);
                        handleAnalyzeVoiceText(sample);
                      }}
                    >
                      <Text style={styles.sampleVoiceTagText}>🗣️ &quot;{sample}&quot;</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* PHẦN 3: CHỤP ẢNH BÓC TÁCH DỮ LIỆU TỰ ĐỘNG */}
            {inputMode === 'camera' && (
              <View style={styles.smartModeCard}>
                <Text style={styles.smartModeTitle}>📷 Chụp ảnh màn hình máy đo</Text>
                <Text style={styles.smartModeSub}>
                  Chụp trực tiếp màn hình máy đo huyết áp, máy đo đường huyết, nhiệt kế, SpO2 hoặc cân điện tử. AI sẽ tự bóc tách con số và điền vào đúng phần bên dưới.
                </Text>

                <View style={styles.cameraBtnRow}>
                  <TouchableOpacity
                    style={[styles.cameraActionBtn, { backgroundColor: '#129477' }]}
                    onPress={() => handleProcessMeterPhoto('camera')}
                    disabled={aiExtracting}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.cameraActionBtnText}>📸 Chụp ảnh máy đo</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.cameraActionBtn, { backgroundColor: '#0284C7' }]}
                    onPress={() => handleProcessMeterPhoto('gallery')}
                    disabled={aiExtracting}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.cameraActionBtnText}>🖼️ Chọn từ thư viện</Text>
                  </TouchableOpacity>
                </View>

                {aiExtracting && (
                  <View style={styles.extractingRow}>
                    <ActivityIndicator size="small" color="#129477" />
                    <Text style={styles.extractingText}>
                      Đang bóc tách con số trên màn hình máy đo và điền vào biểu mẫu...
                    </Text>
                  </View>
                )}

                {capturedImageUri && (
                  <View style={styles.capturedPreviewWrap}>
                    <Image source={{ uri: capturedImageUri }} style={styles.capturedPreviewImg} resizeMode="cover" />
                  </View>
                )}
              </View>
            )}

            {/* Thông báo trạng thái bóc tách & điền tự động */}
            {aiStatusBanner && (
              <View style={styles.aiStatusBannerBox}>
                <Text style={styles.aiStatusBannerText}>{aiStatusBanner}</Text>
              </View>
            )}

            {/* SECTION 1: THÔNG TIN */}
            <View style={styles.sectionHeaderContainer}>
              <Text style={styles.sectionHeaderLabel}>THÔNG TIN</Text>
            </View>

            <View style={styles.infoCard}>
              {/* Thành viên */}
              <TouchableOpacity
                style={styles.infoRow}
                activeOpacity={0.7}
                onPress={() => setPickerType('member')}
              >
                <Text style={styles.infoLabel}>
                  Thành viên <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.infoValueContainer}>
                  <Text style={styles.infoValueText} numberOfLines={1}>
                    {selectedMember?.displayName || 'Chọn thành viên'}
                  </Text>
                  <Text style={styles.dropdownChevron}>▾</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.hairlineDivider} />

              {/* Loại chỉ số */}
              <TouchableOpacity
                style={styles.infoRow}
                activeOpacity={0.7}
                onPress={() => setPickerType('vitalType')}
              >
                <Text style={styles.infoLabel}>
                  Loại chỉ số <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.infoValueContainer}>
                  <Text style={styles.infoValueText}>{currentVitalOption.label}</Text>
                  <Text style={styles.dropdownChevron}>▾</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.hairlineDivider} />

              {/* Ngày đo (Lịch trực quan) */}
              <TouchableOpacity
                style={styles.infoRow}
                activeOpacity={0.7}
                onPress={openDatePicker}
              >
                <Text style={styles.infoLabel}>Ngày đo</Text>
                <View style={styles.infoValueContainer}>
                  <Text style={styles.infoValueHighlight}>{formatDateOnly(measuredAt)}</Text>
                  <Text style={styles.dropdownChevron}>›</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.hairlineDivider} />

              {/* Giờ đo (Kéo kiểu iPhone) */}
              <TouchableOpacity
                style={styles.infoRow}
                activeOpacity={0.7}
                onPress={openTimePicker}
              >
                <Text style={styles.infoLabel}>Giờ đo</Text>
                <View style={styles.infoValueContainer}>
                  <Text style={styles.infoValueHighlight}>⏰ {formatTimeOnly(measuredAt)}</Text>
                  <Text style={styles.dropdownChevron}>›</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* SECTION 2: GIÁ TRỊ */}
            <View style={styles.sectionHeaderContainer}>
              <Text style={styles.sectionHeaderLabel}>GIÁ TRỊ</Text>
            </View>

            <View style={styles.valueCard}>
              {/* Dynamic Inputs */}
              {vitalType === 'weight' && (
                <View style={styles.inputRow}>
                  <Text style={styles.inputSubLabel}>Cân nặng</Text>
                  <View style={styles.underlineInputContainer}>
                    <TextInput
                      style={styles.underlineInput}
                      placeholder="Nhập cân nặng"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="decimal-pad"
                      value={weight}
                      onChangeText={setWeight}
                    />
                    <Text style={styles.unitSuffix}>kg</Text>
                  </View>
                </View>
              )}

              {vitalType === 'height' && (
                <View style={styles.inputRow}>
                  <Text style={styles.inputSubLabel}>Chiều cao</Text>
                  <View style={styles.underlineInputContainer}>
                    <TextInput
                      style={styles.underlineInput}
                      placeholder="Nhập chiều cao"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="decimal-pad"
                      value={height}
                      onChangeText={setHeight}
                    />
                    <Text style={styles.unitSuffix}>cm</Text>
                  </View>
                </View>
              )}

              {vitalType === 'blood_pressure' && (
                <View>
                  <View style={styles.dualInputRow}>
                    <View style={[styles.inputRow, { flex: 1, marginRight: spacing.sm }]}>
                      <Text style={styles.inputSubLabel}>Tâm thu</Text>
                      <View style={styles.underlineInputContainer}>
                        <TextInput
                          style={styles.underlineInput}
                          placeholder="VD: 120"
                          placeholderTextColor={colors.textMuted}
                          keyboardType="number-pad"
                          value={systolicBp}
                          onChangeText={setSystolicBp}
                        />
                        <Text style={styles.unitSuffix}>mmHg</Text>
                      </View>
                    </View>

                    <View style={[styles.inputRow, { flex: 1, marginLeft: spacing.sm }]}>
                      <Text style={styles.inputSubLabel}>Tâm trương</Text>
                      <View style={styles.underlineInputContainer}>
                        <TextInput
                          style={styles.underlineInput}
                          placeholder="VD: 80"
                          placeholderTextColor={colors.textMuted}
                          keyboardType="number-pad"
                          value={diastolicBp}
                          onChangeText={setDiastolicBp}
                        />
                        <Text style={styles.unitSuffix}>mmHg</Text>
                      </View>
                    </View>
                  </View>

                  <View style={[styles.inputRow, { marginTop: spacing.sm }]}>
                    <Text style={styles.inputSubLabel}>Nhịp tim lúc đo (tùy chọn)</Text>
                    <View style={styles.underlineInputContainer}>
                      <TextInput
                        style={styles.underlineInput}
                        placeholder="VD: 75 (nhịp tim hiển thị trên máy đo)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="number-pad"
                        value={heartRate}
                        onChangeText={setHeartRate}
                      />
                      <Text style={styles.unitSuffix}>bpm</Text>
                    </View>
                  </View>
                </View>
              )}

              {vitalType === 'blood_glucose' && (
                <View>
                  <View style={styles.inputRow}>
                    <Text style={styles.inputSubLabel}>Đường huyết</Text>
                    <View style={styles.underlineInputContainer}>
                      <TextInput
                        style={styles.underlineInput}
                        placeholder="Nhập chỉ số đường huyết"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={bloodGlucose}
                        onChangeText={setBloodGlucose}
                      />
                      <Text style={styles.unitSuffix}>mg/dL</Text>
                    </View>
                  </View>

                  <View style={styles.hairlineDivider} />

                  <TouchableOpacity
                    style={styles.infoRow}
                    activeOpacity={0.7}
                    onPress={() => setPickerType('glucose')}
                  >
                    <Text style={styles.infoLabel}>Loại đo</Text>
                    <View style={styles.infoValueContainer}>
                      <Text style={styles.infoValueText}>{currentGlucoseOption.label}</Text>
                      <Text style={styles.dropdownChevron}>▾</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}

              {vitalType === 'temperature' && (
                <View>
                  <View style={styles.inputRow}>
                    <Text style={styles.inputSubLabel}>Nhiệt độ</Text>
                    <View style={styles.underlineInputContainer}>
                      <TextInput
                        style={styles.underlineInput}
                        placeholder="Nhập nhiệt độ"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={temperature}
                        onChangeText={setTemperature}
                      />
                      <Text style={styles.unitSuffix}>°C</Text>
                    </View>
                  </View>
                </View>
              )}

              {vitalType === 'heart_rate' && (
                <View style={styles.inputRow}>
                  <Text style={styles.inputSubLabel}>Nhịp tim</Text>
                  <View style={styles.underlineInputContainer}>
                    <TextInput
                      style={styles.underlineInput}
                      placeholder="Nhập tần số nhịp tim (VD: 75)"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      value={heartRate}
                      onChangeText={setHeartRate}
                    />
                    <Text style={styles.unitSuffix}>bpm</Text>
                  </View>
                </View>
              )}

              {vitalType === 'spo2' && (
                <View style={styles.inputRow}>
                  <Text style={styles.inputSubLabel}>Nồng độ Oxy trong máu (SpO2)</Text>
                  <View style={styles.underlineInputContainer}>
                    <TextInput
                      style={styles.underlineInput}
                      placeholder="VD: 98 (chuẩn 95 - 100%)"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      value={spo2}
                      onChangeText={setSpo2}
                    />
                    <Text style={styles.unitSuffix}>%</Text>
                  </View>
                </View>
              )}

              {vitalType === 'other' && (
                <View>
                  <View style={styles.inputRow}>
                    <Text style={styles.inputSubLabel}>Tên loại đo (*)</Text>
                    <View style={styles.underlineInputContainer}>
                      <TextInput
                        style={[styles.underlineInput, { flex: 1 }]}
                        placeholder="VD: Chu vi vòng eo, Axit Uric, Cholesterol..."
                        placeholderTextColor={colors.textMuted}
                        value={customVitalName}
                        onChangeText={setCustomVitalName}
                      />
                    </View>
                  </View>

                  <View style={styles.hairlineDivider} />

                  <View style={styles.inputRow}>
                    <Text style={styles.inputSubLabel}>Kết quả / Chỉ số (*)</Text>
                    <View style={styles.underlineInputContainer}>
                      <TextInput
                        style={[styles.underlineInput, { flex: 1 }]}
                        placeholder="VD: 75 cm, 360 µmol/L, 5.2 mmol/L..."
                        placeholderTextColor={colors.textMuted}
                        value={customVitalValue}
                        onChangeText={setCustomVitalValue}
                      />
                    </View>
                  </View>

                  <View style={styles.customNoticeBox}>
                    <Text style={styles.customNoticeText}>
                      ℹ️ Loại chỉ số tùy chỉnh này được lưu và hiển thị chi tiết trong danh sách Lịch sử ghi nhận.
                    </Text>
                  </View>
                </View>
              )}

              <View style={styles.hairlineDivider} />

              <View style={styles.inputRow}>
                <Text style={styles.inputSubLabel}>Ghi chú</Text>
                <View style={styles.underlineInputContainer}>
                  <TextInput
                    style={[styles.underlineInput, { flex: 1 }]}
                    placeholder="Nhập ghi chú thêm..."
                    placeholderTextColor={colors.textMuted}
                    value={notes}
                    onChangeText={setNotes}
                  />
                </View>
              </View>
            </View>

            {/* LIVE EARLY WARNING VALIDATION BANNER (Cảnh báo sớm chuẩn WHO) */}
            {(() => {
              if (vitalType === 'blood_pressure') {
                const s = parseFloat(systolicBp);
                const d = parseFloat(diastolicBp);
                if (!isNaN(s) && !isNaN(d)) {
                  if (s >= 180 || d >= 120) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#FEE2E2', borderColor: '#EF4444' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#B91C1C' }]}>🚨 CẢNH BÁO KHẨN CẤP: TĂNG HUYẾT ÁP CẤP CỨU!</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#7F1D1D' }]}>
                          Chỉ số {s}/{d} mmHg rơi vào ngưỡng nguy kịch. Hãy ngồi nghỉ ngơi ngay tại chỗ và liên hệ cơ sở y tế hoặc cấp cứu 115 ngay!
                        </Text>
                      </View>
                    );
                  }
                  if (s >= 140 || d >= 90) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#FFEDD5', borderColor: '#F97316' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#C2410C' }]}>⚠️ CẢNH BÁO SỚM: Tăng Huyết Áp Độ 2</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#7C2D12' }]}>
                          Huyết áp {s}/{d} mmHg ở mức cao báo động. Cần uống thuốc hạ áp theo đúng đơn và theo dõi lại sau 30 phút.
                        </Text>
                      </View>
                    );
                  }
                  if (s >= 130 || d >= 80) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#FEF9C3', borderColor: '#EAB308' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#A16207' }]}>⚡ Tiền Tăng Huyết Áp (Cảnh báo nhẹ)</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#713F12' }]}>
                          Chỉ số {s}/{d} mmHg chớm vượt ngưỡng tối ưu. Nên hạn chế muối, tránh căng thẳng và vận động vừa sức.
                        </Text>
                      </View>
                    );
                  }
                  if (s >= 90 && d >= 60) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#DCFCE7', borderColor: '#22C55E' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#15803D' }]}>✅ Huyết Áp Lý Tưởng (Chuẩn WHO)</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#14532D' }]}>
                          Chỉ số {s}/{d} mmHg hoàn toàn nằm trong khoảng an toàn tối ưu cho tim mạch.
                        </Text>
                      </View>
                    );
                  }
                  if (s < 90 || d < 60) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#E0F2FE', borderColor: '#0284C7' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#0369A1' }]}>ℹ️ Huyết Áp Thấp / Tụt Huyết Áp</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#075985' }]}>
                          Chỉ số {s}/{d} mmHg dưới mức bình thường. Uống một ly nước ấm/trà gừng, nằm nghỉ kê chân cao hơn đầu.
                        </Text>
                      </View>
                    );
                  }
                }
              }

              if (vitalType === 'heart_rate') {
                const hr = parseFloat(heartRate);
                if (!isNaN(hr)) {
                  if (hr > 130 || hr < 48) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#FEE2E2', borderColor: '#EF4444' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#B91C1C' }]}>🚨 Nhịp Tim Bất Thường Nguy Hiểm ({hr} BPM)</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#7F1D1D' }]}>
                          Tần số nhịp tim lúc nghỉ quá nhanh hoặc quá chậm nguy hiểm. Cần nằm nghỉ và đi khám tim mạch nếu triệu chứng kéo dài.
                        </Text>
                      </View>
                    );
                  }
                  if (hr > 100 || hr < 60) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#FEF9C3', borderColor: '#EAB308' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#A16207' }]}>⚠️ Nhịp Tim Ngoài Ngưỡng Chuẩn ({hr} BPM)</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#713F12' }]}>
                          Khoảng nhịp xoang chuẩn lúc nghỉ là 60 - 100 BPM. Tránh chất kích thích và đo lại sau 5 phút.
                        </Text>
                      </View>
                    );
                  }
                  return (
                    <View style={[styles.earlyWarningCard, { backgroundColor: '#DCFCE7', borderColor: '#22C55E' }]}>
                      <Text style={[styles.earlyWarningTitle, { color: '#15803D' }]}>✅ Nhịp Tim Bình Thường ({hr} BPM)</Text>
                      <Text style={[styles.earlyWarningDesc, { color: '#14532D' }]}>
                        Nhịp đập tim đều đặn và khỏe mạnh (60 - 100 nhịp/phút).
                      </Text>
                    </View>
                  );
                }
              }

              if (vitalType === 'spo2') {
                const o2 = parseFloat(spo2);
                if (!isNaN(o2)) {
                  if (o2 < 90) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#FEE2E2', borderColor: '#EF4444' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#B91C1C' }]}>🚨 NGUY HIỂM: SpO2 Dưới 90% (Suy Hô Hấp)</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#7F1D1D' }]}>
                          Mức oxy máu nghiêm trọng. Cần cho bệnh nhân thở oxy và đưa đến phòng cấp cứu gần nhất!
                        </Text>
                      </View>
                    );
                  }
                  if (o2 <= 94) {
                    return (
                      <View style={[styles.earlyWarningCard, { backgroundColor: '#FEF9C3', borderColor: '#EAB308' }]}>
                        <Text style={[styles.earlyWarningTitle, { color: '#A16207' }]}>⚠️ Cảnh Báo: Thiếu Oxy Nhẹ/Vừa (SpO2 {o2}%)</Text>
                        <Text style={[styles.earlyWarningDesc, { color: '#713F12' }]}>
                          Ngồi thẳng, hít thở sâu, làm ấm bàn tay và kiểm tra lại vị trí kẹp máy đo.
                        </Text>
                      </View>
                    );
                  }
                  return (
                    <View style={[styles.earlyWarningCard, { backgroundColor: '#DCFCE7', borderColor: '#22C55E' }]}>
                      <Text style={[styles.earlyWarningTitle, { color: '#15803D' }]}>✅ SpO2 Tối Ưu ({o2}%)</Text>
                      <Text style={[styles.earlyWarningDesc, { color: '#14532D' }]}>
                        Nồng độ oxy hòa tan trong máu rất tốt (chuẩn 95 - 100%).
                      </Text>
                    </View>
                  );
                }
              }

              return null;
            })()}

            <View style={styles.actionButtonContainer}>
              <TouchableOpacity
                style={[styles.saveButton, loading && styles.disabledButton]}
                onPress={handleSubmit}
                activeOpacity={0.8}
                disabled={loading}
              >
                <Text style={styles.saveButtonText}>
                  {loading ? 'Đang lưu...' : initialData ? 'Cập nhật' : 'Lưu'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {/* DROPDOWN & PICKER MODAL */}
      {pickerType !== null && (
        <Modal transparent animationType="fade" visible={true} onRequestClose={() => setPickerType(null)}>
          <TouchableOpacity
            style={styles.pickerOverlay}
            activeOpacity={1}
            onPress={() => setPickerType(null)}
          >
            <TouchableWithoutFeedback>
              <View style={styles.pickerSheet}>
                <View style={styles.pickerHeader}>
                  <Text style={styles.pickerTitle}>
                    {pickerType === 'member' && 'Chọn thành viên'}
                    {pickerType === 'vitalType' && 'Chọn loại chỉ số'}
                    {pickerType === 'glucose' && 'Chọn loại đo đường huyết'}
                    {pickerType === 'date' && 'Chọn ngày đo (Lịch trực quan)'}
                    {pickerType === 'time' && 'Chọn giờ đo (Kiểu iPhone)'}
                  </Text>
                  <TouchableOpacity onPress={() => setPickerType(null)}>
                    <Text style={styles.pickerCloseText}>Đóng</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ maxHeight: 380 }}>
                  {pickerType === 'member' &&
                    families.map((item) => (
                      <TouchableOpacity
                        key={item.member_id}
                        style={[
                          styles.pickerOption,
                          selectedMember?.memberId === item.member_id && styles.pickerOptionActive,
                        ]}
                        onPress={() => handleSelectMember(item)}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            selectedMember?.memberId === item.member_id && styles.pickerOptionTextActive,
                          ]}
                        >
                          {item.display_name} ({item.relationship || item.role})
                        </Text>
                        {selectedMember?.memberId === item.member_id && (
                          <Text style={styles.checkmarkIcon}>✓</Text>
                        )}
                      </TouchableOpacity>
                    ))}

                  {pickerType === 'vitalType' &&
                    VITAL_TYPES.map((v) => (
                      <TouchableOpacity
                        key={v.key}
                        style={[
                          styles.pickerOption,
                          vitalType === v.key && styles.pickerOptionActive,
                        ]}
                        onPress={() => {
                          setVitalType(v.key);
                          setPickerType(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            vitalType === v.key && styles.pickerOptionTextActive,
                          ]}
                        >
                          {v.label} ({v.unit})
                        </Text>
                        {vitalType === v.key && <Text style={styles.checkmarkIcon}>✓</Text>}
                      </TouchableOpacity>
                    ))}

                  {pickerType === 'glucose' &&
                    GLUCOSE_OPTIONS.map((g) => (
                      <TouchableOpacity
                        key={g.key}
                        style={[
                          styles.pickerOption,
                          glucoseState === g.key && styles.pickerOptionActive,
                        ]}
                        onPress={() => {
                          setGlucoseState(g.key);
                          setPickerType(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            glucoseState === g.key && styles.pickerOptionTextActive,
                          ]}
                        >
                          {g.label}
                        </Text>
                        {glucoseState === g.key && <Text style={styles.checkmarkIcon}>✓</Text>}
                      </TouchableOpacity>
                    ))}

                  {pickerType === 'date' && (
                    <CalendarPicker
                      value={formatDateISO(measuredAt)}
                      maxDate={formatDateISO(new Date())}
                      onDateChange={(dateStr) => {
                        const todayStr = formatDateISO(new Date());
                        if (dateStr > todayStr) {
                          Alert.alert('Ngày không hợp lệ', 'Không thể chọn ngày trong tương lai.');
                          return;
                        }
                        const parts = dateStr.split('-').map(Number);
                        const updated = new Date(parts[0], parts[1] - 1, parts[2], measuredAt.getHours(), measuredAt.getMinutes());
                        const now = new Date();
                        if (updated.getTime() > now.getTime()) {
                          updated.setHours(now.getHours(), now.getMinutes(), 0, 0);
                        }
                        setMeasuredAt(updated);
                        setPickerType(null);
                      }}
                    />
                  )}

                  {pickerType === 'time' && renderiOSAlarmWheel()}
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </TouchableOpacity>
        </Modal>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  modalContainer: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeButton: {
    padding: spacing.xs,
  },
  closeIcon: {
    fontSize: 18,
    color: '#64748B',
  },
  scrollView: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  sectionHeaderContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: spacing.lg,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    minHeight: 48,
  },
  infoLabel: {
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '500',
  },
  requiredStar: {
    color: '#EF4444',
  },
  infoValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoValueText: {
    fontSize: 15,
    color: '#129477',
    fontWeight: '600',
  },
  infoValueHighlight: {
    fontSize: 15,
    color: '#129477',
    fontWeight: '700',
  },
  dropdownChevron: {
    fontSize: 14,
    color: '#94A3B8',
    marginLeft: spacing.xs,
  },
  hairlineDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
  },
  valueCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: spacing.lg,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inputRow: {
    paddingVertical: spacing.md,
  },
  dualInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputSubLabel: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: spacing.xs,
    fontWeight: '500',
  },
  underlineInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  underlineInput: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '600',
    paddingVertical: spacing.xs,
    flex: 1,
  },
  unitSuffix: {
    fontSize: 14,
    color: '#94A3B8',
    marginLeft: spacing.xs,
    fontWeight: '500',
  },
  actionButtonContainer: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
  },
  saveButton: {
    backgroundColor: '#129477',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.md,
    maxHeight: '75%',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    marginBottom: spacing.xs,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  pickerCloseText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#129477',
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  pickerOptionActive: {
    backgroundColor: '#E8F5E9',
    borderRadius: 8,
  },
  pickerOptionText: {
    fontSize: 15,
    color: '#0F172A',
  },
  pickerOptionTextActive: {
    color: '#129477',
    fontWeight: '700',
  },
  checkmarkIcon: {
    fontSize: 16,
    fontWeight: '700',
    color: '#129477',
  },
  // Wheel Time Picker Styles
  alarmWheelContainer: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  alarmWheelTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  alarmWheelBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 220,
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    position: 'relative',
    overflow: 'hidden',
  },
  alarmWheelHighlight: {
    position: 'absolute',
    top: 88,
    left: 16,
    right: 16,
    height: 44,
    backgroundColor: '#E8F5E9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  alarmWheelColumn: {
    flex: 1,
    height: 220,
    alignItems: 'center',
  },
  alarmWheelSeparator: {
    fontSize: 28,
    fontWeight: '700',
    color: '#129477',
    marginHorizontal: 8,
    zIndex: 10,
  },
  alarmWheelItem: {
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  alarmWheelItemText: {
    fontSize: 20,
    fontWeight: '400',
    color: '#94A3B8',
  },
  alarmWheelItemTextSelected: {
    fontSize: 24,
    fontWeight: '700',
    color: '#129477',
  },
  confirmAlarmBtn: {
    backgroundColor: '#129477',
    borderRadius: 14,
    height: 48,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  confirmAlarmBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  earlyWarningCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  earlyWarningTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  earlyWarningDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  customNoticeBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    marginBottom: 4,
  },
  customNoticeText: {
    fontSize: 12,
    color: '#166534',
    lineHeight: 17,
  },
  modeTabsBar: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: 4,
    padding: 4,
    borderRadius: 12,
  },
  modeTabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  modeTabTextActive: {
    color: '#129477',
    fontWeight: '700',
  },
  smartModeCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  smartModeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  smartModeSub: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 12,
  },
  liveMicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#129477',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 10,
  },
  liveMicBtnRecording: {
    backgroundColor: '#DC2626',
  },
  liveMicEmoji: {
    fontSize: 24,
  },
  liveMicTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  liveMicDesc: {
    color: '#E2E8F0',
    fontSize: 11,
    marginTop: 2,
  },
  voiceInputBoxWrap: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
  },
  voiceTranscriptInput: {
    fontSize: 14,
    color: '#0F172A',
    minHeight: 42,
    textAlignVertical: 'top',
  },
  voiceApplyChip: {
    alignSelf: 'flex-end',
    backgroundColor: '#0D9488',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 6,
  },
  voiceApplyChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sampleVoiceTag: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
  },
  sampleVoiceTagText: {
    fontSize: 11,
    color: '#0F766E',
    fontWeight: '600',
  },
  cameraBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cameraActionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  extractingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: '#F0FDFA',
    padding: 10,
    borderRadius: 10,
  },
  extractingText: {
    flex: 1,
    fontSize: 12,
    color: '#0F766E',
    fontWeight: '600',
  },
  capturedPreviewWrap: {
    marginTop: 10,
    borderRadius: 12,
    overflow: 'hidden',
    height: 140,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  capturedPreviewImg: {
    width: '100%',
    height: '100%',
  },
  aiStatusBannerBox: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  aiStatusBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
  },
});
