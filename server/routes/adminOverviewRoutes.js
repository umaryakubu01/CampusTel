import { Router } from 'express';
import adminAuth from '../middleware/adminAuth.js';
import { requireRole, roles } from '../middleware/adminRoles.js';
import { overview } from '../controllers/adminOverviewController.js';
const router = Router();
router.get('/', adminAuth, requireRole(...roles), overview);
export default router;
