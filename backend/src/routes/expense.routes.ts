import { Router } from 'express';
import {
  upsertHealthInsurance,
  addMedicalExpense,
  getMemberExpensesSummary,
} from '../controllers/expense.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/insurance', upsertHealthInsurance);
router.post('/', addMedicalExpense);
router.get('/member/:familyMemberId', getMemberExpensesSummary);

export default router;