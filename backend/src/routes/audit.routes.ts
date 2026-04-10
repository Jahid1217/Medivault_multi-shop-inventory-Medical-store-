import { Router } from 'express';
import { getAuditLogs } from '../controllers/audit.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, adminOnly, getAuditLogs);

export default router;
