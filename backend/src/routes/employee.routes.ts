// ============================================================
// Employee Routes — Staff Management (Admin Only)
// ============================================================
// ALL routes in this module require admin privileges.
// Manages employee accounts, profile pictures, and NID documents.
// ============================================================

import { Router } from 'express';
import { getEmployees, getEmployee, addEmployee, updateEmployee, deleteEmployee, downloadEmployeeDocument, viewEmployeeProfilePicture } from '../controllers/employee.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, adminOnly, getEmployees);    // List all employees for the shop
router.get('/:id', authMiddleware, adminOnly, getEmployee);  // Get single employee details
router.get('/:id/profile-picture', authMiddleware, adminOnly, viewEmployeeProfilePicture); // Download employee's profile image
router.get('/:id/nid-document', authMiddleware, adminOnly, downloadEmployeeDocument);       // Download employee's NID document
router.post('/', authMiddleware, adminOnly, addEmployee);     // Create new employee account
router.put('/:id', authMiddleware, adminOnly, updateEmployee); // Update employee info
router.delete('/:id', authMiddleware, adminOnly, deleteEmployee); // Deactivate/delete employee

export default router;
