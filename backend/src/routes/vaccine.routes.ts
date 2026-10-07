import { Router } from 'express';
import { authenticateToken } from '../middlewares/auth.middleware';
import {
  getMemberVaccineSchedule,
  generateVaccineSchedule,
  recordVaccineShot,
  addCustomVaccine,
  deleteVaccine,
} from '../controllers/vaccine.controller';

const router = Router();

router.use(authenticateToken);

router.get('/schedule/:memberId', getMemberVaccineSchedule);
router.post('/generate/:memberId', generateVaccineSchedule);
router.put('/record/:id', recordVaccineShot);
router.post('/custom', addCustomVaccine);
router.delete('/:id', deleteVaccine);

export default router;
