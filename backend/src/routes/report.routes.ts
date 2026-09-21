import { Router } from 'express';
import { getClinicalSummaryReport } from '../controllers/report.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/clinical-summary/:memberId', getClinicalSummaryReport);

export default router;
