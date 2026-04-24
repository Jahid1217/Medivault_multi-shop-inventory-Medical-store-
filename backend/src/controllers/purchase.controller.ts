import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

export async function getPurchaseRecords(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, shop_id, medicine_id, medicine_name, quantity, purchase_price, total_cost, created_at
       FROM purchase_records WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    const records = result.rows.map((row: any) => ({
      id: row.id,
      shopId: row.shop_id,
      medicineId: row.medicine_id,
      medicineName: row.medicine_name,
      quantity: row.quantity,
      purchasePrice: Number(row.purchase_price),
      totalCost: Number(row.total_cost),
      createdAt: row.created_at,
    }));

    return res.json(records);
  } catch (error: any) {
    console.error('GetPurchaseRecords error:', error);
    return res.status(500).json({ error: 'Failed to fetch purchase records.' });
  }
}
