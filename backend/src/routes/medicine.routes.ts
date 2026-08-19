// ============================================================
// Medicine Routes — Inventory CRUD & Master Catalog
// ============================================================
// All routes require authentication.
// Admin-only: PUT /:id, DELETE /:id, POST /master/import
// ============================================================

import { Router } from 'express';
import express from 'express';
import {
  getMedicines,
  addMedicine,
  updateMedicine,
  deleteMedicine,
  importMasterMedicines,
  searchMasterMedicines,
} from '../controllers/medicine.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

// GET / — List all medicines for the authenticated user's shop
router.get('/', authMiddleware, getMedicines);

// POST /search — Fuzzy search the master medicine catalog (Elasticsearch or SQL fallback)
// Used by the POS and Inventory forms for autocomplete
router.post('/search', authMiddleware, searchMasterMedicines);

// POST /master/import — Bulk import master medicine catalog from CSV
// Uses express.text() middleware to parse raw CSV body (up to 25 MB)
router.post('/master/import', authMiddleware, adminOnly, express.text({ type: ['text/*', 'application/csv'], limit: '25mb' }), importMasterMedicines);

// POST / — Add a new medicine batch to inventory
router.post('/', authMiddleware, addMedicine);

// PUT /:id — Update an existing medicine (admin only)
router.put('/:id', authMiddleware, adminOnly, updateMedicine);

// DELETE /:id — Remove a medicine from inventory (admin only)
router.delete('/:id', authMiddleware, adminOnly, deleteMedicine);

export default router;
