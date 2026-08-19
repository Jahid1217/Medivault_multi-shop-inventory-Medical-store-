// Delivery Routes — Schedule and track medicine deliveries to customers
import { Router } from 'express';
import { addDelivery, getDeliveries, updateDeliveryStatus } from '../controllers/delivery.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, getDeliveries);              // List deliveries (supports status/date filtering)
router.post('/', authMiddleware, adminOnly, addDelivery);    // Create new delivery schedule
router.put('/:id/status', authMiddleware, adminOnly, updateDeliveryStatus); // Update delivery status (scheduled→prepared→completed)

export default router;
