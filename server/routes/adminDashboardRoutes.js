import { Router } from 'express';
import { dashboard } from '../controllers/adminDashboardController.js';
import adminAuth from '../middleware/adminAuth.js';

const router = Router();
router.use(adminAuth);
router.get('/', dashboard);
export default router;
