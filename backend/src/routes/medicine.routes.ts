import { Router } from 'express';
import { getMedicines, addMedicine, updateMedicine, deleteMedicine } from '../controllers/medicine.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, getMedicines);
router.post('/', authMiddleware, addMedicine);
router.put('/:id', authMiddleware, adminOnly, updateMedicine);
router.delete('/:id', authMiddleware, adminOnly, deleteMedicine);

export default router;
