import { Router } from 'express';
import { addOrUpdateInsurance, getMemberInsurance } from '../controllers/insurance.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/', addOrUpdateInsurance);
router.get('/member/:memberId', getMemberInsurance);

export default router;
