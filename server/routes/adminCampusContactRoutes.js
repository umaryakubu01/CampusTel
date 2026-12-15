import { Router } from 'express';
import adminAuth from '../middleware/adminAuth.js';
import { requireRole } from '../middleware/adminRoles.js';
import { list, details, create, update, publication } from '../controllers/adminCampusContactController.js';

export function contactRoutes(role) {
  const router = Router();
  router.use(adminAuth, requireRole('super_admin', role));
  router.get('/', list);
  router.post('/', create);
  router.get('/:id', details);
  router.patch('/:id', update);
  router.patch('/:id/publication', publication);
  return router;
}
