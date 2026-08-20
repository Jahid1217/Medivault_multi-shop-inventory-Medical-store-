import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';
import { isDigitsOnly, isValidPersonName } from '../lib/validation.js';

const duplicatePhoneMessage = 'This phone number already exists.';

export async function getCustomers(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, shop_id, name, phone, address, recurring_medicines, created_at
       FROM customers WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    const customers = result.rows.map((row: any) => ({
      id: row.id,
      shopId: row.shop_id,
      name: row.name,
      phone: row.phone,
      address: row.address,
      recurringMedicines: row.recurring_medicines || [],
      createdAt: row.created_at,
    }));

    return res.json(customers);
  } catch (error: any) {
    console.error('GetCustomers error:', error);
    return res.status(500).json({ error: 'Failed to fetch customers.' });
  }
}

export async function addCustomer(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { address, recurringMedicines } = req.body;
    const name = String(req.body.name ?? '').trim();
    const phone = String(req.body.phone ?? '').trim();

    if (!name || !phone) {
      return res.status(400).json({ error: 'Name and phone are required.' });
    }

    if (!isValidPersonName(name)) {
      return res.status(400).json({ error: 'Customer name must contain letters only.' });
    }

    if (!isDigitsOnly(phone)) {
      return res.status(400).json({ error: 'Customer phone must contain digits only.' });
    }

    const duplicate = await query(
      'SELECT id FROM customers WHERE shop_id = $1 AND phone = $2 LIMIT 1',
      [shopId, phone]
    );
    if (duplicate.rows.length > 0) {
      return res.status(409).json({ error: duplicatePhoneMessage });
    }

    const result = await query(
      `INSERT INTO customers (shop_id, name, phone, address, recurring_medicines)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
      [shopId, name, phone, address || null, recurringMedicines || []]
    );

    return res.status(201).json({
      id: result.rows[0].id,
      shopId,
      name,
      phone,
      address: address || null,
      recurringMedicines: recurringMedicines || [],
      createdAt: result.rows[0].created_at,
    });
  } catch (error: any) {
    console.error('AddCustomer error:', error);
    if (error?.code === '23505' || String(error?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: duplicatePhoneMessage });
    }
    return res.status(500).json({ error: 'Failed to add customer.' });
  }
}

export async function updateCustomer(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const { address, recurringMedicines } = req.body;
    const name = String(req.body.name ?? '').trim();
    const phone = String(req.body.phone ?? '').trim();

    if (!name || !phone) {
      return res.status(400).json({ error: 'Name and phone are required.' });
    }

    if (!isValidPersonName(name)) {
      return res.status(400).json({ error: 'Customer name must contain letters only.' });
    }

    if (!isDigitsOnly(phone)) {
      return res.status(400).json({ error: 'Customer phone must contain digits only.' });
    }

    const existing = await query('SELECT id FROM customers WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const duplicate = await query(
      'SELECT id FROM customers WHERE shop_id = $1 AND phone = $2 AND id <> $3 LIMIT 1',
      [shopId, phone, id]
    );
    if (duplicate.rows.length > 0) {
      return res.status(409).json({ error: duplicatePhoneMessage });
    }

    await query(
      `UPDATE customers SET name = $1, phone = $2, address = $3, recurring_medicines = $4
       WHERE id = $5 AND shop_id = $6`,
      [name, phone, address || null, recurringMedicines || [], id, shopId]
    );

    return res.json({ message: 'Customer updated successfully.' });
  } catch (error: any) {
    console.error('UpdateCustomer error:', error);
    if (error?.code === '23505' || String(error?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: duplicatePhoneMessage });
    }
    return res.status(500).json({ error: 'Failed to update customer.' });
  }
}

export async function deleteCustomer(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;

    const existing = await query('SELECT id FROM customers WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    await query('DELETE FROM customers WHERE id = $1 AND shop_id = $2', [id, shopId]);
    return res.json({ message: 'Customer deleted successfully.' });
  } catch (error: any) {
    console.error('DeleteCustomer error:', error);
    return res.status(500).json({ error: 'Failed to delete customer.' });
  }
}

export async function getCustomerSales(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;

    // Get customer phone
    const customerResult = await query('SELECT phone FROM customers WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (customerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const phone = customerResult.rows[0].phone;

    const salesResult = await query(
      `SELECT id, shop_id, customer_name, customer_phone, employee_name, payment_method, subtotal,
              product_discount_amount, order_discount_type, order_discount_value, order_discount_amount,
              total_discount_amount, payment_status, paid_amount, change_amount, payment_mobile_number,
              payment_transaction_id, card_tid, card_last4, tax_percentage, tax_amount, total, profit, created_at
       FROM sales WHERE shop_id = $1 AND customer_phone = $2 ORDER BY created_at DESC`,
      [shopId, phone]
    );

    const sales = await Promise.all(
      salesResult.rows.map(async (row: any) => {
        const itemsResult = await query(
          'SELECT medicine_id, name, quantity, price, discount_type, discount_value, discount_amount, line_total FROM sale_items WHERE sale_id = $1',
          [row.id]
        );
        return {
          id: row.id,
          shopId: row.shop_id,
          customerName: row.customer_name,
          customerPhone: row.customer_phone,
          employeeName: row.employee_name,
          paymentMethod: row.payment_method,
          subtotal: Number(row.subtotal || row.total || 0),
          productDiscountAmount: Number(row.product_discount_amount || 0),
          orderDiscountType: row.order_discount_type || 'fixed',
          orderDiscountValue: Number(row.order_discount_value || 0),
          orderDiscountAmount: Number(row.order_discount_amount || 0),
          totalDiscountAmount: Number(row.total_discount_amount || 0),
          paymentStatus: row.payment_status || 'paid',
          paidAmount: Number(row.paid_amount || row.total || 0),
          changeAmount: Number(row.change_amount || 0),
          paymentMobileNumber: row.payment_mobile_number || '',
          paymentTransactionId: row.payment_transaction_id || '',
          cardTid: row.card_tid || '',
          cardLast4: row.card_last4 || '',
          taxPercentage: Number(row.tax_percentage || 0),
          taxAmount: Number(row.tax_amount || 0),
          total: Number(row.total),
          profit: Number(row.profit),
          createdAt: row.created_at,
          items: itemsResult.rows.map((item: any) => ({
            medicineId: item.medicine_id,
            name: item.name,
            quantity: item.quantity,
            price: Number(item.price),
            discountType: item.discount_type || 'fixed',
            discountValue: Number(item.discount_value || 0),
            discountAmount: Number(item.discount_amount || 0),
            lineTotal: Number(item.line_total || Number(item.price || 0) * Number(item.quantity || 0)),
          })),
        };
      })
    );

    return res.json(sales);
  } catch (error: any) {
    console.error('GetCustomerSales error:', error);
    return res.status(500).json({ error: 'Failed to fetch customer sales.' });
  }
}
