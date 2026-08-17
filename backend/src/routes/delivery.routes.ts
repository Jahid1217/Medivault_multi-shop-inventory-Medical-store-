import { Router } from 'express';
import { addDelivery, getDeliveries, updateDeliveryStatus } from '../controllers/delivery.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, getDeliveries);
router.post('/', authMiddleware, adminOnly, addDelivery);
router.put('/:id/status', authMiddleware, adminOnly, updateDeliveryStatus);

export default router;
