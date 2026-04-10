import { Router } from 'express';
import { getPurchaseRecords } from '../controllers/purchase.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, getPurchaseRecords);

export default router;
