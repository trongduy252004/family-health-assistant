import { Router } from 'express';
import { getClinicalSummaryReport } from '../controllers/report.controller';
import { getFamilySummaryReport } from '../controllers/familyReport.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/clinical-summary/:memberId', getClinicalSummaryReport);
router.get('/family-summary/:familyId', getFamilySummaryReport);

export default router;
