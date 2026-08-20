// ============================================================
// Sale Controller — Checkout & Sales History
// ============================================================
// Handles:
//   - Listing sales with item details (for Sales History page)
//   - Processing checkout (transactional: validate → deduct stock → record sale → audit log)
// ============================================================

import { Response } from 'express';
import { query, getClient } from '../db/index.js';
import { AuthRequest } from '../types/index.js';
import { isDigitsOnly, isValidPersonName, normalizeOptionalText } from '../lib/validation.js';

/**
 * GET /sales — Lists all sales for the shop, with nested sale items.
 * Returns sales in reverse chronological order.
 * Each sale includes its items (medicine name, quantity, price at time of sale).
 */
export async function getSales(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const salesResult = await query(
      `SELECT id, shop_id, customer_id, customer_name, customer_phone,
              employee_id, employee_name, payment_method, subtotal, tax_percentage, tax_amount, total, profit, created_at
       FROM sales WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    // Fetch line items for each sale (could be optimized with a JOIN in production)
    const sales = await Promise.all(
      salesResult.rows.map(async (row: any) => {
        const itemsResult = await query(
          'SELECT id, medicine_id, name, quantity, price FROM sale_items WHERE sale_id = $1',
          [row.id]
        );
        return {
          id: row.id,
          shopId: row.shop_id,
          customerId: row.customer_id,
          customerName: row.customer_name,
          customerPhone: row.customer_phone,
          employeeId: row.employee_id,
          employeeName: row.employee_name,
          paymentMethod: row.payment_method,
          subtotal: Number(row.subtotal || row.total || 0),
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
          })),
        };
      })
    );

    return res.json(sales);
  } catch (error: any) {
    console.error('GetSales error:', error);
    return res.status(500).json({ error: 'Failed to fetch sales.' });
  }
}

/**
 * POST /sales/checkout — Processes a complete sale transaction.
 *
 * This is the most critical endpoint. It runs inside a database transaction
 * to ensure atomicity: either ALL stock deductions succeed, or NONE do.
 *
 * Flow:
 *   1. Validate cart is non-empty and payment method is provided
 *   2. BEGIN transaction
 *   3. For each cart item:
 *      a. Verify medicine exists in the shop
 *      b. Verify medicine is not expired
 *      c. Verify sufficient stock
 *      d. Calculate total and profit
 *      e. Deduct stock
 *   4. Create sale record (with employee who processed it)
 *   5. Create sale_items records
 *   6. Write audit log
 *   7. COMMIT transaction
 *   8. Return sale details to frontend
 *
 * On any failure: ROLLBACK all changes and return error.
 */
export async function checkout(req: AuthRequest, res: Response) {
  const client = await getClient();

  try {
    const shopId = req.user!.shop_id;
    const userId = req.user!.id;
    const userName = req.user!.name;
    const userRole = req.user!.role;
    const { items, paymentMethod } = req.body;
    let customerName = normalizeOptionalText(req.body.customerName);
    const customerPhone = normalizeOptionalText(req.body.customerPhone);

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty.' });
    }

    if (!paymentMethod) {
      return res.status(400).json({ error: 'Payment method is required.' });
    }

    if (customerPhone && !isDigitsOnly(customerPhone)) {
      return res.status(400).json({ error: 'Customer phone must contain digits only.' });
    }

    if (customerName && !isValidPersonName(customerName)) {
      return res.status(400).json({ error: 'Customer name must contain letters only.' });
    }

    const matchedCustomer = customerPhone
      ? (await query(
          'SELECT id, name FROM customers WHERE shop_id = $1 AND phone = $2 LIMIT 1',
          [shopId, customerPhone]
        )).rows[0]
      : null;

    if (matchedCustomer) {
      if (customerName && customerName !== matchedCustomer.name) {
        return res.status(400).json({ error: 'Customer name must match the customer phone number.' });
      }
      customerName = matchedCustomer.name;
    } else if (userRole === 'employee' && customerName) {
      return res.status(403).json({ error: 'Employees cannot manually enter a customer name.' });
    }

    // Start transaction — all operations below are atomic
    await client.query('BEGIN');

    let subtotal = 0;
    let totalProfit = 0;

    // Validate each item and deduct stock
    for (const item of items) {
      const medResult = await client.query(
        'SELECT id, quantity, purchase_price, selling_price, expiry_date FROM medicines WHERE id = $1 AND shop_id = $2',
        [item.medicineId, shopId]
      );

      if (medResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Medicine ${item.name} not found.` });
      }

      const med = medResult.rows[0];
      // Reject expired medicines
      if (new Date(med.expiry_date) < new Date(new Date().toDateString())) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Expired medicine cannot be sold: ${item.name}.` });
      }
      // Reject if stock is insufficient
      if (med.quantity < item.quantity) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Insufficient stock for ${item.name}. Available: ${med.quantity}` });
      }

      // Accumulate totals (selling price × qty for revenue, margin × qty for profit)
      subtotal += item.price * item.quantity;
      totalProfit += (item.price - Number(med.purchase_price)) * item.quantity;

      // Deduct stock
      await client.query(
        'UPDATE medicines SET quantity = quantity - $1 WHERE id = $2',
        [item.quantity, item.medicineId]
      );
    }

    const taxResult = await client.query('SELECT tax_percentage FROM shops WHERE id = $1', [shopId]);
    const taxPercentage = Number(taxResult.rows[0]?.tax_percentage || 0);
    const taxAmount = Math.round((subtotal * taxPercentage / 100) * 100) / 100;
    const total = Math.round((subtotal + taxAmount) * 100) / 100;

    // Create the sale record
    const saleResult = await client.query(
      `INSERT INTO sales (shop_id, customer_id, customer_name, customer_phone, employee_id, employee_name, payment_method, subtotal, tax_percentage, tax_amount, total, profit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id, created_at`,
      [shopId, matchedCustomer?.id || null, customerName, customerPhone, userId, userName, paymentMethod, subtotal, taxPercentage, taxAmount, total, totalProfit]
    );

    const saleId = saleResult.rows[0].id;

    // Create line items (snapshots medicine name and price at time of sale)
    for (const item of items) {
      await client.query(
        `INSERT INTO sale_items (sale_id, medicine_id, name, quantity, price)
         VALUES ($1, $2, $3, $4, $5)`,
        [saleId, item.medicineId, item.name, item.quantity, item.price]
      );
    }

    // Record in audit trail
    await client.query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, userId, userName, 'COMPLETE_SALE', `Completed sale of ${items.length} items for ৳${total.toFixed(2)}`]
    );

    // Commit all changes atomically
    await client.query('COMMIT');

    return res.status(201).json({
      id: saleId,
      shopId,
      items,
      subtotal,
      taxPercentage,
      taxAmount,
      total,
      profit: totalProfit,
      customerName,
      customerPhone,
      paymentMethod,
      employeeId: userId,
      employeeName: userName,
      createdAt: saleResult.rows[0].created_at,
    });
  } catch (error: any) {
    // Rollback on any error — no partial state
    await client.query('ROLLBACK');
    console.error('Checkout error:', error);
    return res.status(500).json({ error: 'Failed to process checkout.' });
  } finally {
    client.release(); // Always release the client back to the pool
  }
}
