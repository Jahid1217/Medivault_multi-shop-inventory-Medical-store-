import { Router } from 'express';
import { getCustomers, addCustomer, updateCustomer, deleteCustomer, getCustomerSales } from '../controllers/customer.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.get('/', authMiddleware, getCustomers);
router.post('/', authMiddleware, addCustomer);
router.put('/:id', authMiddleware, updateCustomer);
router.delete('/:id', authMiddleware, deleteCustomer);
router.get('/:id/sales', authMiddleware, getCustomerSales);

export default router;
