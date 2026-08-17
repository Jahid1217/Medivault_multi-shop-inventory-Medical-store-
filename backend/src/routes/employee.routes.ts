import { Router } from 'express';
import { getEmployees, getEmployee, addEmployee, updateEmployee, deleteEmployee, downloadEmployeeDocument, viewEmployeeProfilePicture } from '../controllers/employee.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, adminOnly, getEmployees);
router.get('/:id', authMiddleware, adminOnly, getEmployee);
router.get('/:id/profile-picture', authMiddleware, adminOnly, viewEmployeeProfilePicture);
router.get('/:id/nid-document', authMiddleware, adminOnly, downloadEmployeeDocument);
router.post('/', authMiddleware, adminOnly, addEmployee);
router.put('/:id', authMiddleware, adminOnly, updateEmployee);
router.delete('/:id', authMiddleware, adminOnly, deleteEmployee);

export default router;
