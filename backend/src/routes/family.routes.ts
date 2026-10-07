import { Router } from 'express';
import {
  createFamily,
  joinFamilyByCode,
  getMyFamilies,
  getFamilyMembers,
  createDependentProfile,
  assignRole,
  removeMember,
  transferOwner,
  transferDependentManager,
  dissolveFamily,
  getFamilyQRCode,
  leaveFamily,
  updateMemberProfile,
} from '../controllers/family.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/create', createFamily);
router.post('/join', joinFamilyByCode);
router.get('/my-families', getMyFamilies);
router.get('/:familyId/members', getFamilyMembers);
router.post('/dependent', createDependentProfile);
router.post('/assign-role', assignRole);
router.post('/remove-member', removeMember);
router.post('/transfer-owner', transferOwner);
router.post('/transfer-manager', transferDependentManager);
router.post('/dissolve', dissolveFamily);
router.post('/leave', leaveFamily);
router.post('/update-member', updateMemberProfile);
router.get('/qr/:familyId', getFamilyQRCode);

export default router;