// Audit Logs — Admin-only activity trail
import { Router } from 'express';
import { getAuditLogs } from '../controllers/audit.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

// GET / — List audit logs with optional date/user/action filtering (admin only)
router.get('/', authMiddleware, adminOnly, getAuditLogs);

export default router;
