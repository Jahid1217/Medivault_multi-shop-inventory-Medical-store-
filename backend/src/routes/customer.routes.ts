// ============================================================
// Customer Routes — Directory & Sales Lookup
// ============================================================

import { Router } from 'express';
import { getCustomers, addCustomer, updateCustomer, deleteCustomer, getCustomerSales } from '../controllers/customer.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, getCustomers);       // List all customers for the shop
router.post('/', authMiddleware, addCustomer);       // Add new customer
router.put('/:id', authMiddleware, updateCustomer);  // Update customer details
router.delete('/:id', authMiddleware, deleteCustomer); // Remove customer
router.get('/:id/sales', authMiddleware, getCustomerSales); // Get sales history for a customer

export default router;
