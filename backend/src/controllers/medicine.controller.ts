import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

export async function getMedicines(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, shop_id, name, generic_name, category, quantity, 
              purchase_price, selling_price, expiry_date, supplier, barcode, created_at
       FROM medicines WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    const medicines = result.rows.map((row: any) => ({
      id: row.id,
      shopId: row.shop_id,
      name: row.name,
      genericName: row.generic_name,
      category: row.category,
      quantity: row.quantity,
      purchasePrice: Number(row.purchase_price),
      sellingPrice: Number(row.selling_price),
      expiryDate: row.expiry_date,
      supplier: row.supplier,
      barcode: row.barcode,
      createdAt: row.created_at,
    }));

    return res.json(medicines);
  } catch (error: any) {
    console.error('GetMedicines error:', error);
    return res.status(500).json({ error: 'Failed to fetch medicines.' });
  }
}

export async function addMedicine(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { name, genericName, category, quantity, purchasePrice, sellingPrice, expiryDate, supplier, barcode } = req.body;

    if (!name || quantity === undefined || !sellingPrice || !expiryDate) {
      return res.status(400).json({ error: 'Name, quantity, selling price, and expiry date are required.' });
    }

    // Insert medicine
    const result = await query(
      `INSERT INTO medicines (shop_id, name, generic_name, category, quantity, purchase_price, selling_price, expiry_date, supplier, barcode)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, created_at`,
      [shopId, name, genericName || null, category || null, quantity, purchasePrice || 0, sellingPrice, expiryDate, supplier || null, barcode || null]
    );

    const medicineId = result.rows[0].id;

    // Create purchase record
    await query(
      `INSERT INTO purchase_records (shop_id, medicine_id, medicine_name, quantity, purchase_price, total_cost)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [shopId, medicineId, name, quantity, purchasePrice || 0, quantity * (purchasePrice || 0)]
    );

    // Audit log
    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'ADD_MEDICINE', `Added new medicine: ${name}`]
    );

    return res.status(201).json({
      id: medicineId,
      shopId,
      name,
      genericName: genericName || null,
      category: category || null,
      quantity,
      purchasePrice: purchasePrice || 0,
      sellingPrice,
      expiryDate,
      supplier: supplier || null,
      barcode: barcode || null,
      createdAt: result.rows[0].created_at,
    });
  } catch (error: any) {
    console.error('AddMedicine error:', error);
    return res.status(500).json({ error: 'Failed to add medicine.' });
  }
}

export async function updateMedicine(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const { name, genericName, category, quantity, purchasePrice, sellingPrice, expiryDate, supplier, barcode } = req.body;

    // Verify ownership
    const existing = await query('SELECT id FROM medicines WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Medicine not found.' });
    }

    await query(
      `UPDATE medicines SET name = $1, generic_name = $2, category = $3, quantity = $4,
       purchase_price = $5, selling_price = $6, expiry_date = $7, supplier = $8, barcode = $9
       WHERE id = $10 AND shop_id = $11`,
      [name, genericName || null, category || null, quantity, purchasePrice || 0, sellingPrice, expiryDate, supplier || null, barcode || null, id, shopId]
    );

    // Audit log
    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'UPDATE_MEDICINE', `Updated medicine: ${name}`]
    );

    return res.json({ message: 'Medicine updated successfully.' });
  } catch (error: any) {
    console.error('UpdateMedicine error:', error);
    return res.status(500).json({ error: 'Failed to update medicine.' });
  }
}

export async function deleteMedicine(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;

    const existing = await query('SELECT name FROM medicines WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Medicine not found.' });
    }

    const medName = existing.rows[0].name;
    await query('DELETE FROM medicines WHERE id = $1 AND shop_id = $2', [id, shopId]);

    // Audit log
    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'DELETE_MEDICINE', `Deleted medicine: ${medName}`]
    );

    return res.json({ message: 'Medicine deleted successfully.' });
  } catch (error: any) {
    console.error('DeleteMedicine error:', error);
    return res.status(500).json({ error: 'Failed to delete medicine.' });
  }
}
