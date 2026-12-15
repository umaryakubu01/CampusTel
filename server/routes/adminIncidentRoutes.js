import { Router } from 'express';
import { list, details, updateStatus, referral } from '../controllers/adminIncidentController.js';
import adminAuth from '../middleware/adminAuth.js';

import { requireRole } from '../middleware/adminRoles.js';

const router = Router();
router.use(adminAuth, requireRole('super_admin', 'security_admin', 'medical_admin'));
router.get('/', list);
router.get('/:id', details);
router.patch('/:id/status', updateStatus);
router.post('/:id/referral', referral);
export default router;
