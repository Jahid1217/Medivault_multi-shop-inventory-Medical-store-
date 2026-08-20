// ============================================================
// Sale Controller - Checkout & Sales History
// ============================================================

import { Response } from 'express';
import { query, getClient } from '../db/index.js';
import { AuthRequest } from '../types/index.js';
import { isDigitsOnly, isValidPersonName, normalizeOptionalText } from '../lib/validation.js';

type DiscountType = 'percent' | 'fixed';

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeDiscountType(value: any): DiscountType {
  return value === 'percent' ? 'percent' : 'fixed';
}

function discountAmount(baseAmount: number, type: DiscountType, rawValue: any) {
  const value = Number(rawValue || 0);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Discount values must be zero or greater.');
  }
  if (type === 'percent') {
    if (value > 100) throw new Error('Percentage discounts cannot exceed 100%.');
    return roundMoney(baseAmount * value / 100);
  }
  if (value > baseAmount) throw new Error('Fixed discounts cannot exceed the applicable amount.');
  return roundMoney(value);
}

function requiredText(value: any) {
  return String(value || '').trim();
}

export async function getSales(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const salesResult = await query(
      `SELECT id, shop_id, customer_id, customer_name, customer_phone,
              employee_id, employee_name, payment_method, subtotal, product_discount_amount,
              order_discount_type, order_discount_value, order_discount_amount, total_discount_amount,
              payment_status, paid_amount, change_amount, payment_mobile_number, payment_transaction_id,
              card_tid, card_last4,
              tax_percentage, tax_amount, total, profit, created_at
       FROM sales WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    const sales = await Promise.all(
      salesResult.rows.map(async (row: any) => {
        const itemsResult = await query(
          `SELECT id, medicine_id, name, quantity, price, discount_type, discount_value, discount_amount, line_total
           FROM sale_items WHERE sale_id = $1`,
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
            quantity: Number(item.quantity || 0),
            price: Number(item.price || 0),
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
    const userRole = req.user!.role;
    const { items, paymentMethod } = req.body;
    const paymentDetails = req.body.paymentDetails || {};
    const orderDiscountType = normalizeDiscountType(req.body.orderDiscountType);
    const orderDiscountValue = Number(req.body.orderDiscountValue || 0);
    let customerName = normalizeOptionalText(req.body.customerName);
    const customerPhone = normalizeOptionalText(req.body.customerPhone);

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty.' });
    }

    if (!paymentMethod) {
      return res.status(400).json({ error: 'Payment method is required.' });
    }

    if (!['cash', 'bkash', 'nogod', 'card'].includes(paymentMethod)) {
      return res.status(400).json({ error: 'Invalid payment method.' });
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

    await client.query('BEGIN');

    let subtotal = 0;
    let productDiscountAmount = 0;
    let totalProfit = 0;
    const normalizedItems: any[] = [];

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

      const quantity = Number(item.quantity || 0);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Invalid quantity for ${item.name}.` });
      }

      if (med.quantity < quantity) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Insufficient stock for ${item.name}. Available: ${med.quantity}` });
      }

      const unitPrice = Number(med.selling_price);
      const lineOriginalTotal = roundMoney(unitPrice * quantity);
      const itemDiscountType = normalizeDiscountType(item.discountType);
      let itemDiscountAmount = 0;
      try {
        itemDiscountAmount = discountAmount(lineOriginalTotal, itemDiscountType, item.discountValue);
      } catch (error: any) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `${item.name}: ${error.message}` });
      }
      const lineTotal = roundMoney(lineOriginalTotal - itemDiscountAmount);

      subtotal += lineOriginalTotal;
      productDiscountAmount += itemDiscountAmount;
      totalProfit += (unitPrice - Number(med.purchase_price)) * quantity;
      normalizedItems.push({
        medicineId: item.medicineId,
        name: item.name,
        quantity,
        price: unitPrice,
        discountType: itemDiscountType,
        discountValue: Number(item.discountValue || 0),
        discountAmount: itemDiscountAmount,
        lineTotal,
      });

      await client.query(
        'UPDATE medicines SET quantity = quantity - $1 WHERE id = $2',
        [quantity, item.medicineId]
      );
    }

    const taxResult = await client.query('SELECT tax_percentage FROM shops WHERE id = $1', [shopId]);
    const taxPercentage = Number(taxResult.rows[0]?.tax_percentage || 0);
    subtotal = roundMoney(subtotal);
    productDiscountAmount = roundMoney(productDiscountAmount);
    const afterProductDiscount = roundMoney(subtotal - productDiscountAmount);
    let orderDiscountAmount = 0;
    try {
      orderDiscountAmount = discountAmount(afterProductDiscount, orderDiscountType, orderDiscountValue);
    } catch (error: any) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: error.message });
    }
    const totalDiscountAmount = roundMoney(productDiscountAmount + orderDiscountAmount);
    const discountedSubtotal = roundMoney(afterProductDiscount - orderDiscountAmount);
    const taxAmount = roundMoney(discountedSubtotal * taxPercentage / 100);
    const total = roundMoney(discountedSubtotal + taxAmount);
    totalProfit = roundMoney(totalProfit - totalDiscountAmount);

    const paidAmount = paymentMethod === 'cash' ? roundMoney(Number(paymentDetails.paidAmount || 0)) : total;
    const changeAmount = paymentMethod === 'cash' ? roundMoney(paidAmount - total) : 0;
    const paymentMobileNumber = requiredText(paymentDetails.mobileNumber);
    const paymentTransactionId = requiredText(paymentDetails.transactionId);
    const cardTid = requiredText(paymentDetails.tid);
    const cardLast4 = requiredText(paymentDetails.cardLast4);

    if (paymentMethod === 'cash') {
      if (!Number.isFinite(paidAmount) || paidAmount < total) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Customer paid amount must be at least the payable amount.' });
      }
    }

    if (paymentMethod === 'bkash' || paymentMethod === 'nogod') {
      const hasValidMobileReference = (paymentMobileNumber && isDigitsOnly(paymentMobileNumber)) || Boolean(paymentTransactionId);
      if (!hasValidMobileReference) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Mobile number or Transaction ID is required for mobile payments.' });
      }
    }

    if (paymentMethod === 'card') {
      const hasValidCardReference = Boolean(cardTid) || /^\d{4}$/.test(cardLast4);
      if (!hasValidCardReference) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Card TID or exactly 4 card digits are required.' });
      }
    }

    const saleResult = await client.query(
      `INSERT INTO sales (shop_id, customer_id, customer_name, customer_phone, employee_id, employee_name, payment_method, subtotal, product_discount_amount, order_discount_type, order_discount_value, order_discount_amount, total_discount_amount, payment_status, paid_amount, change_amount, payment_mobile_number, payment_transaction_id, card_tid, card_last4, tax_percentage, tax_amount, total, profit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24) RETURNING id, created_at`,
      [shopId, matchedCustomer?.id || null, customerName, customerPhone, userId, userName, paymentMethod, subtotal, productDiscountAmount, orderDiscountType, orderDiscountValue, orderDiscountAmount, totalDiscountAmount, 'paid', paidAmount, changeAmount, paymentMobileNumber || null, paymentTransactionId || null, cardTid || null, cardLast4 || null, taxPercentage, taxAmount, total, totalProfit]
    );

    const saleId = saleResult.rows[0].id;

    for (const item of normalizedItems) {
      await client.query(
        `INSERT INTO sale_items (sale_id, medicine_id, name, quantity, price, discount_type, discount_value, discount_amount, line_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [saleId, item.medicineId, item.name, item.quantity, item.price, item.discountType, item.discountValue, item.discountAmount, item.lineTotal]
      );
    }

    await client.query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, userId, userName, 'COMPLETE_SALE', `Completed sale of ${items.length} items for Tk ${total.toFixed(2)}`]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      id: saleId,
      shopId,
      items: normalizedItems,
      subtotal,
      productDiscountAmount,
      orderDiscountType,
      orderDiscountValue,
      orderDiscountAmount,
      totalDiscountAmount,
      paymentStatus: 'paid',
      paidAmount,
      changeAmount,
      paymentMobileNumber,
      paymentTransactionId,
      cardTid,
      cardLast4,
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
    await client.query('ROLLBACK');
    console.error('Checkout error:', error);
    return res.status(500).json({ error: 'Failed to process checkout.' });
  } finally {
    client.release();
  }
}
