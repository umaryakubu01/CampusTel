import { Router } from 'express';
import { list, details, updateStatus } from '../controllers/adminIncidentController.js';
import adminAuth from '../middleware/adminAuth.js';

const router = Router();
router.use(adminAuth);
router.get('/', list);
router.get('/:id', details);
router.patch('/:id/status', updateStatus);
export default router;
