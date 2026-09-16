import { Router } from 'express';
import {
  register,
  verifyRegisterOtp,
  forgotPassword,
  verifyOtp,
  resetPassword,
  login,
  getProfile,
  updateProfile,
  changePassword,
} from '../controllers/auth.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

router.post('/register', register);
router.post('/verify-register-otp', verifyRegisterOtp);
router.post('/forgot-password', forgotPassword);
router.post('/verify-otp', verifyOtp);
router.post('/reset-password', resetPassword);
router.post('/login', login);
router.get('/me', authenticateToken, getProfile);
router.get('/profile', authenticateToken, getProfile);
router.put('/profile', authenticateToken, updateProfile);
router.put('/change-password', authenticateToken, changePassword);
router.post('/change-password', authenticateToken, changePassword);

export default router;