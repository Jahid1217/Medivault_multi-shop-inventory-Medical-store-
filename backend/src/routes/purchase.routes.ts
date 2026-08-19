// Purchase Records — History of medicine purchases from suppliers
import { Router } from 'express';
import { getPurchaseRecords } from '../controllers/purchase.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// GET / — List purchase records for the shop (auto-recorded on inventory add/update)
router.get('/', authMiddleware, getPurchaseRecords);

export default router;
