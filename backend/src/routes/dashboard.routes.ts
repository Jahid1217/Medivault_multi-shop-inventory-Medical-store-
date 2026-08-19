// Dashboard — Aggregated stats and recent activity for the home screen
import { Router } from 'express';
import { getDashboardStats } from '../controllers/dashboard.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// GET /stats — Returns inventory stats, sales totals, alerts, recent sales, top medicines, deliveries
router.get('/stats', authMiddleware, getDashboardStats);

export default router;
