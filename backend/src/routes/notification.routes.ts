// Notification Routes — In-app notification system
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../controllers/notification.controller.js';

const router = Router();

router.get('/', authMiddleware, getNotifications);            // Get notifications + unread count
router.put('/read-all', authMiddleware, markAllNotificationsRead); // Mark all as read
router.put('/:id/read', authMiddleware, markNotificationRead);    // Mark single as read

export default router;
