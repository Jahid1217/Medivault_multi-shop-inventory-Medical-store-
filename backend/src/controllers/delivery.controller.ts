import { Response } from 'express';
import { query, getClient } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

const deliveryHorizonDays = Number(process.env.DELIVERY_WARNING_DAYS || 14);

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function dateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function deliveryTiming(deliveryDate: string) {
  const today = dateOnly(new Date());
  if (deliveryDate < today) return 'overdue';
  if (deliveryDate === today) return 'due_today';
  if (deliveryDate <= dateOnly(addDays(new Date(), deliveryHorizonDays))) return 'due_soon';
  return 'upcoming';
}

function stockState(available: number, required: number, cumulativeRequired: number) {
  if (available <= 0) return 'unavailable';
  if (available < required) return 'insufficient';
  if (available < cumulativeRequired) return 'future_shortage';
  return 'available';
}

function mapDelivery(row: any, cumulativeRequired: number) {
  const availableQuantity = new Date(row.expiry_date) < new Date(new Date().toDateString()) ? 0 : Number(row.available_quantity || 0);
  return {
    id: row.id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    medicineId: row.medicine_id,
    medicineName: row.medicine_name,
    medicineStrength: row.strength,
    requiredQuantity: Number(row.required_quantity),
    availableQuantity,
    cumulativeRequired,
    deliveryDate: row.delivery_date,
    deliveryStatus: row.status,
    timingStatus: deliveryTiming(row.delivery_date),
    stockStatus: stockState(availableQuantity, Number(row.required_quantity), cumulativeRequired),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getDeliveryRows(shopId: string) {
  const endDate = dateOnly(addDays(new Date(), 90));
  const result = await query(
    `SELECT d.id, d.customer_id, c.name as customer_name, c.phone as customer_phone,
            d.medicine_id, m.name as medicine_name, m.strength, m.quantity as available_quantity,
            m.expiry_date, d.required_quantity, d.delivery_date, d.status, d.notes,
            d.created_at, d.updated_at
     FROM customer_deliveries d
     JOIN customers c ON c.id = d.customer_id
     JOIN medicines m ON m.id = d.medicine_id
     WHERE d.shop_id = $1 AND d.status IN ('scheduled', 'prepared') AND d.delivery_date <= $2
     ORDER BY d.medicine_id, d.delivery_date ASC, d.created_at ASC`,
    [shopId, endDate]
  );

  const totalsByMedicine = new Map<string, number>();
  return result.rows.map((row: any) => {
    const nextTotal = (totalsByMedicine.get(row.medicine_id) || 0) + Number(row.required_quantity);
    totalsByMedicine.set(row.medicine_id, nextTotal);
    return mapDelivery(row, nextTotal);
  });
}

export async function getDeliveries(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const deliveries = await getDeliveryRows(shopId);
    return res.json(deliveries);
  } catch (error: any) {
    console.error('GetDeliveries error:', error);
    return res.status(500).json({ error: 'Failed to fetch customer deliveries.' });
  }
}

export async function addDelivery(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { customerId, medicineId, requiredQuantity, deliveryDate, notes } = req.body;

    if (!customerId || !medicineId || !requiredQuantity || !deliveryDate) {
      return res.status(400).json({ error: 'Customer, medicine, quantity, and delivery date are required.' });
    }
    if (Number(requiredQuantity) <= 0) {
      return res.status(400).json({ error: 'Required quantity must be greater than zero.' });
    }

    const ownership = await query(
      `SELECT
        (SELECT id FROM customers WHERE id = $1 AND shop_id = $3) as customer_id,
        (SELECT id FROM medicines WHERE id = $2 AND shop_id = $3) as medicine_id`,
      [customerId, medicineId, shopId]
    );
    if (!ownership.rows[0]?.customer_id || !ownership.rows[0]?.medicine_id) {
      return res.status(404).json({ error: 'Customer or medicine not found.' });
    }

    const result = await query(
      `INSERT INTO customer_deliveries (shop_id, customer_id, medicine_id, required_quantity, delivery_date, notes, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW()) RETURNING id`,
      [shopId, customerId, medicineId, Number(requiredQuantity), deliveryDate, notes || null]
    );

    return res.status(201).json({ id: result.rows[0].id, message: 'Delivery scheduled successfully.' });
  } catch (error: any) {
    console.error('AddDelivery error:', error);
    return res.status(500).json({ error: 'Failed to schedule delivery.' });
  }
}

export async function updateDeliveryStatus(req: AuthRequest, res: Response) {
  const client = await getClient();
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const { status } = req.body;

    if (!['scheduled', 'prepared', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid delivery status.' });
    }

    await client.query('BEGIN');
    const deliveryResult = await client.query(
      `SELECT d.id, d.status, d.required_quantity, d.medicine_id, m.quantity, m.expiry_date
       FROM customer_deliveries d
       JOIN medicines m ON m.id = d.medicine_id
       WHERE d.id = $1 AND d.shop_id = $2`,
      [id, shopId]
    );

    if (deliveryResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Delivery not found.' });
    }

    const delivery = deliveryResult.rows[0];
    if (delivery.status === 'completed') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Completed deliveries cannot be changed.' });
    }

    if (status === 'completed') {
      if (new Date(delivery.expiry_date) < new Date(new Date().toDateString())) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Expired medicine cannot be delivered.' });
      }
      if (Number(delivery.quantity) < Number(delivery.required_quantity)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Insufficient stock to complete this delivery.' });
      }
      await client.query('UPDATE medicines SET quantity = quantity - $1 WHERE id = $2', [delivery.required_quantity, delivery.medicine_id]);
    }

    await client.query('UPDATE customer_deliveries SET status = $1, updated_at = NOW() WHERE id = $2 AND shop_id = $3', [status, id, shopId]);
    await client.query('COMMIT');
    return res.json({ message: 'Delivery status updated successfully.' });
  } catch (error: any) {
    await client.query('ROLLBACK');
    console.error('UpdateDeliveryStatus error:', error);
    return res.status(500).json({ error: 'Failed to update delivery status.' });
  } finally {
    client.release();
  }
}

export async function getDeliverySummary(shopId: string) {
  const deliveries = await getDeliveryRows(shopId);
  return {
    deliveries,
    today: deliveries.filter((delivery: any) => delivery.timingStatus === 'due_today').length,
    upcoming: deliveries.filter((delivery: any) => delivery.timingStatus === 'due_soon' || delivery.timingStatus === 'upcoming').length,
    overdue: deliveries.filter((delivery: any) => delivery.timingStatus === 'overdue').length,
    shortages: deliveries.filter((delivery: any) => ['unavailable', 'insufficient', 'future_shortage'].includes(delivery.stockStatus)).length,
  };
}
