import { Router } from 'express';
import { dashboard } from '../controllers/adminDashboardController.js';
import adminAuth from '../middleware/adminAuth.js';

import { requireRole } from '../middleware/adminRoles.js';

const router = Router();
router.use(adminAuth, requireRole('super_admin'));
router.get('/', dashboard);
export default router;
