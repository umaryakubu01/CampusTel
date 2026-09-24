import { Router } from 'express';
import { list, details, create, update, remove } from '../controllers/adminAnnouncementController.js';
import adminAuth from '../middleware/adminAuth.js';

const router = Router();
router.use(adminAuth);
router.get('/', list);
router.post('/', create);
router.get('/:id', details);
router.patch('/:id', update);
router.delete('/:id', remove);
export default router;
