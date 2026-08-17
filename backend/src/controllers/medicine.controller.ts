import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

const expiryWarningDays = Number(process.env.EXPIRY_WARNING_DAYS || 30);

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function getMedicineStatus(row: any) {
  const quantity = Number(row.quantity || 0);
  const reorderLevel = Number(row.reorder_level || 0);
  const expiryDate = new Date(row.expiry_date);
  const today = new Date(new Date().toDateString());
  if (expiryDate < today) return 'expired';
  if (quantity === 0) return 'out_of_stock';
  if (expiryDate <= addDays(today, expiryWarningDays)) return 'expiring_soon';
  if (quantity <= reorderLevel) return 'low_stock';
  return 'in_stock';
}

export async function getMedicines(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, shop_id, name, generic_name, brand_manufacturer, category, strength, dosage_form,
              batch_lot_number, quantity, purchase_date, purchase_price, selling_price, expiry_date,
              supplier, barcode, unit_pack_size, reorder_level, storage_location, notes, created_at
       FROM medicines WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    const medicines = result.rows.map((row: any) => ({
      id: row.id,
      shopId: row.shop_id,
      name: row.name,
      genericName: row.generic_name,
      brandManufacturer: row.brand_manufacturer,
      category: row.category,
      strength: row.strength,
      dosageForm: row.dosage_form,
      batchLotNumber: row.batch_lot_number,
      quantity: row.quantity,
      purchaseDate: row.purchase_date,
      purchasePrice: Number(row.purchase_price),
      sellingPrice: Number(row.selling_price),
      expiryDate: row.expiry_date,
      supplier: row.supplier,
      barcode: row.barcode,
      unitPackSize: row.unit_pack_size,
      reorderLevel: Number(row.reorder_level || 0),
      status: getMedicineStatus(row),
      storageLocation: row.storage_location,
      notes: row.notes,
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
    const {
      name,
      genericName,
      brandManufacturer,
      category,
      strength,
      dosageForm,
      batchLotNumber,
      quantity,
      purchaseDate,
      purchasePrice,
      sellingPrice,
      expiryDate,
      supplier,
      barcode,
      unitPackSize,
      reorderLevel,
      storageLocation,
      notes,
    } = req.body;

    if (
      !name || !category || !strength || !dosageForm || !batchLotNumber || !supplier ||
      !purchaseDate || quantity === undefined || purchasePrice === undefined ||
      sellingPrice === undefined || !unitPackSize || !expiryDate || reorderLevel === undefined
    ) {
      return res.status(400).json({ error: 'Please complete all required medicine fields.' });
    }

    if (Number(quantity) < 0 || Number(purchasePrice) < 0 || Number(sellingPrice) < 0 || Number(reorderLevel) < 0) {
      return res.status(400).json({ error: 'Quantity, prices, and reorder level cannot be negative.' });
    }

    if (new Date(expiryDate) < new Date(new Date().toDateString())) {
      return res.status(400).json({ error: 'Expiry date cannot be in the past.' });
    }

    if (new Date(expiryDate) < new Date(purchaseDate)) {
      return res.status(400).json({ error: 'Expiry date cannot be earlier than purchase date.' });
    }

    // Insert medicine
    const result = await query(
      `INSERT INTO medicines (
         shop_id, name, generic_name, brand_manufacturer, category, strength, dosage_form,
         batch_lot_number, quantity, purchase_date, purchase_price, selling_price, expiry_date,
         supplier, barcode, unit_pack_size, reorder_level, storage_location, notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
       RETURNING id, created_at`,
      [
        shopId, name, genericName || null, brandManufacturer || null, category, strength, dosageForm,
        batchLotNumber, Number(quantity), purchaseDate, Number(purchasePrice), Number(sellingPrice), expiryDate,
        supplier, barcode || null, unitPackSize, Number(reorderLevel), storageLocation || null, notes || null,
      ]
    );

    const medicineId = result.rows[0].id;

    // Create purchase record
    await query(
      `INSERT INTO purchase_records (shop_id, medicine_id, medicine_name, quantity, purchase_price, total_cost)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [shopId, medicineId, name, Number(quantity), Number(purchasePrice), Number(quantity) * Number(purchasePrice)]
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
      brandManufacturer: brandManufacturer || null,
      category,
      strength,
      dosageForm,
      batchLotNumber,
      quantity: Number(quantity),
      purchaseDate,
      purchasePrice: Number(purchasePrice),
      sellingPrice: Number(sellingPrice),
      expiryDate,
      supplier,
      barcode: barcode || null,
      unitPackSize,
      reorderLevel: Number(reorderLevel),
      storageLocation: storageLocation || null,
      notes: notes || null,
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
    const {
      name,
      genericName,
      brandManufacturer,
      category,
      strength,
      dosageForm,
      batchLotNumber,
      quantity,
      purchaseDate,
      purchasePrice,
      sellingPrice,
      expiryDate,
      supplier,
      barcode,
      unitPackSize,
      reorderLevel,
      storageLocation,
      notes,
    } = req.body;

    // Verify ownership
    const existing = await query('SELECT id FROM medicines WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Medicine not found.' });
    }

    if (
      !name || !category || !strength || !dosageForm || !batchLotNumber || !supplier ||
      !purchaseDate || quantity === undefined || purchasePrice === undefined ||
      sellingPrice === undefined || !unitPackSize || !expiryDate || reorderLevel === undefined
    ) {
      return res.status(400).json({ error: 'Please complete all required medicine fields.' });
    }

    if (Number(quantity) < 0 || Number(purchasePrice) < 0 || Number(sellingPrice) < 0 || Number(reorderLevel) < 0) {
      return res.status(400).json({ error: 'Quantity, prices, and reorder level cannot be negative.' });
    }

    if (new Date(expiryDate) < new Date(new Date().toDateString())) {
      return res.status(400).json({ error: 'Expiry date cannot be in the past.' });
    }

    if (new Date(expiryDate) < new Date(purchaseDate)) {
      return res.status(400).json({ error: 'Expiry date cannot be earlier than purchase date.' });
    }

    await query(
      `UPDATE medicines SET name = $1, generic_name = $2, brand_manufacturer = $3, category = $4,
       strength = $5, dosage_form = $6, batch_lot_number = $7, quantity = $8, purchase_date = $9,
       purchase_price = $10, selling_price = $11, expiry_date = $12, supplier = $13, barcode = $14,
       unit_pack_size = $15, reorder_level = $16, storage_location = $17, notes = $18
       WHERE id = $19 AND shop_id = $20`,
      [
        name, genericName || null, brandManufacturer || null, category, strength, dosageForm,
        batchLotNumber, Number(quantity), purchaseDate, Number(purchasePrice), Number(sellingPrice),
        expiryDate, supplier, barcode || null, unitPackSize, Number(reorderLevel), storageLocation || null,
        notes || null, id, shopId,
      ]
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
