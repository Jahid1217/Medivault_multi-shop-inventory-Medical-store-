import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../controllers/notification.controller.js';

const router = Router();

router.get('/', authMiddleware, getNotifications);
router.put('/read-all', authMiddleware, markAllNotificationsRead);
router.put('/:id/read', authMiddleware, markNotificationRead);

export default router;
