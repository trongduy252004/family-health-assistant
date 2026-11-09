import { Router } from 'express';
import {
  askAssistant,
  ocrScanDocument,
  prescriptionScanHandler,
  getConversationHistory,
  symptomTriageHandler,
  drugInteractionHandler,
  familyHealthScoreHandler,
  voiceHealthParseHandler,
  meterImageParseHandler,
  proactiveBriefingHandler,
  doctorVisitSummaryHandler,
} from '../controllers/ai.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/chat', askAssistant);
router.post('/ask', askAssistant);
router.post('/ocr-scan', ocrScanDocument);
router.post('/ocr', ocrScanDocument);
router.post('/scan-prescription', prescriptionScanHandler);
router.post('/ocr-prescription', prescriptionScanHandler);
router.get('/history', getConversationHistory);

// Health AI Modules
router.post('/symptom-triage', symptomTriageHandler);
router.post('/drug-interaction', drugInteractionHandler);
router.get('/family-health-score/:familyId', familyHealthScoreHandler);

// Autonomous AI Engine Endpoints
router.post('/voice-health-parse', voiceHealthParseHandler);
router.post('/meter-image-parse', meterImageParseHandler);
router.get('/proactive-briefing/:memberId', proactiveBriefingHandler);
router.get('/doctor-visit-summary/:memberId', doctorVisitSummaryHandler);

export default router;