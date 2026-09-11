import { Router } from 'express';
import {
  createFamily,
  joinFamilyByCode,
  getMyFamilies,
  createDependentProfile,
  assignRole,
  removeMember,
  transferOwner,
  dissolveFamily,
  getFamilyQRCode,
} from '../controllers/family.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/create', createFamily);
router.post('/join', joinFamilyByCode);
router.get('/my-families', getMyFamilies);
router.post('/dependent', createDependentProfile);
router.post('/assign-role', assignRole);
router.post('/remove-member', removeMember);
router.post('/transfer-owner', transferOwner);
router.post('/dissolve', dissolveFamily);
router.get('/qr/:familyId', getFamilyQRCode);

export default router;