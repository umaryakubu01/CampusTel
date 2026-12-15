import { Router } from 'express';
import { list, details, create, update, publication, remove } from '../controllers/adminAnnouncementController.js';
import adminAuth from '../middleware/adminAuth.js';

import { requireRole } from '../middleware/adminRoles.js';

const router = Router();
router.use(adminAuth, requireRole('super_admin', 'department_admin', 'security_admin', 'medical_admin', 'support_admin'));
router.get('/', list);
router.post('/', create);
router.get('/:id', details);
router.patch('/:id', update);
router.patch('/:id/publication', publication);
router.delete('/:id', remove);
export default router;
