import { Router } from 'express';
import {
  upsertHealthInsurance,
  addMedicalExpense,
  getMemberExpensesSummary,
  getFamilyExpensesStats,
  deleteMedicalExpense,
} from '../controllers/expense.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/insurance', upsertHealthInsurance);
router.post('/', addMedicalExpense);
router.get('/member/:familyMemberId', getMemberExpensesSummary);
router.get('/family-stats/:familyId', getFamilyExpensesStats);
router.delete('/:id', deleteMedicalExpense);

export default router;
