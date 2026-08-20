import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { exportExcelReport, exportPdfReport, getReports, viewHtmlReport } from '../controllers/report.controller.js';

const router = Router();

router.get('/', authMiddleware, getReports);
router.get('/export/excel', authMiddleware, exportExcelReport);
router.get('/export/pdf', authMiddleware, exportPdfReport);
router.get('/view/html', authMiddleware, viewHtmlReport);

export default router;
