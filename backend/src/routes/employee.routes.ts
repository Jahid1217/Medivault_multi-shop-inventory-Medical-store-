import { Router } from 'express';
import { getEmployees, addEmployee, updateEmployee, deleteEmployee } from '../controllers/employee.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, adminOnly, getEmployees);
router.post('/', authMiddleware, adminOnly, addEmployee);
router.put('/:id', authMiddleware, adminOnly, updateEmployee);
router.delete('/:id', authMiddleware, adminOnly, deleteEmployee);

export default router;
