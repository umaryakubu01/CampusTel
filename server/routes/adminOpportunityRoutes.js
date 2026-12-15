import { Router } from 'express';
import { list, details, create, update, remove } from '../controllers/adminOpportunityController.js';
import adminAuth from '../middleware/adminAuth.js';

import { requireRole } from '../middleware/adminRoles.js';

const router = Router();
router.use(adminAuth, requireRole('super_admin'));
router.get('/', list);
router.post('/', create);
router.get('/:id', details);
router.patch('/:id', update);
router.delete('/:id', remove);
export default router;
