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

const router = Router();

router.use(authenticateToken);

router.get('/schedule/:memberId', getMemberVaccineSchedule);
router.get('/diseases', getVaccineDiseaseInfo);
router.get('/catalog', getVaccineScheduleCatalog);
router.post('/catalog', createVaccineScheduleCatalog);
router.put('/catalog/:id', updateVaccineScheduleCatalog);
router.post('/diseases', createVaccineDiseaseInfo);
router.put('/diseases/:diseaseKey', updateVaccineDiseaseInfo);
router.delete('/diseases/:diseaseKey', deleteVaccineDiseaseInfo);
router.post('/generate/:memberId', generateVaccineSchedule);
router.put('/record/:id', recordVaccineShot);
router.post('/custom', addCustomVaccine);
router.delete('/:id', deleteVaccine);
router.get('/upcoming/family/:familyId', getUpcomingVaccinesForFamily);

export default router;
