import { Router } from 'express';
import { AuthController } from '../controllers/AuthController';
import { requirePanel } from '../middlewares/authMiddleware';

const router = Router();

// Todas las peticiones a /api/auth requerirán token
router.post('/sync', requirePanel, AuthController.syncUser);

export default router;
