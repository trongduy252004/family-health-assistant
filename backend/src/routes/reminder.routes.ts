import { Router } from 'express';
import {
  createReminder,
  getMemberReminders,
  logReminderAction,
} from '../controllers/reminder.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/', createReminder);
router.get('/member/:familyMemberId', getMemberReminders);
router.post('/:reminderId/log', logReminderAction);

export default router;