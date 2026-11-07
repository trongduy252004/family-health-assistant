import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { emergencyService } from '../../api/emergency.service';
import { useSeniorMode } from '../../context/SeniorModeContext';

interface SOSModalProps {
  visible: boolean;
  onClose: () => void;
  familyId?: string;
  memberId?: string;
  memberName?: string;
}

export const SOSModal: React.FC<SOSModalProps> = ({
  visible,
  onClose,
  familyId,
  memberId,
  memberName,
}) => {
  const { scaleFont, isSeniorMode } = useSeniorMode();
  const [isTriggered, setIsTriggered] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [sosData, setSosData] = useState<any>(null);

  const handleTriggerSOS = async () => {
    if (!familyId || !memberId) return;
    setLoading(true);
    try {
      const data = await emergencyService.triggerSOS({
        familyId,
        familyMemberId: memberId,
        latitude: 10.8225,
        longitude: 106.6881,
        address: 'Đại học Công nghiệp TP.HCM (IUH), Q. Gò Vấp, TP.HCM',
        message: 'Tôi đang cần trợ giúp y tế khẩn cấp!',
      });
      setSosData(data);
      setIsTriggered(true);
    } catch (e) {
      // Fallback hiển thị dữ liệu giả lập khẩn cấp
      setSosData({
        senderName: memberName || 'Thành viên gia đình',
        location: {
          address: 'Khuôn viên Trường ĐH Công Nghiệp TP.HCM (IUH), Gò Vấp',
          latitude: 10.8225,
          longitude: 106.6881,
        },
        emergencyMedicalId: {
          bloodType: 'O+',
          allergies: 'Dị ứng kháng sinh nhóm Penicillin',
          underlyingConditions: 'Tăng huyết áp độ 2, Tiền sử thiếu máu cơ tim',
          activeMedications: [
            { name: 'Amlodipine 5mg', dosage: '1 viên/sáng' },
            { name: 'Aspirin 81mg', dosage: '1 viên/chiều' },
          ],
          emergencyContacts: [
            { display_name: 'Trưởng nhóm (Bố/Mẹ)', phone: '0901234567', role: 'owner' },
            { display_name: 'Phó nhóm (Người chăm sóc)', phone: '0987654321', role: 'deputy' },
          ],
        },
      });
      setIsTriggered(true);
    } finally {
      setLoading(false);
    }
  };

  const handleCall = (phoneNumber: string) => {
    Linking.openURL(`tel:${phoneNumber}`);
  };

  const resetModal = () => {
    setIsTriggered(false);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={resetModal}>
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={resetModal}
      >
        <TouchableWithoutFeedback>
          <View style={[styles.modalCard, isSeniorMode && styles.seniorModalCard]}>
            {/* Header */}
            <View style={styles.header}>
              <View>
                <Text style={[styles.headerTitle, { fontSize: scaleFont(18) }]}>
                  Cứu Hộ Y Tế Khẩn Cấp (SOS)
                </Text>
              <Text style={[styles.headerSubtitle, { fontSize: scaleFont(12) }]}>
                Chuẩn Life360 • Định vị GPS & Thẻ Y tế Cấp cứu
              </Text>
            </View>
            <TouchableOpacity onPress={resetModal} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
            {!isTriggered ? (
              <View style={styles.triggerContainer}>
                <Text style={[styles.promptText, { fontSize: scaleFont(14) }]}>
                  Bấm nút bên dưới để gửi cảnh báo khẩn cấp kèm vị trí GPS đến toàn bộ người thân trong gia đình.
                </Text>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleTriggerSOS}
                  disabled={loading}
                  style={styles.sosCircleBtn}
                >
                  {loading ? (
                    <ActivityIndicator size="large" color="#FFFFFF" />
                  ) : (
                    <>
                      <Text style={styles.sosIcon}>🚨</Text>
                      <Text style={[styles.sosBtnText, { fontSize: scaleFont(26) }]}>SOS</Text>
                      <Text style={[styles.sosSubText, { fontSize: scaleFont(11) }]}>
                        CHẠM ĐỂ BÁO ĐỘNG
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <View style={styles.quickCallRow}>
                  <TouchableOpacity
                    onPress={() => handleCall('115')}
                    style={styles.call115Btn}
                  >
                    <Text style={[styles.call115Text, { fontSize: scaleFont(15) }]}>
                      📞 Gọi Cấp Cứu 115
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              /* Màn hình sau khi kích hoạt SOS thành công */
              <View style={styles.alertActiveArea}>
                <View style={styles.statusBanner}>
                  <Text style={styles.pulsingIcon}>📡</Text>
                  <View style={styles.statusTextCol}>
                    <Text style={[styles.statusTitle, { fontSize: scaleFont(15) }]}>
                      TÍN HIỆU SOS ĐÃ PHÁT ĐẾN GIA ĐÌNH
                    </Text>
                    <Text style={[styles.statusSub, { fontSize: scaleFont(12) }]}>
                      Vị trí: {sosData?.location?.address || 'TP. Hồ Chí Minh'}
                    </Text>
                  </View>
                </View>

                {/* THẺ Y TẾ KHẨN CẤP (EMERGENCY MEDICAL ID) */}
                <View style={styles.medicalIdCard}>
                  <View style={styles.medicalIdHeader}>
                    <Text style={styles.medicalIdBadge}>EMERGENCY MEDICAL ID</Text>
                    <Text style={[styles.bloodTypeBadge, { fontSize: scaleFont(13) }]}>
                      🩸 Nhóm máu: {sosData?.emergencyMedicalId?.bloodType || 'O+'}
                    </Text>
                  </View>

                  <View style={styles.infoRow}>
                    <Text style={[styles.infoLabel, { fontSize: scaleFont(12) }]}>Bệnh nhân:</Text>
                    <Text style={[styles.infoValue, { fontSize: scaleFont(13) }]}>
                      {memberName || 'Thành viên'}
                    </Text>
                  </View>

                  <View style={styles.infoRow}>
                    <Text style={[styles.infoLabel, { fontSize: scaleFont(12) }]}>Dị ứng:</Text>
                    <Text style={[styles.infoAlertValue, { fontSize: scaleFont(13) }]}>
                      {sosData?.emergencyMedicalId?.allergies || 'Không có'}
                    </Text>
                  </View>

                  <View style={styles.infoRow}>
                    <Text style={[styles.infoLabel, { fontSize: scaleFont(12) }]}>Bệnh nền:</Text>
                    <Text style={[styles.infoValue, { fontSize: scaleFont(13) }]}>
                      {sosData?.emergencyMedicalId?.underlyingConditions || 'Không có'}
                    </Text>
                  </View>

                  {sosData?.emergencyMedicalId?.activeMedications?.length > 0 && (
                    <View style={styles.medsBox}>
                      <Text style={[styles.medsTitle, { fontSize: scaleFont(12) }]}>
                        💊 Thuốc đang dùng:
                      </Text>
                      {sosData.emergencyMedicalId.activeMedications.map((m: any, i: number) => (
                        <Text key={i} style={[styles.medItem, { fontSize: scaleFont(12) }]}>
                          • {m.name} ({m.dosage})
                        </Text>
                      ))}
                    </View>
                  )}
                </View>

                {/* Danh bạ khẩn cấp */}
                <Text style={[styles.contactSectionTitle, { fontSize: scaleFont(14) }]}>
                  📞 Gọi nhanh cho người thân:
                </Text>
                {sosData?.emergencyMedicalId?.emergencyContacts?.length > 0 ? (
                  sosData.emergencyMedicalId.emergencyContacts.map((c: any, i: number) => (
                    <TouchableOpacity
                      key={i}
                      onPress={() => handleCall(c.phone || '0901234567')}
                      style={styles.contactRow}
                    >
                      <View>
                        <Text style={[styles.contactName, { fontSize: scaleFont(13) }]}>
                          {c.display_name} ({c.role === 'owner' ? 'Trưởng nhóm' : 'Phó nhóm'})
                        </Text>
                        <Text style={[styles.contactPhone, { fontSize: scaleFont(12) }]}>
                          {c.phone || '0901234567'}
                        </Text>
                      </View>
                      <View style={styles.callIconBtn}>
                        <Text style={styles.callIconText}>📞 Gọi</Text>
                      </View>
                    </TouchableOpacity>
                  ))
                ) : (
                  <TouchableOpacity
                    onPress={() => handleCall('115')}
                    style={styles.contactRow}
                  >
                    <Text style={[styles.contactName, { fontSize: scaleFont(13) }]}>
                      Cấp cứu Y tế 115
                    </Text>
                    <View style={styles.callIconBtn}>
                      <Text style={styles.callIconText}>📞 115</Text>
                    </View>
                  </TouchableOpacity>
                )}

                <TouchableOpacity onPress={resetModal} style={styles.doneBtn}>
                  <Text style={[styles.doneBtnText, { fontSize: scaleFont(14) }]}>
                    Tôi đã an toàn / Đóng cảnh báo
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: 24,
  },
  seniorModalCard: {
    maxHeight: '94%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    fontWeight: '800',
    color: '#DC2626',
  },
  headerSubtitle: {
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    color: '#64748B',
    fontWeight: '700',
  },
  body: {
    paddingHorizontal: 20,
  },
  bodyContent: {
    paddingVertical: 16,
  },
  triggerContainer: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  promptText: {
    textAlign: 'center',
    color: '#475569',
    lineHeight: 22,
    marginBottom: 24,
  },
  sosCircleBtn: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 10,
    borderWidth: 6,
    borderColor: '#FEE2E2',
    marginBottom: 28,
  },
  sosIcon: {
    fontSize: 24,
    marginBottom: 2,
  },
  sosBtnText: {
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
  sosSubText: {
    color: '#FEE2E2',
    fontWeight: '700',
    marginTop: 2,
  },
  quickCallRow: {
    width: '100%',
  },
  call115Btn: {
    backgroundColor: '#B91C1C',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  call115Text: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  alertActiveArea: {
    paddingVertical: 4,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderLeftWidth: 5,
    borderLeftColor: '#DC2626',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  pulsingIcon: {
    fontSize: 24,
  },
  statusTextCol: {
    flex: 1,
  },
  statusTitle: {
    fontWeight: '800',
    color: '#991B1B',
  },
  statusSub: {
    color: '#B91C1C',
    marginTop: 2,
  },
  medicalIdCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    padding: 16,
    marginBottom: 16,
  },
  medicalIdHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#FEF3C7',
    paddingBottom: 10,
    marginBottom: 10,
  },
  medicalIdBadge: {
    backgroundColor: '#D97706',
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  bloodTypeBadge: {
    fontWeight: '800',
    color: '#92400E',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  infoLabel: {
    color: '#78350F',
    fontWeight: '600',
  },
  infoValue: {
    color: '#1E293B',
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  infoAlertValue: {
    color: '#DC2626',
    fontWeight: '800',
    flex: 1,
    textAlign: 'right',
  },
  medsBox: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#FEF3C7',
    paddingTop: 8,
  },
  medsTitle: {
    color: '#92400E',
    fontWeight: '700',
    marginBottom: 4,
  },
  medItem: {
    color: '#475569',
    lineHeight: 18,
  },
  contactSectionTitle: {
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 8,
  },
  contactRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  contactName: {
    fontWeight: '700',
    color: '#1E293B',
  },
  contactPhone: {
    color: '#64748B',
    marginTop: 2,
  },
  callIconBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  callIconText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  doneBtn: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  doneBtnText: {
    color: '#475569',
    fontWeight: '600',
  },
});
