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
import { vitalsService } from '../../api/vitals.service';
import { GlucoseState, TempLocation, MyFamilyItem } from '../../types';
import { colors, typography, spacing, borderRadius } from '../../theme';

interface AddVitalModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export type VitalType =
  | 'weight'
  | 'height'
  | 'blood_pressure'
  | 'blood_glucose'
  | 'temperature'
  | 'heart_rate';

interface VitalTypeOption {
  key: VitalType;
  label: string;
  unit: string;
}

const VITAL_TYPES: VitalTypeOption[] = [
  { key: 'weight', label: 'Cân nặng', unit: 'kg' },
  { key: 'height', label: 'Chiều cao', unit: 'cm' },
  { key: 'blood_pressure', label: 'Huyết áp', unit: 'mmHg' },
  { key: 'blood_glucose', label: 'Đường huyết', unit: 'mg/dL' },
  { key: 'temperature', label: 'Nhiệt độ', unit: '°C' },
  { key: 'heart_rate', label: 'Nhịp tim', unit: 'bpm' },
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
}) => {
  const { families, activeMember, setActiveMember } = useFamily();

  // Selected state
  const [selectedMember, setSelectedMember] = useState<{
    memberId: string;
    displayName: string;
  } | null>(null);

  const [vitalType, setVitalType] = useState<VitalType>('weight');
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
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);

  // Dropdown Picker Modals
  const [pickerType, setPickerType] = useState<
    'member' | 'vitalType' | 'glucose' | 'tempLocation' | 'dateTime' | null
  >(null);

  // Synchronize active member
  useEffect(() => {
    if (activeMember) {
      setSelectedMember({
        memberId: activeMember.memberId,
        displayName: activeMember.displayName,
      });
    }
  }, [activeMember, visible]);

  // Reset date on open
  useEffect(() => {
    if (visible) {
      setMeasuredAt(new Date());
    }
  }, [visible]);

  // Format date time: dd/mm/yyyy HH:mm
  const formatDateTime = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const day = pad(d.getDate());
    const month = pad(d.getMonth() + 1);
    const year = d.getFullYear();
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${day}/${month}/${year} ${hours}:${minutes}`;
  };

  const currentVitalOption = VITAL_TYPES.find((v) => v.key === vitalType) || VITAL_TYPES[0];
  const currentGlucoseOption = GLUCOSE_OPTIONS.find((g) => g.key === glucoseState) || GLUCOSE_OPTIONS[0];
  const currentTempLocOption = TEMP_LOCATION_OPTIONS.find((t) => t.key === tempLocation) || TEMP_LOCATION_OPTIONS[0];

  const handleSubmit = async () => {
    if (!selectedMember?.memberId) {
      Alert.alert('Thông báo', 'Vui lòng chọn thành viên cần đo sinh hiệu.');
      return;
    }

    // Validate inputs per vital type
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

    setLoading(true);
    try {
      await vitalsService.addVitalSign({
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
        notes: notes.trim() || undefined,
        measuredAt: measuredAt.toISOString(),
      });

      Alert.alert('Thành công', 'Đã lưu chỉ số sinh hiệu!');
      // Reset dynamic inputs
      setWeight('');
      setHeight('');
      setSystolicBp('');
      setDiastolicBp('');
      setBloodGlucose('');
      setTemperature('');
      setHeartRate('');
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
            <Text style={styles.headerTitle}>Đo sinh hiệu</Text>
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

              {/* Ngày giờ đo */}
              <TouchableOpacity
                style={styles.infoRow}
                activeOpacity={0.7}
                onPress={() => setPickerType('dateTime')}
              >
                <Text style={styles.infoLabel}>Ngày giờ đo</Text>
                <View style={styles.infoValueContainer}>
                  <Text style={styles.infoValueText}>{formatDateTime(measuredAt)}</Text>
                  <Text style={styles.dropdownChevron}>▾</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* SECTION 2: GIÁ TRỊ */}
            <View style={styles.sectionHeaderContainer}>
              <Text style={styles.sectionHeaderLabel}>GIÁ TRỊ</Text>
            </View>

            <View style={styles.valueCard}>
              {/* Input 1: Dynamic based on vitalType */}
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
                      placeholder="Nhập tần số nhịp tim"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      value={heartRate}
                      onChangeText={setHeartRate}
                    />
                    <Text style={styles.unitSuffix}>bpm</Text>
                  </View>
                </View>
              )}

              <View style={styles.hairlineDivider} />

              {/* Field Ghi chú */}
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

            {/* Action Button: full width in card feel with margin 17px */}
            <View style={styles.actionButtonContainer}>
              <TouchableOpacity
                style={[styles.saveButton, loading && styles.disabledButton]}
                onPress={handleSubmit}
                activeOpacity={0.8}
                disabled={loading}
              >
                <Text style={styles.saveButtonText}>
                  {loading ? 'Đang lưu...' : 'Lưu'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {/* DROPDOWN OPTIONS MODAL */}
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
                    {pickerType === 'dateTime' && 'Điều chỉnh ngày giờ đo'}
                  </Text>
                  <TouchableOpacity onPress={() => setPickerType(null)}>
                    <Text style={styles.pickerCloseText}>Đóng</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ maxHeight: 320 }}>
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

                  {pickerType === 'dateTime' && (
                    <View style={styles.dateTimeContainer}>
                      <TouchableOpacity
                        style={styles.quickDateOption}
                        onPress={() => {
                          setMeasuredAt(new Date());
                          setPickerType(null);
                        }}
                      >
                        <Text style={styles.quickDateText}>⏱ Bây giờ (Hiện tại)</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.quickDateOption}
                        onPress={() => {
                          const now = new Date();
                          now.setMinutes(now.getMinutes() - 15);
                          setMeasuredAt(now);
                          setPickerType(null);
                        }}
                      >
                        <Text style={styles.quickDateText}>🕒 15 phút trước</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.quickDateOption}
                        onPress={() => {
                          const now = new Date();
                          now.setHours(now.getHours() - 1);
                          setMeasuredAt(now);
                          setPickerType(null);
                        }}
                      >
                        <Text style={styles.quickDateText}>🕐 1 giờ trước</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.quickDateOption}
                        onPress={() => {
                          const yesterday = new Date();
                          yesterday.setDate(yesterday.getDate() - 1);
                          setMeasuredAt(yesterday);
                          setPickerType(null);
                        }}
                      >
                        <Text style={styles.quickDateText}>📅 Hôm qua cùng giờ</Text>
                      </TouchableOpacity>
                    </View>
                  )}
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
    fontWeight: '600',
    color: '#64748B',
  },
  scrollView: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingBottom: spacing.lg,
  },
  sectionHeaderContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 17,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  infoLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0F172A',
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
    fontWeight: '600',
    color: '#0F172A',
    marginRight: 6,
  },
  dropdownChevron: {
    fontSize: 14,
    color: '#8E8E93',
  },
  hairlineDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
    marginLeft: spacing.md,
  },
  valueCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 17,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  inputRow: {
    paddingVertical: 10,
  },
  dualInputRow: {
    flexDirection: 'row',
  },
  inputSubLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#8E8E93',
    marginBottom: 4,
  },
  underlineInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 6,
  },
  underlineInput: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
    paddingVertical: 2,
    flex: 1,
  },
  unitSuffix: {
    fontSize: 14,
    fontWeight: '500',
    color: '#8E8E93',
    marginLeft: 6,
  },
  actionButtonContainer: {
    marginTop: spacing.xl,
    paddingHorizontal: 17,
  },
  saveButton: {
    backgroundColor: '#129477',
    borderRadius: 12,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  // PICKER MODAL STYLES
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
    maxHeight: '60%',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.md,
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
    fontSize: 14,
    fontWeight: '600',
    color: '#129477',
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  pickerOptionActive: {
    backgroundColor: '#F0FDF4',
    paddingHorizontal: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  pickerOptionText: {
    fontSize: 15,
    color: '#334155',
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
  dateTimeContainer: {
    paddingVertical: spacing.sm,
  },
  quickDateOption: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  quickDateText: {
    fontSize: 15,
    color: '#0F172A',
    fontWeight: '500',
  },
});
