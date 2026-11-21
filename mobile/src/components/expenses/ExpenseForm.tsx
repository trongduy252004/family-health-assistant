import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  TextInput,
  ScrollView,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CalendarPicker } from '../common/CalendarPicker';

import { AppIcon } from '../common/AppIcon';
export interface ExpenseFormValues {
  category: string;
  amount: number;
  expenseDate: string; // YYYY-MM-DD
  notes?: string;
  receiptUrl?: string;
}

export interface ExpenseFormProps {
  initialValues?: Partial<ExpenseFormValues>;
  onSubmit: (values: ExpenseFormValues) => Promise<void> | void;
  onBack?: () => void;
  loading?: boolean;
}

const EXPENSE_CATEGORIES = [
  'Khám bệnh',
  'Mua thuốc',
  'Xét nghiệm',
  'Tiền viện phí',
  'Tiêm phòng',
  'Thiết bị y tế',
  'Bảo hiểm',
  'Khác',
];

// Helper to format number to Vietnamese currency string (e.g. 50000 -> 50.000 đ)
const formatVNDCurrency = (value: string | number): string => {
  if (!value) return '';
  const numStr = String(value).replace(/\D/g, '');
  if (!numStr) return '';
  const formatted = parseInt(numStr, 10).toLocaleString('vi-VN');
  return `${formatted} đ`;
};

// Helper to format Date to DD/MM/YYYY
const formatDateDisplay = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

