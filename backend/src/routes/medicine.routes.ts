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

router.get('/', authMiddleware, getMedicines);
router.post('/search', authMiddleware, searchMasterMedicines);
router.post('/master/import', authMiddleware, adminOnly, express.text({ type: ['text/*', 'application/csv'], limit: '25mb' }), importMasterMedicines);
router.post('/', authMiddleware, addMedicine);
router.put('/:id', authMiddleware, adminOnly, updateMedicine);
router.delete('/:id', authMiddleware, adminOnly, deleteMedicine);

export default router;
