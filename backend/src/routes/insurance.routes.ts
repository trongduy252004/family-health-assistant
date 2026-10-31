import { Router } from 'express';
import { addOrUpdateInsurance, getMemberInsurance, getExpiringInsurances } from '../controllers/insurance.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/expiring', getExpiringInsurances);
router.post('/', addOrUpdateInsurance);
router.get('/member/:memberId', getMemberInsurance);

export default router;
