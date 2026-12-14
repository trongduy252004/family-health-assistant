import { Response } from 'express';
import { AuthRequest } from '../middlewares/auth.middleware';
import { FamilyMember } from '../models/FamilyMember';
import { Medication } from '../models/Medication';
import { User } from '../models/User';
import { serverError } from '../utils/http';

type EmergencyContact = { displayName: string; phone: string | null; role?: string; relationship?: string };

type SOSAlert = {
  alertId: string;
  familyId: string;
  familyMemberId: string;
  senderName: string;
  triggeredAt: string;
  location: { latitude: number | null; longitude: number | null; address: string; mapUrl: string };
  emergencyPhone?: string;
  emergencyContactName?: string;
  message: string;
  emergencyMedicalId: {
    bloodType: string;
    allergies: string;
    underlyingConditions: string;
    activeMedications: Medication[];
    emergencyContacts: EmergencyContact[];
  };
};

/** Các cảnh báo SOS gần nhất (giữ trong bộ nhớ, tối đa 30). */
const activeSOSAlerts: SOSAlert[] = [];

/** Hồ sơ thành viên kèm thông tin y tế của tài khoản (nếu có) và thuốc đang dùng gần đây. */
const loadMedicalProfile = async (familyMemberId: string) => {
  const member = await FamilyMember.findById(familyMemberId);
  if (!member) return null;
  const user = member.getUserId() ? await User.findById(member.getUserId()!) : null;
  return { member, info: user?.getMedicalId() ?? null, medications: await Medication.findRecentByMember(familyMemberId) };
};

export const triggerSOS = async (req: AuthRequest, res: Response): Promise<void> => {
  const { familyId, familyMemberId, latitude, longitude, address, message } = req.body;
  if (!familyId || !familyMemberId) {
    res.status(400).json({ message: 'Thiếu thông tin gia đình hoặc thành viên phát tín hiệu SOS.' });
    return;
  }

  try {
    const profile = await loadMedicalProfile(familyMemberId);
    const contacts: EmergencyContact[] = [];
    for (const m of await FamilyMember.listByFamily(familyId)) {
      if (m.getId() === familyMemberId || !['owner', 'deputy'].includes(m.getRole()) || !m.getUserId()) continue;
      const user = await User.findById(m.getUserId()!);
      contacts.push({ displayName: m.getDisplayName(), phone: user?.getMedicalId().phone ?? null, role: m.getRole() });
    }

    const lat = Number(latitude) || null;
    const lng = Number(longitude) || null;
    const mapUrl = lat && lng ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` : 'https://www.google.com/maps';
    const sosAlert: SOSAlert = {
      alertId: `sos_${Date.now()}`,
      familyId,
      familyMemberId,
      senderName: profile?.member.getDisplayName() || profile?.info?.fullName || 'Thành viên gia đình',
      triggeredAt: new Date().toISOString(),
      location: {
        latitude: lat,
        longitude: lng,
        address: address || (lat && lng ? `Tọa độ GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})` : 'Vị trí hiện tại của thiết bị'),
        mapUrl,
      },
      emergencyPhone: profile?.info?.emergencyPhone || undefined,
      emergencyContactName: profile?.info?.emergencyContactName || undefined,
      message: message || 'Khẩn cấp! Tôi cần hỗ trợ y tế ngay lập tức!',
      emergencyMedicalId: {
        bloodType: profile?.info?.bloodType || 'Chưa cập nhật',
        allergies: profile?.info?.allergies || 'Chưa ghi nhận dị ứng',
        underlyingConditions: profile?.info?.underlyingConditions || 'Chưa ghi nhận',
        activeMedications: profile?.medications || [],
        emergencyContacts: contacts,
      },
    };

    activeSOSAlerts.unshift(sosAlert);
    if (activeSOSAlerts.length > 30) activeSOSAlerts.pop();
    res.status(200).json({ message: 'Tín hiệu SOS và định vị đã được phát đến toàn bộ người thân trong gia đình.', sosAlert });
  } catch (error) {
    serverError(res, 'Lỗi khi kích hoạt cảnh báo SOS.', error);
  }
};

export const getActiveSOSAlerts = async (req: AuthRequest, res: Response): Promise<void> => {
  res.status(200).json({ alerts: activeSOSAlerts.filter((a) => a.familyId === req.params.familyId) });
};

export const getEmergencyMedicalId = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const profile = await loadMedicalProfile(String(req.params.memberId));
    if (!profile) {
      res.status(404).json({ message: 'Không tìm thấy hồ sơ thành viên.' });
      return;
    }
    const { member, info, medications } = profile;
    res.status(200).json({
      medicalId: {
        id: member.getId(),
        fullName: info?.fullName || member.getDisplayName(),
        relationship: member.getRelationship(),
        bloodType: info?.bloodType || 'Chưa cập nhật',
        allergies: info?.allergies || 'Không có',
        underlyingConditions: info?.underlyingConditions || 'Không có',
        activeMedications: medications,
        emergencyContacts: info?.emergencyPhone
          ? [{ displayName: info.emergencyContactName || 'Người thân', phone: info.emergencyPhone, relationship: 'Khẩn cấp' }]
          : [],
      },
    });
  } catch (error) {
    serverError(res, 'Lỗi khi tải thẻ y tế khẩn cấp.', error);
  }
};
