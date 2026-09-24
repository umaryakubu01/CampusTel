import { Router } from 'express';
import { login, me } from '../controllers/adminAuthController.js';
import adminAuth from '../middleware/adminAuth.js';
import adminLoginLimit from '../middleware/adminLoginLimit.js';

const router = Router();
router.post('/login', adminLoginLimit, login);
router.get('/me', adminAuth, me);
export default router;