// Get today ISO string YYYY-MM-DD
const getTodayISO = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const ExpenseForm: React.FC<ExpenseFormProps> = ({
  initialValues,
  onSubmit,
  onBack,
  loading = false,
}) => {
  const [category, setCategory] = useState<string>(initialValues?.category || 'Khám bệnh');
  const [rawAmount, setRawAmount] = useState<string>(
    initialValues?.amount ? String(initialValues.amount) : ''
  );
  const [displayAmount, setDisplayAmount] = useState<string>(
    initialValues?.amount ? formatVNDCurrency(initialValues.amount) : ''
  );
  const [expenseDate, setExpenseDate] = useState<string>(
    initialValues?.expenseDate || getTodayISO()
  );
  const [notes, setNotes] = useState<string>(initialValues?.notes || '');
  const [receiptUrl, setReceiptUrl] = useState<string | undefined>(initialValues?.receiptUrl);
  const [fileName, setFileName] = useState<string>('');

  // Modals
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);
  const [showDatePickerModal, setShowDatePickerModal] = useState<boolean>(false);
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);

  // Validation errors
  const [amountError, setAmountError] = useState<string>('');
  const [dateError, setDateError] = useState<string>('');

  // Handle amount input change with currency formatting
  const handleAmountChange = (text: string) => {
    setAmountError('');
    const numericStr = text.replace(/\D/g, '');
    setRawAmount(numericStr);
    setDisplayAmount(numericStr ? formatVNDCurrency(numericStr) : '');
  };

  // Image Picker options
  const handlePickCamera = async () => {
    setShowUploadModal(false);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        alert('Cần cấp quyền truy cập máy ảnh để chụp ảnh hóa đơn.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.5,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const uri = result.assets[0].uri;
        const base64 = result.assets[0].base64;
        setReceiptUrl(base64 ? `data:image/jpeg;base64,${base64}` : uri);
        setFileName('Hoa_don_chup_anh.jpg');
      }
    } catch (e) {
      console.warn('Camera error:', e);
    }
  };

  const handlePickLibrary = async () => {
    setShowUploadModal(false);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        alert('Cần cấp quyền truy cập thư viện ảnh.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.5,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const uri = result.assets[0].uri;
        const base64 = result.assets[0].base64;
        setReceiptUrl(base64 ? `data:image/jpeg;base64,${base64}` : uri);
        setFileName(result.assets[0].fileName || 'Hoa_don_thu_vien.jpg');
      }
    } catch (e) {
      console.warn('Library error:', e);
    }
  };

  // Submit Handler
  const handleFormSubmit = async () => {
    let hasError = false;

    const numAmount = parseInt(rawAmount, 10);
    if (!rawAmount || isNaN(numAmount)) {
      setAmountError('Vui lòng nhập số tiền');
      hasError = true;
    } else if (numAmount <= 0) {
      setAmountError('Số tiền phải lớn hơn 0');
      hasError = true;
    }

    if (!expenseDate) {
      setDateError('Vui lòng chọn ngày giao dịch');
      hasError = true;
    }

    if (hasError) return;

    await onSubmit({
      category,
      amount: numAmount,
      expenseDate,
      notes: notes.trim() || undefined,
      receiptUrl,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.screenBackground}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header section */}
        <View style={styles.headerRow}>
          {onBack ? (
            <TouchableOpacity style={styles.backCircleBtn} onPress={onBack} activeOpacity={0.7}>
              <Text style={styles.backArrowIcon}>‹</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}

          <Text style={styles.headerTitleText}>Nhập chi phí</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Main Card Container */}
        <View style={styles.mainCard}>
          {/* FIELD 1: Chọn loại chi phí */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Chọn loại chi phí</Text>
            <TouchableOpacity
              style={styles.dropdownBox}
              onPress={() => setShowCategoryModal(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.dropdownValueText}>{category}</Text>
              <Text style={styles.dropdownArrowIcon}>▾</Text>
            </TouchableOpacity>
          </View>

          {/* FIELD 2: Số tiền */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>
              Số tiền <Text style={styles.requiredStar}>*</Text>
            </Text>

            <TextInput
              style={[styles.textInputBox, amountError ? styles.inputErrorBorder : null]}
              placeholder="Nhập số tiền (đ)"
              placeholderTextColor="#9CA3AF"
              keyboardType="numeric"
              value={displayAmount}
              onChangeText={handleAmountChange}
            />

            {amountError ? <Text style={styles.errorText}>{amountError}</Text> : null}
          </View>

          {/* FIELD 3: Ngày giao dịch */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>
              Ngày giao dịch <Text style={styles.requiredStar}>*</Text>
            </Text>

            <TouchableOpacity
              style={[styles.dropdownBox, dateError ? styles.inputErrorBorder : null]}
              onPress={() => setShowDatePickerModal(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.dropdownValueText}>{formatDateDisplay(expenseDate)}</Text>
              <AppIcon name="calendar-month-outline" style={styles.calendarIcon} standalone />
            </TouchableOpacity>

            {dateError ? <Text style={styles.errorText}>{dateError}</Text> : null}
          </View>

          {/* FIELD 4: Ghi chú */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Ghi chú</Text>

            <TextInput
              style={[styles.textInputBox, styles.textareaBox]}
              placeholder="Nội dung ghi chú"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              value={notes}
              onChangeText={setNotes}
              textAlignVertical="top"
            />
          </View>

          {/* FIELD 5: Đính kèm hóa đơn */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Đính kèm hóa đơn</Text>

            {receiptUrl ? (
              <View style={styles.previewContainer}>
                {receiptUrl.startsWith('data:image') || receiptUrl.startsWith('http') || receiptUrl.startsWith('file') ? (
                  <Image source={{ uri: receiptUrl }} style={styles.previewImage} resizeMode="cover" />
                ) : (
                  <View style={styles.fileBox}>
                    <AppIcon name="file-document-outline" style={styles.fileIcon} standalone />
                    <Text style={styles.fileNameText} numberOfLines={1}>
                      {fileName || 'Tệp hóa đơn đã chọn'}
                    </Text>
                  </View>
                )}

                <View style={styles.previewActionsRow}>
                  <TouchableOpacity
                    style={styles.changeFileBtn}
                    onPress={() => setShowUploadModal(true)}
                  >
                    <Text style={styles.changeFileText}>Thay đổi</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.removeFileBtn}
                    onPress={() => {
                      setReceiptUrl(undefined);
                      setFileName('');
                    }}
                  >
                    <Text style={styles.removeFileText}>Xóa tệp</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.uploadDashedBox}
                onPress={() => setShowUploadModal(true)}
                activeOpacity={0.7}
              >
                <View style={styles.uploadIconCircle}>
                  <AppIcon name="camera-outline" style={styles.uploadIconText} standalone />
                </View>
                <Text style={styles.uploadMainText}>Chọn ảnh hoặc tệp</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* FIELD 6: Nút "Lưu chi phí" */}
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleFormSubmit}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.submitButtonText}>Lưu chi phí</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Modal Chọn loại chi phí */}
      <Modal
        visible={showCategoryModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCategoryModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowCategoryModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.categoryModalCard}>
              <Text style={styles.modalCardTitle}>Chọn loại chi phí</Text>
              <ScrollView style={{ maxHeight: 320 }}>
                {EXPENSE_CATEGORIES.map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={[
                      styles.categoryOptionItem,
                      category === item && styles.categoryOptionActive,
                    ]}
                    onPress={() => {
                      setCategory(item);
                      setShowCategoryModal(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.categoryOptionText,
                        category === item && styles.categoryOptionTextActive,
                      ]}
                    >
                      {item}
                    </Text>
                    {category === item && <AppIcon name="check" style={styles.checkmarkIcon} standalone />}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Modal Chọn ngày giao dịch (CalendarPicker) */}
      <Modal
        visible={showDatePickerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDatePickerModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowDatePickerModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.datePickerModalCard}>
              <CalendarPicker
                value={expenseDate}
                locale="vi"
                onDateChange={(selectedDateStr) => {
                  setExpenseDate(selectedDateStr);
                  setDateError('');
                  setShowDatePickerModal(false);
                }}
              />
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Modal Chọn nguồn Hóa đơn (Camera / Thư viện) */}
      <Modal
        visible={showUploadModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUploadModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowUploadModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.uploadModalCard}>
              <Text style={styles.modalCardTitle}>Đính kèm hóa đơn y tế</Text>

              <TouchableOpacity style={styles.uploadOptionRow} onPress={handlePickCamera}>
                <AppIcon name="camera-outline" style={styles.uploadOptionIcon} standalone />
                <Text style={styles.uploadOptionText}>Chụp ảnh bằng máy ảnh</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.uploadOptionRow} onPress={handlePickLibrary}>
                <AppIcon name="image-outline" style={styles.uploadOptionIcon} standalone />
                <Text style={styles.uploadOptionText}>Chọn ảnh từ thư viện</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelUploadBtn}
                onPress={() => setShowUploadModal(false)}
              >
                <Text style={styles.cancelUploadText}>Hủy</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screenBackground: {
    flex: 1,
    backgroundColor: '#F0FDF4', // Very light green background
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 44 : 20,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#DCFCE7', // Light green circle
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrowIcon: {
    fontSize: 26,
    color: '#059669',
    fontWeight: '300',
    marginTop: -2,
  },
  headerTitleText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  requiredStar: {
    color: '#EF4444',
    fontWeight: '700',
  },
  dropdownBox: {
    height: 48,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownValueText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
  },
  dropdownArrowIcon: {
    fontSize: 14,
    color: '#6B7280',
  },
  calendarIcon: {
    fontSize: 18,
  },
  textInputBox: {
    height: 48,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
  },
  textareaBox: {
    height: 80,
    paddingTop: 12,
    paddingBottom: 12,
  },
  inputErrorBorder: {
    borderColor: '#EF4444',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#EF4444',
    marginTop: 4,
  },
  uploadDashedBox: {
    height: 100,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#9CA3AF',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  uploadIconText: {
    fontSize: 18,
  },
  uploadMainText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4B5563',
  },
  previewContainer: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  previewImage: {
    width: '100%',
    height: 140,
    borderRadius: 8,
    marginBottom: 10,
  },
  fileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  fileIcon: {
    fontSize: 24,
    marginRight: 8,
  },
  fileNameText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  previewActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  changeFileBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#E0F2FE',
    marginRight: 8,
  },
  changeFileText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0284C7',
  },
  removeFileBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
  },
  removeFileText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
  submitButton: {
    height: 50,
    backgroundColor: '#10B981', // Primary green
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  // Modal Overlay & Cards
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  categoryModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  datePickerModalCard: {
    width: '100%',
    maxWidth: 340,
  },
  uploadModalCard: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  modalCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 14,
    textAlign: 'center',
  },
  categoryOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  categoryOptionActive: {
    backgroundColor: '#ECFDF5',
    borderRadius: 8,
  },
  categoryOptionText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#374151',
  },
  categoryOptionTextActive: {
    fontWeight: '700',
    color: '#059669',
  },
  checkmarkIcon: {
    fontSize: 16,
    fontWeight: '700',
    color: '#059669',
  },
  uploadOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  uploadOptionIcon: {
    fontSize: 22,
    marginRight: 12,
  },
  uploadOptionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
  },
  cancelUploadBtn: {
    marginTop: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelUploadText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6B7280',
  },
});
