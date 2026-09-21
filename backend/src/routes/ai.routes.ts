import { Router } from 'express';
import {
  askAssistant,
  ocrScanDocument,
  getConversationHistory,
  symptomTriageHandler,
  drugInteractionHandler,
  familyHealthScoreHandler,
} from '../controllers/ai.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/chat', askAssistant);
router.post('/ask', askAssistant);
router.post('/ocr-scan', ocrScanDocument);
router.post('/ocr', ocrScanDocument);
router.get('/history', getConversationHistory);

// Big Update Endpoints
router.post('/symptom-triage', symptomTriageHandler);
router.post('/drug-interaction', drugInteractionHandler);
router.get('/family-health-score/:familyId', familyHealthScoreHandler);

export default router;