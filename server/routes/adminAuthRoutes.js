import { Router } from 'express';
import { login, me, changePassword } from '../controllers/adminAuthController.js';
import adminAuth from '../middleware/adminAuth.js';
import adminLoginLimit from '../middleware/adminLoginLimit.js';

const router = Router();
router.post('/login', adminLoginLimit, login);
router.get('/me', adminAuth, me);
router.post('/change-password', adminAuth, changePassword);
export default router;
