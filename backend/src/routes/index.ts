import { Router } from 'express';
import {
  getHealth,
  getSession,
  postCalculateTotals,
} from '../controllers/systemController.ts';
import { postUploadImage } from '../controllers/uploadController.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';

const apiRouter = Router();

apiRouter.get('/health', getHealth);
apiRouter.get('/auth/session', requireAuth, getSession);
apiRouter.post(
  '/calculations/totals',
  requireAuth,
  requireRole('super_admin', 'manager', 'staff'),
  postCalculateTotals
);
apiRouter.post(
  '/uploads/image',
  requireAuth,
  requireRole('super_admin', 'manager'),
  postUploadImage
);

export default apiRouter;
