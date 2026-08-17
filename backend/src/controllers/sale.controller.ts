import { Response } from 'express';
import { query, getClient } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

export async function getSales(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const salesResult = await query(
      `SELECT id, shop_id, customer_id, customer_name, customer_phone,
              employee_id, employee_name, payment_method, total, profit, created_at
       FROM sales WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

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

export async function checkout(req: AuthRequest, res: Response) {
  const client = await getClient();

  try {
    const shopId = req.user!.shop_id;
    const userId = req.user!.id;
    const userName = req.user!.name;
    const { items, customerName, customerPhone, paymentMethod } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty.' });
    }

    if (!paymentMethod) {
      return res.status(400).json({ error: 'Payment method is required.' });
    }

    await client.query('BEGIN');

    let total = 0;
    let totalProfit = 0;

    // Validate and calculate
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
      if (new Date(med.expiry_date) < new Date(new Date().toDateString())) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Expired medicine cannot be sold: ${item.name}.` });
      }
      if (med.quantity < item.quantity) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Insufficient stock for ${item.name}. Available: ${med.quantity}` });
      }

      total += item.price * item.quantity;
      totalProfit += (item.price - Number(med.purchase_price)) * item.quantity;

      // Update stock
      await client.query(
        'UPDATE medicines SET quantity = quantity - $1 WHERE id = $2',
        [item.quantity, item.medicineId]
      );
    }

    // Create sale
    const saleResult = await client.query(
      `INSERT INTO sales (shop_id, customer_name, customer_phone, employee_id, employee_name, payment_method, total, profit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, created_at`,
      [shopId, customerName || null, customerPhone || null, userId, userName, paymentMethod, total, totalProfit]
    );

    const saleId = saleResult.rows[0].id;

    // Insert sale items
    for (const item of items) {
      await client.query(
        `INSERT INTO sale_items (sale_id, medicine_id, name, quantity, price)
         VALUES ($1, $2, $3, $4, $5)`,
        [saleId, item.medicineId, item.name, item.quantity, item.price]
      );
    }

    // Audit log
    await client.query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, userId, userName, 'COMPLETE_SALE', `Completed sale of ${items.length} items for ৳${total.toFixed(2)}`]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      id: saleId,
      shopId,
      items,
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
    await client.query('ROLLBACK');
    console.error('Checkout error:', error);
    return res.status(500).json({ error: 'Failed to process checkout.' });
  } finally {
    client.release();
  }
}
