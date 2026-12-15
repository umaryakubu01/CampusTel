import { Router } from 'express';
import { list, details, updateStatus } from '../controllers/adminSupportController.js';
import adminAuth from '../middleware/adminAuth.js';

import { requireRole } from '../middleware/adminRoles.js';

const router = Router();
router.use(adminAuth, requireRole('super_admin', 'support_admin'));
router.get('/', list);
router.get('/:id', details);
router.patch('/:id/status', updateStatus);
export default router;
