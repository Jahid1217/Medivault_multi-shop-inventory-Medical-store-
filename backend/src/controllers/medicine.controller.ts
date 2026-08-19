// ============================================================
// Medicine Controller — Inventory CRUD & Master Catalog
// ============================================================
// Handles:
//   - Listing medicines with computed status (in_stock, low_stock, etc.)
//   - Adding/updating/deleting medicine batches
//   - CSV import of master medicine catalog
//   - Fuzzy search of master catalog (Elasticsearch or SQL fallback)
//   - Auto-generated barcodes when not provided
//   - Audit logging for all mutations
// ============================================================

import { Response } from 'express';
import { isUsingSqlite, query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';
import { indexMedicines, isElasticsearchEnabled, searchMedicines } from '../lib/elasticsearch.js';

// Number of days before expiry to trigger "expiring_soon" status
const expiryWarningDays = Number(process.env.EXPIRY_WARNING_DAYS || 30);

/** Adds N days to a date (returns a new Date, does not mutate) */
function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Computes the runtime status of a medicine based on stock and expiry.
 * Priority: expired > out_of_stock > expiring_soon > low_stock > in_stock
 *
 * @returns One of: 'expired', 'out_of_stock', 'expiring_soon', 'low_stock', 'in_stock'
 */
function getMedicineStatus(row: any) {
  const quantity = Number(row.quantity || 0);
  const reorderLevel = Number(row.reorder_level || 0);
  const expiryDate = new Date(row.expiry_date);
  const today = new Date(new Date().toDateString()); // Strip time for date-only comparison
  if (expiryDate < today) return 'expired';
  if (quantity === 0) return 'out_of_stock';
  if (expiryDate <= addDays(today, expiryWarningDays)) return 'expiring_soon';
  if (quantity <= reorderLevel) return 'low_stock';
  return 'in_stock';
}

/** Trims and stringifies a value, returning empty string for null/undefined */
function normalizeText(value: unknown) {
  return String(value ?? '').trim();
}

/** Generates a unique barcode in format MV + timestamp + random digits */
function generateBarcode() {
  const timestamp = Date.now().toString().slice(-9);
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `MV${timestamp}${random}`;
}

/**
 * Parses a single CSV line, respecting quoted fields (RFC 4180 compliant).
 * Handles: escaped quotes (""→"), comma inside quotes, trimmed values.
 */
function parseCsvLine(line: string) {
  const values: string[] = [];
  let current = '';
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"' && quoted && next === '"') {
      current += '"'; // Escaped quote inside quoted field
      i += 1;
    } else if (char === '"') {
      quoted = !quoted; // Toggle quoted mode
    } else if (char === ',' && !quoted) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

/**
 * Parses a full CSV string into an array of medicine rows.
 * Expected columns: Brand Name, Type, Dosage Form, Generic Name, Strength, Manufacturer
 * Auto-detects header row by checking for "Brand Name" in column 0 and "Generic" in column 3.
 * Strips BOM character if present (common in Excel-exported CSVs).
 */
function parseMedicineCsv(csv: string) {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const rows = lines.map(parseCsvLine);
  const firstRow = rows[0]?.map((value) => value.toLowerCase());
  const hasHeader = Boolean(firstRow && firstRow[0] === 'brand name' && firstRow[3] === 'generic');
  return (hasHeader ? rows.slice(1) : rows).map((row, index) => ({
    rowNumber: (hasHeader ? index + 2 : index + 1),
    brandName: normalizeText(row[0]),
    type: normalizeText(row[1]),
    dosageForm: normalizeText(row[2]),
    genericName: normalizeText(row[3]),
    strength: normalizeText(row[4]),
    manufacturer: normalizeText(row[5]),
    rawColumnCount: row.length,
  }));
}

/** Maps a DB row to the MasterMedicineDocument shape for Elasticsearch indexing */
function mapMasterMedicine(row: any) {
  return {
    id: row.id,
    brand_name: row.brand_name,
    generic_name: row.generic_name,
    type: row.type,
    dosage_form: row.dosage_form,
    strength: row.strength,
    manufacturer: row.manufacturer,
    created_at: row.created_at,
  };
}

/**
 * Generates a unique deduplication key for a master medicine row.
 * Used to detect duplicates within a CSV import (case-insensitive).
 * Uses unit separator (\x1F) as delimiter to avoid conflicts with medicine names.
 */
function masterMedicineKey(row: {
  brandName: string;
  genericName: string;
  strength: string;
  manufacturer: string;
}) {
  return [
    row.brandName.toLowerCase(),
    row.genericName.toLowerCase(),
    row.strength.toLowerCase(),
    row.manufacturer.toLowerCase(),
  ].join('\u001f');
}

/**
 * Bulk upserts master medicine rows into PostgreSQL.
 * Uses ON CONFLICT for atomic insert-or-update based on the unique constraint.
 * Processes in chunks of 500 to avoid parameter limit issues.
 * Returns counts and rows for Elasticsearch indexing.
 */
async function upsertMasterMedicinesPostgres(rows: ReturnType<typeof parseMedicineCsv>) {
  const chunkSize = 500;
  const indexedRows: any[] = [];
  let inserted = 0;
  let updated = 0;

  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize);
    const values: any[] = [];
    const placeholders = chunk.map((row, rowIndex) => {
      const offset = rowIndex * 6;
      values.push(
        row.brandName,
        row.type || null,
        row.dosageForm || null,
        row.genericName,
        row.strength || null,
        row.manufacturer || null
      );
      return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6})`;
    });

    const result = await query(
      `INSERT INTO medicines_master_data (brand_name, type, dosage_form, generic_name, strength, manufacturer)
       VALUES ${placeholders.join(', ')}
       ON CONFLICT (
         LOWER(brand_name),
         LOWER(generic_name),
         COALESCE(LOWER(strength), ''),
         COALESCE(LOWER(manufacturer), '')
       )
       DO UPDATE SET
         type = EXCLUDED.type,
         dosage_form = EXCLUDED.dosage_form,
         updated_at = NOW()
       RETURNING id, brand_name, type, dosage_form, generic_name, strength, manufacturer, created_at, (xmax = 0) AS inserted`,
      values
    );

    for (const row of result.rows) {
      indexedRows.push(mapMasterMedicine(row));
      if (row.inserted) inserted += 1;
      else updated += 1;
    }
  }

  return { indexedRows, inserted, updated };
}

/**
 * Upserts master medicine rows into SQLite.
 * SQLite doesn't support multi-row ON CONFLICT, so we do individual SELECT + INSERT/UPDATE.
 * Slower than PostgreSQL but works for local development.
 */
async function upsertMasterMedicinesSqlite(rows: ReturnType<typeof parseMedicineCsv>) {
  const indexedRows: any[] = [];
  let inserted = 0;
  let updated = 0;

  for (const row of rows) {
    const existing = await query(
      `SELECT id FROM medicines_master_data
       WHERE LOWER(brand_name) = LOWER($1)
         AND LOWER(generic_name) = LOWER($2)
         AND COALESCE(LOWER(strength), '') = COALESCE(LOWER($3), '')
         AND COALESCE(LOWER(manufacturer), '') = COALESCE(LOWER($4), '')
       LIMIT 1`,
      [row.brandName, row.genericName, row.strength || null, row.manufacturer || null]
    );

    if (existing.rows.length > 0) {
      const result = await query(
        `UPDATE medicines_master_data
         SET type = $1, dosage_form = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING id, brand_name, type, dosage_form, generic_name, strength, manufacturer, created_at`,
        [row.type || null, row.dosageForm || null, existing.rows[0].id]
      );
      indexedRows.push(mapMasterMedicine(result.rows[0]));
      updated += 1;
      continue;
    }

    const result = await query(
      `INSERT INTO medicines_master_data (brand_name, type, dosage_form, generic_name, strength, manufacturer)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, brand_name, type, dosage_form, generic_name, strength, manufacturer, created_at`,
      [row.brandName, row.type || null, row.dosageForm || null, row.genericName, row.strength || null, row.manufacturer || null]
    );
    indexedRows.push(mapMasterMedicine(result.rows[0]));
    inserted += 1;
  }

  return { indexedRows, inserted, updated };
}

/** GET /medicines — Lists all medicines for the authenticated user's shop with computed status */
export async function getMedicines(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, shop_id, master_medicine_id, name, generic_name, brand_manufacturer, category, strength, dosage_form,
              batch_lot_number, quantity, purchase_date, purchase_price, selling_price, expiry_date,
              supplier, barcode, unit_pack_size, reorder_level, storage_location, notes, created_at
       FROM medicines WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    const medicines = result.rows.map((row: any) => ({
      id: row.id,
      shopId: row.shop_id,
      masterMedicineId: row.master_medicine_id,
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

/**
 * POST /medicines — Adds a new medicine batch to inventory.
 * Validates all required fields, checks for duplicate barcodes,
 * auto-generates barcode if not provided, creates purchase record,
 * and writes audit log.
 */
export async function addMedicine(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const {
      name,
      masterMedicineId,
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

    const barcodeValue = normalizeText(barcode) || generateBarcode();
    const duplicateBarcode = await query('SELECT id FROM medicines WHERE barcode = $1 LIMIT 1', [barcodeValue]);
    if (duplicateBarcode.rows.length > 0) {
      return res.status(400).json({ error: 'Barcode already exists for another medicine.' });
    }

    const result = await query(
      `INSERT INTO medicines (
         shop_id, master_medicine_id, name, generic_name, brand_manufacturer, category, strength, dosage_form,
         batch_lot_number, quantity, purchase_date, purchase_price, selling_price, expiry_date,
         supplier, barcode, unit_pack_size, reorder_level, storage_location, notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
       RETURNING id, created_at`,
      [
        shopId, masterMedicineId || null, name, genericName || null, brandManufacturer || null, category, strength, dosageForm,
        batchLotNumber, Number(quantity), purchaseDate, Number(purchasePrice), Number(sellingPrice), expiryDate,
        supplier, barcodeValue, unitPackSize, Number(reorderLevel), storageLocation || null, notes || null,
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
      masterMedicineId: masterMedicineId || null,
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
      barcode: barcodeValue,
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
      masterMedicineId,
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

    const barcodeValue = normalizeText(barcode) || generateBarcode();
    const duplicateBarcode = await query('SELECT id FROM medicines WHERE barcode = $1 AND id <> $2 LIMIT 1', [barcodeValue, id]);
    if (duplicateBarcode.rows.length > 0) {
      return res.status(400).json({ error: 'Barcode already exists for another medicine.' });
    }

    await query(
      `UPDATE medicines SET master_medicine_id = $1, name = $2, generic_name = $3, brand_manufacturer = $4, category = $5,
       strength = $6, dosage_form = $7, batch_lot_number = $8, quantity = $9, purchase_date = $10,
       purchase_price = $11, selling_price = $12, expiry_date = $13, supplier = $14, barcode = $15,
       unit_pack_size = $16, reorder_level = $17, storage_location = $18, notes = $19
       WHERE id = $20 AND shop_id = $21`,
      [
        masterMedicineId || null, name, genericName || null, brandManufacturer || null, category, strength, dosageForm,
        batchLotNumber, Number(quantity), purchaseDate, Number(purchasePrice), Number(sellingPrice),
        expiryDate, supplier, barcodeValue, unitPackSize, Number(reorderLevel), storageLocation || null,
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

export async function importMasterMedicines(req: AuthRequest, res: Response) {
  try {
    const csv = typeof req.body === 'string' ? req.body : req.body?.csv;
    if (!csv || typeof csv !== 'string') {
      return res.status(400).json({ error: 'Upload CSV content as text/csv or provide a csv field.' });
    }

    const rows = parseMedicineCsv(csv);
    if (rows.length === 0) {
      return res.status(400).json({ error: 'CSV file is empty.' });
    }

    const errors: Array<{ row: number; error: string }> = [];
    const validRows = [];
    const seen = new Set<string>();
    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const row of rows) {
      if (row.rawColumnCount < 6) {
        errors.push({ row: row.rowNumber, error: 'Expected 6 columns.' });
        skipped += 1;
        continue;
      }

      if (!row.brandName || !row.genericName) {
        errors.push({ row: row.rowNumber, error: 'Brand name and generic name are required.' });
        skipped += 1;
        continue;
      }

      const key = masterMedicineKey(row);
      if (seen.has(key)) {
        errors.push({ row: row.rowNumber, error: 'Duplicate row in uploaded CSV.' });
        skipped += 1;
        continue;
      }

      seen.add(key);
      validRows.push(row);
    }

    const importResult = isUsingSqlite()
      ? await upsertMasterMedicinesSqlite(validRows)
      : await upsertMasterMedicinesPostgres(validRows);
    const indexedRows = importResult.indexedRows;
    inserted = importResult.inserted;
    updated = importResult.updated;

    let elasticsearchIndexed = false;
    if (indexedRows.length > 0 && isElasticsearchEnabled()) {
      elasticsearchIndexed = await indexMedicines(indexedRows);
    }

    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        req.user!.shop_id,
        req.user!.id,
        req.user!.name,
        'IMPORT_MEDICINE_MASTER_DATA',
        `Imported master medicine CSV: ${inserted} inserted, ${updated} updated, ${skipped} skipped`,
      ]
    );

    return res.json({
      imported: inserted,
      updated,
      skipped,
      errors,
      elasticsearchIndexed,
      searchBackend: elasticsearchIndexed ? 'elasticsearch' : 'database',
    });
  } catch (error: any) {
    console.error('ImportMasterMedicines error:', error);
    return res.status(500).json({ error: 'Failed to import medicine CSV.' });
  }
}

export async function searchMasterMedicines(req: AuthRequest, res: Response) {
  try {
    const searchTerm = normalizeText(req.body?.query ?? req.query?.query);
    const limit = Math.min(Math.max(Number(req.body?.limit ?? req.query?.limit ?? 10), 1), 50);

    if (searchTerm.length < 2) {
      return res.json({ results: [], backend: 'none' });
    }

    if (isElasticsearchEnabled()) {
      try {
        const results = await searchMedicines(searchTerm, limit);
        if (results) {
          return res.json({ results, backend: 'elasticsearch' });
        }
      } catch (error) {
        console.error('Elasticsearch search failed, using database fallback:', error);
      }
    }

    const result = await query(
      `SELECT id, brand_name, type, dosage_form, generic_name, strength, manufacturer, created_at
       FROM medicines_master_data
       WHERE LOWER(brand_name) LIKE LOWER($1) OR LOWER(generic_name) LIKE LOWER($1)
       ORDER BY
         CASE WHEN LOWER(brand_name) LIKE LOWER($2) THEN 0 ELSE 1 END,
         brand_name ASC
       LIMIT $3`,
      [`%${searchTerm}%`, `${searchTerm}%`, limit]
    );

    return res.json({ results: result.rows.map(mapMasterMedicine), backend: 'database' });
  } catch (error: any) {
    console.error('SearchMasterMedicines error:', error);
    return res.status(500).json({ error: 'Failed to search medicines.' });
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
