import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  TouchableWithoutFeedback,
  Image,
  Switch,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useFamily } from '../../context/FamilyContext';
import { useToast } from '../../context/ToastContext';
import { useSeniorMode } from '../../context/SeniorModeContext';
import { useThemeMode } from '../../context/ThemeContext';
import { authService } from '../../api/auth.service';
import { insuranceService } from '../../api/insurance.service';
import { HealthInsurance } from '../../types';
import { Button } from '../../components/common/Button';
import { Header } from '../../components/common/Header';
import { FamilyModal } from '../family/FamilyModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import { AddInsuranceModal } from '../expenses/AddInsuranceModal';
import { CalendarPicker } from '../../components/common/CalendarPicker';
import { navigate } from '../../navigation/RootNavigator';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { formatDateVN, parseVietnamDate } from '../../utils/datetime';

const normalizeBloodType = (bt?: string | null): string => {
  if (!bt) return 'O+';
  const trimmed = bt.trim().toUpperCase();
  if (['A', 'B', 'AB', 'O'].includes(trimmed)) return `${trimmed}+`;
  return trimmed;
};

export const ProfileScreen: React.FC = () => {
  const { user, refreshProfile, logout } = useAuth();
  const { activeMember, selfMember } = useFamily();
  const { showSuccess, showError } = useToast();
  const { isSeniorMode, toggleSeniorMode } = useSeniorMode();
  const { isDarkMode, toggleDarkMode, colors: themeColors } = useThemeMode();
  const [loading, setLoading] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [showAddInsuranceModal, setShowAddInsuranceModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showInsuranceImageModal, setShowInsuranceImageModal] = useState(false);
  const [insurance, setInsurance] = useState<HealthInsurance | null>(null);

  // Form fields
  const [fullName, setFullName] = useState(user?.fullName || user?.full_name || '');
  const [dateOfBirth, setDateOfBirth] = useState(() => {
    const raw = user?.dateOfBirth || user?.date_of_birth;
    const parsed = parseVietnamDate(raw);
    if (parsed) {
      const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
      return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
    }
    return '';
  });
  // Restrict gender to 2 options: 'male' | 'female'
  const [gender, setGender] = useState<'male' | 'female'>(
    user?.gender === 'female' ? 'female' : 'male'
  );
  const [bloodType, setBloodType] = useState(user?.bloodType || user?.blood_type || 'O');
  const [height, setHeight] = useState(user?.height ? String(user.height) : '');
  const [weight, setWeight] = useState(user?.weight ? String(user.weight) : '');
  const [allergies, setAllergies] = useState(user?.allergies || '');
  const [underlyingConditions, setUnderlyingConditions] = useState(
    user?.underlyingConditions || user?.underlying_conditions || ''
  );

  // Date Picker Modal State
  const [calendarViewMode, setCalendarViewMode] = useState<'days' | 'years'>('days');
  const [quickYearInput, setQuickYearInput] = useState('');

  const [dobDateObj, setDobDateObj] = useState<Date>(() => {
    const rawDob = user?.dateOfBirth || user?.date_of_birth;
    const parsed = parseVietnamDate(rawDob);
    return parsed || new Date(1995, 0, 1);
  });
  const [calMonth, setCalMonth] = useState(dobDateObj.getMonth() + 1);
  const [calYear, setCalYear] = useState(dobDateObj.getFullYear());

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || user.full_name || '');
      const rawDob = user.dateOfBirth || user.date_of_birth;
      if (rawDob) {
        const parsed = parseVietnamDate(rawDob);
        if (parsed) {
          const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
          const iso = `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
          setDateOfBirth(iso);
          setDobDateObj(parsed);
          setCalYear(parsed.getFullYear());
          setCalMonth(parsed.getMonth() + 1);
        }
      }
      setGender(user.gender === 'female' ? 'female' : 'male');
      setBloodType(normalizeBloodType(user.bloodType || user.blood_type));
      setHeight(user.height ? String(user.height) : '');
      setWeight(user.weight ? String(user.weight) : '');
      setAllergies(user.allergies || '');
      setUnderlyingConditions(user.underlyingConditions || user.underlying_conditions || '');
    }
  }, [user]);

  const targetSelfMemberId = selfMember?.member_id || activeMember?.memberId;

  const fetchInsurance = React.useCallback(async () => {
    if (targetSelfMemberId) {
      try {
        const insData = await insuranceService.getMemberInsurance(targetSelfMemberId);
        setInsurance(insData);
      } catch (e) {
        console.warn('Lỗi tải BHYT trong ProfileScreen:', e);
      }
    }
  }, [targetSelfMemberId]);

  useEffect(() => {
    fetchInsurance();
  }, [fetchInsurance]);

  // Format date display (DD/MM/YYYY)
  const formatDateDisplay = (dateStrOrObj: Date | string) => {
    if (!dateStrOrObj) return '';
    return formatDateVN(dateStrOrObj);
  };

  // Format date for API (YYYY-MM-DD)
  const formatDateISO = (d: Date) => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const openDatePickerModal = () => {
    setCalMonth(dobDateObj.getMonth() + 1);
    setCalYear(dobDateObj.getFullYear());
    setQuickYearInput(String(dobDateObj.getFullYear()));
    setCalendarViewMode('days');
    setShowDatePickerModal(true);
  };

  // Calculate BMI
  const hM = Number(height) > 0 ? Number(height) / 100 : 0;
  const wKg = Number(weight) > 0 ? Number(weight) : 0;
  const calculatedBmi = hM > 0 && wKg > 0 ? (wKg / (hM * hM)).toFixed(1) : null;

  const handleUpdateProfile = async () => {
    if (!fullName.trim()) {
      showError('Họ và tên không được để trống.');
      return;
    }

    setLoading(true);
    try {
      await authService.updateProfile({
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim() || undefined,
        gender,
        bloodType: bloodType.trim() || undefined,
        height: height ? Number(height) : undefined,
        weight: weight ? Number(weight) : undefined,
        allergies: allergies.trim(),
        underlyingConditions: underlyingConditions.trim(),
      });

      showSuccess('Đã cập nhật hồ sơ cá nhân thành công!');
      await refreshProfile();
    } catch (e: any) {
      showError(e?.response?.data?.message || 'Không thể cập nhật hồ sơ.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    setShowLogoutModal(false);
    await logout();
  };

  // Visual Calendar Matrix Generator with Fast Year Selection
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
      const selected = new Date(calYear, calMonth - 1, dayNum);
      setDobDateObj(selected);
      setDateOfBirth(formatDateISO(selected));
      setShowDatePickerModal(false);
    };

    return (
      <View style={styles.calendarContainer}>
        {/* Nav tháng năm */}
        <View style={styles.calHeaderNav}>
          <TouchableOpacity onPress={handlePrevMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>‹</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.calTitleDropdownBtn}
            onPress={() => setCalendarViewMode(calendarViewMode === 'days' ? 'years' : 'days')}
            activeOpacity={0.7}
          >
            <Text style={styles.calHeaderTitle}>
              Tháng {calMonth}, {calYear}
            </Text>
            <Text style={styles.calHeaderChevron}> {calendarViewMode === 'days' ? '▾' : '▴'}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleNextMonth} style={styles.calNavArrow}>
            <Text style={styles.calNavArrowText}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Thanh phím tắt nhảy năm nhanh (-10năm, -1năm, Chọn nhanh năm, +1năm, +10năm) */}
        <View style={styles.quickYearStepRow}>
          <TouchableOpacity onPress={() => setCalYear((prev) => Math.max(1930, prev - 10))} style={styles.yearStepChip}>
            <Text style={styles.yearStepChipText}>-10 năm</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCalYear((prev) => Math.max(1930, prev - 1))} style={styles.yearStepChip}>
            <Text style={styles.yearStepChipText}>-1 năm</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setCalendarViewMode(calendarViewMode === 'days' ? 'years' : 'days')}
            style={[styles.yearStepChip, styles.yearStepChipActive]}
          >
            <Text style={styles.yearStepChipTextActive}>
              {calendarViewMode === 'days' ? '⚡ Chọn năm' : '📅 Chọn ngày'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCalYear((prev) => Math.min(new Date().getFullYear(), prev + 1))} style={styles.yearStepChip}>
            <Text style={styles.yearStepChipText}>+1 năm</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCalYear((prev) => Math.min(new Date().getFullYear(), prev + 10))} style={styles.yearStepChip}>
            <Text style={styles.yearStepChipText}>+10 năm</Text>
          </TouchableOpacity>
        </View>

        {calendarViewMode === 'years' ? (
          /* CHẾ ĐỘ CHỌN NĂM NHANH */
          <View style={styles.yearsViewContainer}>
            {/* Nhập năm trực tiếp */}
            <View style={styles.quickInputYearRow}>
              <Text style={styles.quickInputYearLabel}>Nhập số năm sinh:</Text>
              <TextInput
                style={styles.quickInputYearBox}
                keyboardType="numeric"
                maxLength={4}
                placeholder="VD: 1990"
                placeholderTextColor={colors.textMuted}
                value={quickYearInput}
                onChangeText={(text) => {
                  setQuickYearInput(text);
                  if (text.length === 4) {
                    const yr = parseInt(text, 10);
                    if (yr >= 1930 && yr <= new Date().getFullYear()) {
                      setCalYear(yr);
                    }
                  }
                }}
              />
            </View>

            {/* Chọn thập niên */}
            <Text style={styles.decadeTitle}>Chọn nhanh thập niên:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.decadeScroll}>
              {[1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].map((decade) => (
                <TouchableOpacity
                  key={decade}
                  style={[styles.decadeChip, calYear >= decade && calYear < decade + 10 && styles.decadeChipActive]}
                  onPress={() => {
                    setCalYear(decade + 5);
                    setQuickYearInput(String(decade + 5));
                  }}
                >
                  <Text style={[styles.decadeChipText, calYear >= decade && calYear < decade + 10 && styles.decadeChipTextActive]}>
                    {decade}s
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Lưới chọn danh sách các năm */}
            <Text style={styles.decadeTitle}>Hoặc chạm chọn 1 năm cụ thể:</Text>
            <ScrollView style={styles.yearsGridScroll} nestedScrollEnabled>
              <View style={styles.yearsGrid}>
                {Array.from({ length: new Date().getFullYear() - 1935 + 1 }, (_, i) => new Date().getFullYear() - i).map(
                  (yr) => (
                    <TouchableOpacity
                      key={yr}
                      style={[styles.yearCellPill, calYear === yr && styles.yearCellPillActive]}
                      onPress={() => {
                        setCalYear(yr);
                        setQuickYearInput(String(yr));
                        setCalendarViewMode('days');
                      }}
                    >
                      <Text style={[styles.yearCellText, calYear === yr && styles.yearCellTextActive]}>
                        {yr}
                      </Text>
                    </TouchableOpacity>
                  )
                )}
              </View>
            </ScrollView>
          </View>
        ) : (
          /* CHẾ ĐỘ CHỌN NGÀY THƯỜNG */
          <>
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
                  dobDateObj.getDate() === dayNum &&
                  dobDateObj.getMonth() + 1 === calMonth &&
                  dobDateObj.getFullYear() === calYear;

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
          </>
        )}
      </View>
    );
  };

  const fontScale = isSeniorMode ? 1.25 : 1.0;

  const dynHeaderTitle = { fontSize: Math.round(20 * fontScale) };
  const dynHeaderSub = { fontSize: Math.round(12 * fontScale) };
  const dynUserName = { fontSize: Math.round(20 * fontScale) };
  const dynUserEmail = { fontSize: Math.round(12 * fontScale) };
  const dynSectionLabel = { fontSize: Math.round(12 * fontScale) };
  const dynLabel = { fontSize: Math.round(14 * fontScale) };
  const dynValueHighlight = { fontSize: Math.round(15 * fontScale) };
  const dynInputSubLabel = { fontSize: Math.round(12 * fontScale) };
  const dynTextInput = { fontSize: Math.round(14 * fontScale) };
  const dynActionText = { fontSize: Math.round(14 * fontScale) };
  const dynSettingSubText = { fontSize: Math.round(12 * fontScale) };
  const dynInsuranceTitle = { fontSize: Math.round(15 * fontScale) };
  const dynInsuranceDetailText = { fontSize: Math.round(14 * fontScale) };
  const dynInsuranceDetailBold = { fontSize: Math.round(14 * fontScale) };

  return (
    <View style={styles.container}>
      {/* Header bar đồng bộ có nút ? hướng dẫn sử dụng */}
      <Header
        title="Hồ sơ Cá nhân & Cài đặt"
        subtitle="Quản lý thông tin sức khỏe của bạn"
        showMemberSelector
        onMemberSelectorPress={() => setShowFamilyModal(true)}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Avatar & User Summary */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>
              {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
            </Text>
            <View style={styles.cameraBadge}>
              <Text style={styles.cameraIcon}>📷</Text>
            </View>
          </View>
          <Text style={[styles.userName, dynUserName]}>{fullName || 'Người dùng'}</Text>
          <Text style={[styles.userEmail, dynUserEmail]}>{user?.email || user?.phone || 'Chưa cập nhật tài khoản'}</Text>

          {calculatedBmi ? (
            <View style={styles.bmiBadge}>
              <Text style={styles.bmiBadgeText}>
                BMI: {calculatedBmi} kg/m² •{' '}
                {Number(calculatedBmi) < 18.5
                  ? 'Gầy'
                  : Number(calculatedBmi) < 24.9
                    ? 'Bình thường'
                    : 'Tiền béo phì'}
              </Text>
            </View>
          ) : null}
        </View>

        {/* SECTION 1: THÔNG TIN CÁ NHÂN */}
        <View style={styles.sectionHeaderContainer}>
          <Text style={[styles.sectionHeaderLabel, dynSectionLabel]}>THÔNG TIN CÁ NHÂN</Text>
        </View>

        <View style={styles.infoCard}>
          {/* Họ và tên - Label & Input Nằm trên cùng 1 hàng */}
          <View style={styles.inlineRowContainer}>
            <Text style={[styles.infoLabel, dynLabel]}>
              Họ và tên <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={[styles.inlineTextInput, dynTextInput]}
              placeholder="Nhập họ và tên..."
              placeholderTextColor={themeColors.textMuted}
              value={fullName}
              onChangeText={setFullName}
              textAlign="right"
            />
          </View>

          <View style={styles.hairlineDivider} />

          {/* Ngày sinh - Chọn từ Lịch trực quan */}
          <TouchableOpacity style={styles.infoRow} onPress={openDatePickerModal} activeOpacity={0.7}>
            <Text style={styles.infoLabel}>Ngày sinh</Text>
            <View style={styles.infoValueContainer}>
              <Text style={styles.infoValueHighlight}>
                {dateOfBirth ? formatDateDisplay(dateOfBirth) : 'Chọn ngày sinh'}
              </Text>
              <Text style={styles.dropdownChevron}>›</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.hairlineDivider} />

          {/* Giới tính: Nam hoặc Nữ */}
          <View style={styles.inputRow}>
            <Text style={styles.inputSubLabel}>Giới tính *</Text>
            <View style={styles.genderRow}>
              <TouchableOpacity
                style={[styles.genderPill, gender === 'male' && styles.genderPillActive]}
                onPress={() => setGender('male')}
                activeOpacity={0.8}
              >
                <Text style={[styles.genderText, gender === 'male' && styles.genderTextActive]}>
                  ♂️ Nam
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.genderPill, gender === 'female' && styles.genderPillActive]}
                onPress={() => setGender('female')}
                activeOpacity={0.8}
              >
                <Text style={[styles.genderText, gender === 'female' && styles.genderTextActive]}>
                  ♀️ Nữ
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* SECTION 2: CHỈ SỐ THỂ TRẠNG & NHÓM MÁU */}
        <View style={styles.sectionHeaderContainer}>
          <Text style={[styles.sectionHeaderLabel, dynSectionLabel]}>CHỈ SỐ THỂ TRẠNG & NHÓM MÁU</Text>
        </View>

        <View style={styles.infoCard}>
          {/* Chiều cao & Cân nặng nhỏ gọn không tràn màn hình */}
          <View style={styles.compactDualRow}>
            <View style={styles.compactInputCol}>
              <Text style={[styles.inputSubLabel, dynInputSubLabel]}>Chiều cao(cm)</Text>
              <View style={styles.compactUnderlineBox}>
                <TextInput
                  style={[styles.compactInput, dynTextInput]}
                  placeholder="172"
                  placeholderTextColor={themeColors.textMuted}
                  keyboardType="numeric"
                  value={height}
                  onChangeText={setHeight}
                />
              </View>
            </View>

            <View style={styles.compactVerticalDivider} />

            <View style={styles.compactInputCol}>
              <Text style={[styles.inputSubLabel, dynInputSubLabel]}>Cân nặng(kg)</Text>
              <View style={styles.compactUnderlineBox}>
                <TextInput
                  style={[styles.compactInput, dynTextInput]}
                  placeholder="65"
                  placeholderTextColor={themeColors.textMuted}
                  keyboardType="numeric"
                  value={weight}
                  onChangeText={setWeight}
                />
              </View>
            </View>
          </View>

          <View style={styles.hairlineDivider} />

          {/* Nhóm máu */}
          <View style={styles.inputRow}>
            <Text style={[styles.inputSubLabel, dynInputSubLabel]}>Nhóm máu (Hệ ABO & Rh)</Text>
            <View style={[styles.bloodRow, { flexWrap: 'wrap', gap: 6 }]}>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => (
                <TouchableOpacity
                  key={b}
                  style={[styles.bloodPill, { minWidth: '22%', marginBottom: 4 }, bloodType === b && styles.bloodPillActive]}
                  onPress={() => setBloodType(b)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.bloodText, bloodType === b && styles.bloodTextActive]}>
                    {b}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* SECTION 3: TIỀN SỬ BỆNH & DỊ ỨNG */}
        <View style={styles.sectionHeaderContainer}>
          <Text style={[styles.sectionHeaderLabel, dynSectionLabel]}>TIỀN SỬ BỆNH & DỊ ỨNG</Text>
        </View>

        <View style={styles.infoCard}>
          <View style={styles.inputRow}>
            <Text style={[styles.inputSubLabel, dynInputSubLabel]}>Bệnh nền / Tiền sử bệnh án</Text>
            <View style={styles.underlineInputContainer}>
              <TextInput
                style={[styles.underlineInput, dynTextInput]}
                placeholder="VD: Tăng huyết áp nhẹ, viêm dạ dày..."
                placeholderTextColor={themeColors.textMuted}
                value={underlyingConditions}
                onChangeText={setUnderlyingConditions}
              />
            </View>
          </View>

          <View style={styles.hairlineDivider} />

          <View style={styles.inputRow}>
            <Text style={[styles.inputSubLabel, dynInputSubLabel]}>Dị ứng thuốc & Thực phẩm</Text>
            <View style={styles.underlineInputContainer}>
              <TextInput
                style={[styles.underlineInput, dynTextInput]}
                placeholder="VD: Dị ứng Penicillin, tôm cua..."
                placeholderTextColor={themeColors.textMuted}
                value={allergies}
                onChangeText={setAllergies}
              />
            </View>
          </View>
        </View>

        {/* SECTION BHYT: THÔNG TIN BẢO HIỂM Y TẾ */}
        <View style={styles.sectionHeaderContainer}>
          <Text style={[styles.sectionHeaderLabel, dynSectionLabel]}>THÔNG TIN BẢO HIỂM Y TẾ (BHYT)</Text>
        </View>

        <View style={styles.insuranceCard}>
          <View style={styles.insuranceCardHeader}>
            <View style={styles.insuranceCardTitleGroup}>
              <Text style={styles.shieldIcon}>🛡️</Text>
              <Text style={[styles.insuranceCardTitle, dynInsuranceTitle]}>
                {insurance?.card_number ? `BHYT · ${insurance.card_number}` : 'BHYT · Chưa cập nhật'}
              </Text>
            </View>

            <TouchableOpacity onPress={() => setShowAddInsuranceModal(true)}>
              <Text style={styles.editInsuranceIcon}>✏️ Cập nhật</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.insuranceBodyContent}>
            <Text style={[styles.insuranceDetailText, dynInsuranceDetailText]}>
              Nơi đăng ký KCB:{' '}
              <Text style={[styles.insuranceDetailBold, dynInsuranceDetailBold]}>
                {insurance?.registered_hospital || 'Chưa cập nhật'}
              </Text>
            </Text>

            <Text style={[styles.insuranceDetailText, dynInsuranceDetailText]}>
              Hạn sử dụng:{' '}
              <Text style={[styles.insuranceDetailBold, dynInsuranceDetailBold]}>
                {insurance?.expiry_date ? String(insurance.expiry_date).split('T')[0] : 'Chưa cập nhật'}
              </Text>
            </Text>

            <TouchableOpacity
              style={styles.cardImageLinkContainer}
              onPress={() => {
                if (insurance?.card_image_url) {
                  setShowInsuranceImageModal(true);
                } else {
                  setShowAddInsuranceModal(true);
                }
              }}
            >
              <Text style={styles.cardImageLinkText}>
                {insurance?.card_image_url ? '📷 Xem ảnh thẻ BHYT' : '+ Thêm / Cập nhật thẻ BHYT'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <Button
          title="Lưu thay đổi hồ sơ"
          onPress={handleUpdateProfile}
          loading={loading}
          style={styles.saveBtn}
        />

        {/* SECTION 4: CÀI ĐẶT HỆ THỐNG */}
        <View style={styles.sectionHeaderContainer}>
          <Text style={[styles.sectionHeaderLabel, dynSectionLabel]}>CÀI ĐẶT HỆ THỐNG</Text>
        </View>

        <View style={styles.infoCard}>
          {/* Chế độ người cao tuổi (tăng kích thước chữ) */}
          <TouchableOpacity
            style={styles.settingActionRow}
            onPress={toggleSeniorMode}
            activeOpacity={0.8}
          >
            <View style={styles.settingTextContainer}>
              <Text style={[styles.actionRowText, dynActionText]}>👵 Chế độ người cao tuổi</Text>
              <Text style={[styles.settingSubLabel, dynSettingSubText]}>Tăng kích thước chữ toàn bộ giao diện dễ đọc hơn</Text>
            </View>
            <Switch
              value={isSeniorMode}
              onValueChange={toggleSeniorMode}
              trackColor={{ false: '#CBD5E1', true: themeColors.primaryLight }}
              thumbColor={isSeniorMode ? themeColors.primary : '#94A3B8'}
            />
          </TouchableOpacity>

          <View style={styles.hairlineDivider} />

          {/* Giao diện sáng / tối */}
          <TouchableOpacity
            style={styles.settingActionRow}
            onPress={toggleDarkMode}
            activeOpacity={0.8}
          >
            <View style={styles.settingTextContainer}>
              <Text style={[styles.actionRowText, dynActionText]}>
                {isDarkMode ? '🌙 Giao diện tối (Dark Mode)' : '☀️ Giao diện sáng (Light Mode)'}
              </Text>
              <Text style={[styles.settingSubLabel, dynSettingSubText]}>
                {isDarkMode ? 'Đang bật chế độ nền tối dịu mắt' : 'Đang bật chế độ nền sáng tiêu chuẩn'}
              </Text>
            </View>
            <Switch
              value={isDarkMode}
              onValueChange={toggleDarkMode}
              trackColor={{ false: '#CBD5E1', true: themeColors.primaryLight }}
              thumbColor={isDarkMode ? themeColors.primary : '#94A3B8'}
            />
          </TouchableOpacity>

          <View style={styles.hairlineDivider} />

          {/* Hướng dẫn sử dụng ứng dụng */}
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => navigate('UserGuide')}
            activeOpacity={0.7}
          >
            <View style={styles.settingTextContainer}>
              <Text style={[styles.actionRowText, dynActionText]}>📖 Hướng dẫn sử dụng ứng dụng</Text>
              <Text style={[styles.settingSubLabel, dynSettingSubText]}>
                Cẩm nang toàn bộ chức năng, quy tắc & mẹo dùng Family Health 4.0
              </Text>
            </View>
            <Text style={styles.actionRowChevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* SECTION 5: TÀI KHOẢN & BẢO MẬT */}
        <View style={styles.sectionHeaderContainer}>
          <Text style={[styles.sectionHeaderLabel, dynSectionLabel]}>TÀI KHOẢN & BẢO MẬT</Text>
        </View>

        <View style={styles.infoCard}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => setShowPasswordModal(true)}
            activeOpacity={0.7}
          >
            <Text style={[styles.actionRowText, dynActionText]}>🔑 Đổi mật khẩu đăng nhập</Text>
            <Text style={styles.actionRowChevron}>›</Text>
          </TouchableOpacity>

          <View style={styles.hairlineDivider} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <Text style={[styles.actionRowText, dynActionText, { color: colors.error }]}>🚪 Đăng xuất</Text>
            <Text style={[styles.actionRowChevron, { color: colors.error }]}>›</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <FamilyModal visible={showFamilyModal} onClose={() => setShowFamilyModal(false)} />

      <ChangePasswordModal
        visible={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />

      {/* Date Picker Modal for DOB */}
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
            <View style={styles.pickerSheetCard}>
              <View style={styles.pickerSheetHeader}>
                <Text style={styles.pickerSheetTitle}>Chọn ngày sinh (Lịch trực quan)</Text>
                <TouchableOpacity onPress={() => setShowDatePickerModal(false)}>
                  <Text style={styles.pickerCloseText}>Xong</Text>
                </TouchableOpacity>
              </View>
              <CalendarPicker
                value={dateOfBirth || '1995-01-01'}
                onDateChange={(dateStr) => {
                  setDateOfBirth(dateStr);
                  const parts = dateStr.split('-').map(Number);
                  setDobDateObj(new Date(parts[0], parts[1] - 1, parts[2]));
                  setShowDatePickerModal(false);
                }}
              />
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* In-app Logout Confirmation Modal */}
      <Modal visible={showLogoutModal} animationType="fade" transparent onRequestClose={() => setShowLogoutModal(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowLogoutModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={[styles.logoutModalCard, shadows.medium]}>
              <Text style={styles.logoutTitle}>Đăng xuất tài khoản</Text>
              <Text style={styles.logoutSub}>
                Bạn có chắc chắn muốn đăng xuất khỏi tài khoản này không?
              </Text>
              <View style={styles.logoutActions}>
                <Button
                  title="Hủy"
                  variant="outline"
                  onPress={() => setShowLogoutModal(false)}
                  style={{ flex: 1, marginRight: spacing.xs }}
                />
                <Button
                  title="Đăng xuất"
                  onPress={confirmLogout}
                  style={{ flex: 1, marginLeft: spacing.xs, backgroundColor: colors.error }}
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Modal Cập nhật BHYT */}
      <AddInsuranceModal
        visible={showAddInsuranceModal}
        onClose={() => setShowAddInsuranceModal(false)}
        onSuccess={() => fetchInsurance()}
        memberId={targetSelfMemberId}
        memberName={user?.fullName || user?.full_name || selfMember?.display_name || activeMember?.displayName}
        initialInsurance={insurance}
      />

      {/* Modal xem Ảnh thẻ BHYT */}
      <Modal
        visible={showInsuranceImageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowInsuranceImageModal(false)}
      >
        <TouchableOpacity
          style={styles.imageModalOverlay}
          activeOpacity={1}
          onPress={() => setShowInsuranceImageModal(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.imageModalCard}>
              <Text style={styles.imageModalTitle}>Ảnh thẻ Bảo hiểm Y tế</Text>
              {insurance?.card_image_url ? (
                <Image
                  source={{ uri: insurance.card_image_url }}
                  style={styles.fullCardImage}
                  resizeMode="contain"
                />
              ) : (
                <Text style={styles.noCardImageText}>Chưa có hình ảnh thẻ BHYT.</Text>
              )}
              <TouchableOpacity
                style={styles.closeImageModalBtn}
                onPress={() => setShowInsuranceImageModal(false)}
              >
                <Text style={styles.closeImageModalText}>Đóng</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  insuranceCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  insuranceCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  insuranceCardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  shieldIcon: {
    fontSize: 20,
    marginRight: 6,
  },
  insuranceCardTitle: {
    ...typography.bodyBold,
    color: '#065F46',
    fontSize: 15,
  },
  editInsuranceIcon: {
    fontSize: 13,
    fontWeight: '700',
    color: '#059669',
  },
  insuranceBodyContent: {
    paddingLeft: 26,
  },
  insuranceDetailText: {
    ...typography.bodyRegular,
    color: '#047857',
    marginBottom: 4,
    fontSize: 14,
  },
  insuranceDetailBold: {
    fontWeight: '700',
    color: '#064E3B',
  },
  cardImageLinkContainer: {
    marginTop: 6,
  },
  cardImageLinkText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    textDecorationLine: 'underline',
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  imageModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  imageModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 14,
  },
  fullCardImage: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginBottom: 14,
  },
  noCardImageText: {
    fontSize: 14,
    color: '#6B7280',
    fontStyle: 'italic',
    marginVertical: 20,
  },
  closeImageModalBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
  },
  closeImageModalText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.surface,
    paddingTop: spacing.md + 8,
    paddingBottom: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  headerSub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  scrollContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl * 2,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: spacing.xs,
  },
  avatarText: {
    ...typography.h1,
    color: colors.textInverted,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: colors.surface,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  cameraIcon: {
    fontSize: 12,
  },
  userName: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  userEmail: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  bmiBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  bmiBadgeText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  sectionHeaderContainer: {
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.sm,
    paddingBottom: 6,
  },
  sectionHeaderLabel: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    overflow: 'hidden',
    ...shadows.soft,
  },
  inlineRowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 48,
  },
  inlineTextInput: {
    flex: 1,
    height: 38,
    ...typography.bodyBold,
    color: colors.textPrimary,
    paddingVertical: 2,
    marginLeft: spacing.sm,
    fontSize: 15,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 48,
  },
  infoLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  infoValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoValueHighlight: {
    ...typography.bodyBold,
    color: colors.primaryDark,
    fontSize: 15,
  },
  dropdownChevron: {
    fontSize: 18,
    color: colors.textSecondary,
    marginLeft: 6,
    fontWeight: '300',
  },
  inputRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  inputSubLabel: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 4,
  },
  requiredStar: {
    color: colors.error,
    fontWeight: '700',
  },
  underlineInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  underlineInput: {
    flex: 1,
    height: 38,
    ...typography.bodyRegular,
    color: colors.textPrimary,
    paddingVertical: 2,
  },
  unitSuffix: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textSecondary,
    marginLeft: 4,
  },
  hairlineDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: spacing.md,
  },
  genderRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  genderPill: {
    flex: 1,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    marginHorizontal: 4,
  },
  genderPillActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  genderText: {
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  genderTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  compactDualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  compactInputCol: {
    flex: 1,
    paddingHorizontal: spacing.xs,
  },
  compactVerticalDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.border,
  },
  compactUnderlineBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  compactInput: {
    flex: 1,
    height: 36,
    ...typography.bodyBold,
    color: colors.textPrimary,
    paddingVertical: 2,
    fontSize: 15,
  },
  bloodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  bloodPill: {
    flex: 1,
    paddingVertical: spacing.xs + 4,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    marginHorizontal: 2,
  },
  bloodPillActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  bloodText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  bloodTextActive: {
    color: colors.primaryDark,
    fontWeight: '700',
  },
  saveBtn: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  actionRowText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  actionRowChevron: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  pickerSheetCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.medium,
  },
  pickerSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  pickerSheetTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    flex: 1,
  },
  pickerCloseText: {
    ...typography.bodyBold,
    color: colors.primary,
    marginLeft: spacing.sm,
  },
  calendarContainer: {
    paddingVertical: spacing.xs,
  },
  calHeaderNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  calNavArrow: {
    padding: 6,
  },
  calNavArrowText: {
    fontSize: 22,
    color: colors.primary,
    fontWeight: '300',
  },
  calHeaderTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  calTitleDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surfaceSecondary,
  },
  calHeaderChevron: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '700',
  },
  quickYearStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    paddingVertical: 4,
  },
  yearStepChip: {
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  yearStepChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  yearStepChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  yearStepChipTextActive: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  yearsViewContainer: {
    paddingVertical: spacing.xs,
  },
  quickInputYearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
  },
  quickInputYearLabel: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  quickInputYearBox: {
    width: 80,
    height: 34,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    textAlign: 'center',
    ...typography.bodyBold,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  decadeTitle: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginBottom: 4,
  },
  decadeScroll: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  decadeChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 6,
  },
  decadeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  decadeChipText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  decadeChipTextActive: {
    color: colors.textInverted,
    fontWeight: '700',
  },
  yearsGridScroll: {
    maxHeight: 180,
    marginTop: 4,
  },
  yearsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  yearCellPill: {
    width: '23%',
    paddingVertical: 8,
    marginVertical: 3,
    alignItems: 'center',
    borderRadius: borderRadius.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  yearCellPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  yearCellText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  yearCellTextActive: {
    color: colors.textInverted,
    fontWeight: '700',
  },
  calWeekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  calWeekDayText: {
    width: 38,
    textAlign: 'center',
    ...typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCellEmpty: {
    width: '14.28%',
    height: 36,
  },
  calCell: {
    width: '14.28%',
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calCellSelected: {
    backgroundColor: colors.primary,
    borderRadius: 18,
  },
  calCellText: {
    ...typography.bodyRegular,
    color: colors.textPrimary,
  },
  calCellTextSelected: {
    color: colors.textInverted,
    fontWeight: '700',
  },
  logoutModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    alignItems: 'center',
  },
  logoutIcon: {
    fontSize: 40,
    marginBottom: spacing.xs,
  },
  logoutTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  logoutSub: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  logoutActions: {
    flexDirection: 'row',
    width: '100%',
  },
  settingActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 56,
  },
  settingTextContainer: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  settingSubLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    fontSize: 12,
  },
});
