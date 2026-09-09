import { Router } from 'express';
import { addVitalSign, getMemberVitalSigns } from '../controllers/vitalSign.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/', addVitalSign);
router.get('/member/:familyMemberId', getMemberVitalSigns);

export default router;