// ============================================================
// Sale Routes — Checkout & Sales History
// ============================================================

import { Router } from 'express';
import { getSales, checkout } from '../controllers/sale.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// GET / — List all sales for the shop (supports date filtering via query params)
router.get('/', authMiddleware, getSales);

// POST /checkout — Process a complete sale transaction
// Expects: { items: SaleItem[], customerName?, customerPhone?, paymentMethod? }
// Deducts stock, records sale + purchase records, calculates profit
router.post('/checkout', authMiddleware, checkout);

export default router;
