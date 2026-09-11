import { Router } from 'express';
import { askAssistant, ocrScanDocument, getConversationHistory } from '../controllers/ai.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticateToken);

router.post('/chat', askAssistant);
router.post('/ocr-scan', ocrScanDocument);
router.get('/history', getConversationHistory);

export default router;