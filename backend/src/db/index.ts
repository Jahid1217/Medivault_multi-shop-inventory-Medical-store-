import dotenv from 'dotenv';
import pg from 'pg';
import * as sqlite from './sqlite.js';

dotenv.config();

// Determine which database to use
const USE_SQLITE = process.env.USE_SQLITE === 'true' || !process.env.DATABASE_URL;
let pool: any = null;

// Initialize PostgreSQL if DATABASE_URL is provided
if (!USE_SQLITE) {
  const { Pool } = pg;
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  pool.on('error', (err: any) => {
    console.error('Unexpected error on idle PostgreSQL client', err);
    // Don't exit, allow fallback to SQLite
  });
}

export default pool;

// Query function that works with both PostgreSQL and SQLite
export async function query(text: string, params?: any[]) {
  if (USE_SQLITE) {
    return await sqlite.query(text, params);
  }

  // PostgreSQL
  if (!pool) {
    throw new Error('PostgreSQL pool not initialized');
  }

  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > 100) {
    console.log('Slow query:', { text: text.substring(0, 80), duration, rows: res.rowCount });
  }
  return res;
}

// Get client for transactions
export async function getClient() {
  if (USE_SQLITE) {
    return await sqlite.getClient();
  }

  if (!pool) {
    throw new Error('PostgreSQL pool not initialized');
  }
  
  const client = await pool.connect();
  return client;
}

const medicineColumnMigrations = [
  { name: 'brand_manufacturer', pgType: 'VARCHAR(255)', sqliteType: 'VARCHAR(255)' },
  { name: 'strength', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'dosage_form', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'batch_lot_number', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'purchase_date', pgType: 'DATE', sqliteType: 'DATE' },
  { name: 'unit_pack_size', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'reorder_level', pgType: 'INTEGER NOT NULL DEFAULT 0', sqliteType: 'INTEGER NOT NULL DEFAULT 0' },
  { name: 'storage_location', pgType: 'VARCHAR(255)', sqliteType: 'VARCHAR(255)' },
  { name: 'notes', pgType: 'TEXT', sqliteType: 'TEXT' },
];

export async function ensureDatabaseSchema() {
  if (USE_SQLITE) {
    const existing = await sqlite.query('PRAGMA table_info(medicines)');
    const existingColumns = new Set(existing.rows.map((row: any) => row.name));

    for (const column of medicineColumnMigrations) {
      if (!existingColumns.has(column.name)) {
        await sqlite.query(`ALTER TABLE medicines ADD COLUMN ${column.name} ${column.sqliteType}`);
      }
    }
    return;
  }

  for (const column of medicineColumnMigrations) {
    await query(`ALTER TABLE medicines ADD COLUMN IF NOT EXISTS ${column.name} ${column.pgType}`);
  }
}
