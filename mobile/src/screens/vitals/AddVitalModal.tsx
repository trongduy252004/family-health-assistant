import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { useFamily } from '../../context/FamilyContext';
import { useToast } from '../../context/ToastContext';
import { vitalsService } from '../../api/vitals.service';
import { VitalSign, GlucoseState, TempLocation, MyFamilyItem } from '../../types';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { CalendarPicker } from '../../components/common/CalendarPicker';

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
  | 'height';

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
];

const GLUCOSE_OPTIONS: { key: GlucoseState; label: string }[] = [
  { key: 'fasting', label: 'Lúc đói' },
  { key: 'before_meal', label: 'Trước ăn' },
  { key: 'after_meal', label: 'Sau ăn' },
  { key: 'before_sleep', label: 'Trước khi ngủ' },
  { key: 'other', label: 'Khác' },
];

const TEMP_LOCATION_OPTIONS: { key: TempLocation; label: string }[] = [
  { key: 'mouth', label: 'Miệng' },
  { key: 'axillary', label: 'Nách' },
  { key: 'ear', label: 'Tai' },
  { key: 'forehead', label: 'Trán' },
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
  const [tempLocation, setTempLocation] = useState<TempLocation>('axillary');
  const [heartRate, setHeartRate] = useState('');
  const [spo2, setSpo2] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);

  // Dropdown Picker Modals
  const [pickerType, setPickerType] = useState<
    'member' | 'vitalType' | 'glucose' | 'tempLocation' | 'date' | 'time' | null
  >(null);

  // Calendar matrix state
  const [calMonth, setCalMonth] = useState(new Date().getMonth() + 1);
  const [calYear, setCalYear] = useState(new Date().getFullYear());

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
    }
  }, [activeMember, visible]);

  useEffect(() => {
    if (!visible) {
      setLoading(false);
    }
  }, [visible]);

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
        setNotes(initialData.notes || '');

        if (sys || dia) {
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
        setNotes('');
        setMeasuredAt(new Date());
      }
    }
  }, [initialData, visible]);

  // Formatters
  const formatDateOnly = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  };

  const formatTimeOnly = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openDatePicker = () => {
    setCalMonth(measuredAt.getMonth() + 1);
    setCalYear(measuredAt.getFullYear());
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
  const currentTempLocOption = TEMP_LOCATION_OPTIONS.find((t) => t.key === tempLocation) || TEMP_LOCATION_OPTIONS[0];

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

    if (loading) return;

    setLoading(true);
    try {
      const payload = {
        familyMemberId: selectedMember.memberId,
        weight: vitalType === 'weight' && weight ? Number(weight) : undefined,
        height: vitalType === 'height' && height ? Number(height) : undefined,
        systolicBp: vitalType === 'blood_pressure' && systolicBp ? Number(systolicBp) : undefined,
        diastolicBp: vitalType === 'blood_pressure' && diastolicBp ? Number(diastolicBp) : undefined,
        bloodGlucose: vitalType === 'blood_glucose' && bloodGlucose ? Number(bloodGlucose) : undefined,
        glucoseState: vitalType === 'blood_glucose' ? glucoseState : undefined,
        temperature: vitalType === 'temperature' && temperature ? Number(temperature) : undefined,
        tempLocation: vitalType === 'temperature' ? currentTempLocOption.label : undefined,
        heartRate: vitalType === 'heart_rate' && heartRate ? Number(heartRate) : undefined,
        spO2: vitalType === 'spo2' && spo2 ? Number(spo2) : undefined,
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

  // Visual Calendar Matrix Generator (Same as AddReminderModal)
  const renderCalendarMatrix = () => {
    const firstDay = new Date(calYear, calMonth - 1, 1).getDay(); // 0 = Sun
    const totalDays = new Date(calYear, calMonth, 0).getDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push(d);
    }

    const handlePrevMonth = () => {
      if (calMonth === 1) {
        setCalMonth(12);
        setCalYear(calYear - 1);
      } else {
        setCalMonth(calMonth - 1);
      }
    };

    const handleNextMonth = () => {
      if (calMonth === 12) {
        setCalMonth(1);
        setCalYear(calYear + 1);
      } else {
        setCalMonth(calMonth + 1);
      }
    };

    const handleSelectDay = (dayNum: number) => {
      const selected = new Date(
        calYear,
        calMonth - 1,
        dayNum,
        measuredAt.getHours(),
        measuredAt.getMinutes()
      );
      setMeasuredAt(selected);
      setPickerType(null);
    };

    return (
      <View style={styles.calendarContainer}>
        <View style={styles.calHeaderNav}>
          <TouchableOpacity onPress={handlePrevMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.calHeaderTitle}>
            Tháng {calMonth}, {calYear}
          </Text>
          <TouchableOpacity onPress={handleNextMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.calWeekDaysRow}>
          {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((w, idx) => (
            <Text key={idx} style={styles.calWeekDayText}>
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.calGrid}>
          {cells.map((dayNum, idx) => {
            if (dayNum === null) {
              return <View key={idx} style={styles.calCellEmpty} />;
            }

            const isSelected =
              measuredAt.getDate() === dayNum &&
              measuredAt.getMonth() + 1 === calMonth &&
              measuredAt.getFullYear() === calYear;

            return (
              <TouchableOpacity
                key={idx}
                style={[styles.calCell, isSelected && styles.calCellSelected]}
                onPress={() => handleSelectDay(dayNum)}
              >
                <Text style={[styles.calCellText, isSelected && styles.calCellTextSelected]}>
                  {dayNum}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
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

          <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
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

                  <View style={styles.hairlineDivider} />

                  <TouchableOpacity
                    style={styles.infoRow}
                    activeOpacity={0.7}
                    onPress={() => setPickerType('tempLocation')}
                  >
                    <Text style={styles.infoLabel}>Vị trí đo</Text>
                    <View style={styles.infoValueContainer}>
                      <Text style={styles.infoValueText}>{currentTempLocOption.label}</Text>
                      <Text style={styles.dropdownChevron}>▾</Text>
                    </View>
                  </TouchableOpacity>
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
                    {pickerType === 'tempLocation' && 'Chọn vị trí đo nhiệt độ'}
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

                  {pickerType === 'tempLocation' &&
                    TEMP_LOCATION_OPTIONS.map((t) => (
                      <TouchableOpacity
                        key={t.key}
                        style={[
                          styles.pickerOption,
                          tempLocation === t.key && styles.pickerOptionActive,
                        ]}
                        onPress={() => {
                          setTempLocation(t.key);
                          setPickerType(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.pickerOptionText,
                            tempLocation === t.key && styles.pickerOptionTextActive,
                          ]}
                        >
                          {t.label}
                        </Text>
                        {tempLocation === t.key && <Text style={styles.checkmarkIcon}>✓</Text>}
                      </TouchableOpacity>
                    ))}

                  {pickerType === 'date' && (
                    <CalendarPicker
                      value={`${measuredAt.getFullYear()}-${String(measuredAt.getMonth() + 1).padStart(2, '0')}-${String(measuredAt.getDate()).padStart(2, '0')}`}
                      onDateChange={(dateStr) => {
                        const parts = dateStr.split('-').map(Number);
                        const updated = new Date(parts[0], parts[1] - 1, parts[2], measuredAt.getHours(), measuredAt.getMinutes());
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
  // Calendar Matrix Styles
  calendarContainer: {
    paddingVertical: 8,
  },
  calHeaderNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingBottom: 12,
  },
  calHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  calNavArrow: {
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  calNavArrowText: {
    fontSize: 22,
    fontWeight: '600',
    color: '#129477',
  },
  calWeekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    marginBottom: 8,
  },
  calWeekDayText: {
    width: 36,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  calCellEmpty: {
    width: `${100 / 7}%`,
    height: 40,
  },
  calCell: {
    width: `${100 / 7}%`,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  calCellSelected: {
    backgroundColor: '#129477',
  },
  calCellText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0F172A',
  },
  calCellTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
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
});
