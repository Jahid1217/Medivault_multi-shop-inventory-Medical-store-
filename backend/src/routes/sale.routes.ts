import { Router } from 'express';
import { getSales, checkout } from '../controllers/sale.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, getSales);
router.post('/checkout', authMiddleware, checkout);

export default router;
