import { Router } from 'express';
import { authenticateToken } from '../middlewares/auth.middleware';
import {
  getMemberVaccineSchedule,
  generateVaccineSchedule,
  recordVaccineShot,
  addCustomVaccine,
  deleteVaccine,
  getUpcomingVaccinesForFamily,
  getVaccineDiseaseInfo,
  getVaccineScheduleCatalog,
  updateVaccineScheduleCatalog,
  createVaccineScheduleCatalog,
  createVaccineDiseaseInfo,
  updateVaccineDiseaseInfo,
  deleteVaccineDiseaseInfo,
} from '../controllers/vaccine.controller';
import { requireAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.get('/schedule/:memberId', getMemberVaccineSchedule);
router.get('/diseases', getVaccineDiseaseInfo);
router.get('/catalog', getVaccineScheduleCatalog);
router.post('/catalog', requireAdmin, createVaccineScheduleCatalog);
router.put('/catalog/:id', requireAdmin, updateVaccineScheduleCatalog);
router.post('/diseases', requireAdmin, createVaccineDiseaseInfo);
router.put('/diseases/:diseaseKey', requireAdmin, updateVaccineDiseaseInfo);
router.delete('/diseases/:diseaseKey', requireAdmin, deleteVaccineDiseaseInfo);
router.post('/generate/:memberId', generateVaccineSchedule);
router.put('/record/:id', recordVaccineShot);
router.post('/custom', addCustomVaccine);
router.delete('/:id', deleteVaccine);
router.get('/upcoming/family/:familyId', getUpcomingVaccinesForFamily);

export default router;
