import { Router } from 'express';
import {
  createFamily,
  joinFamilyByCode,
  getMyFamilies,
  createDependentProfile,
} from '../controllers/family.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken); // Tất cả API gia đình đều yêu cầu token JWT

router.post('/create', createFamily);
router.post('/join', joinFamilyByCode);
router.get('/my-families', getMyFamilies);
router.post('/dependent', createDependentProfile);

export default router;