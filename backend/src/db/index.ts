// ============================================================
// Database Connection Layer
// ============================================================
// This module provides a unified query interface that works with
// both PostgreSQL (production) and SQLite (local development).
//
// Database selection logic:
//   - If DATABASE_URL is set → uses PostgreSQL via connection pool
//   - If DATABASE_URL is not set or USE_SQLITE=true → uses SQLite
//
// The query() and getClient() functions abstract away the
// differences, so controllers don't need to know which DB is
// in use.
// ============================================================

import dotenv from 'dotenv';
import pg from 'pg';
import * as sqlite from './sqlite.js';

dotenv.config();

// Auto-select SQLite when no DATABASE_URL is provided (zero-config local dev)
const USE_SQLITE = process.env.USE_SQLITE === 'true' || !process.env.DATABASE_URL;
let pool: any = null;

/** Returns whether the app is using SQLite instead of PostgreSQL */
export function isUsingSqlite() {
  return USE_SQLITE;
}

// Initialize PostgreSQL connection pool if DATABASE_URL is set
if (!USE_SQLITE) {
  const { Pool } = pg;
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  // Handle idle connection errors (e.g., DB restart) without crashing the server
  pool.on('error', (err: any) => {
    console.error('Unexpected error on idle PostgreSQL client', err);
  });
}

export default pool;

/**
 * Unified query function — works with both PostgreSQL and SQLite.
 * Logs slow queries (>100ms) for performance monitoring.
 *
 * @param text   - SQL query string with $1, $2... placeholders (PostgreSQL style)
 * @param params - Optional array of parameter values
 * @returns Query result with .rows property
 */
export async function query(text: string, params?: any[]) {
  if (USE_SQLITE) {
    return await sqlite.query(text, params);
  }

  if (!pool) {
    throw new Error('PostgreSQL pool not initialized');
  }

  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  // Flag slow queries for investigation
  if (duration > 100) {
    console.log('Slow query:', { text: text.substring(0, 80), duration, rows: res.rowCount });
  }
  return res;
}

/**
 * Gets a dedicated database client for transactional operations.
 * Caller must release the client when done (client.release() for PG).
 * For SQLite, returns a wrapped client that mimics the PG client API.
 */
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

// --------------------------------------------------------------
// Schema Migration Definitions
// --------------------------------------------------------------
// These define columns that may not exist in older database
// instances. ensureDatabaseSchema() adds any missing columns
// at startup (safe to run repeatedly — uses ADD COLUMN IF NOT EXISTS).

/** Columns to add to the medicines table if missing */
const medicineColumnMigrations = [
  { name: 'master_medicine_id', pgType: 'UUID REFERENCES medicines_master_data(id) ON DELETE SET NULL', sqliteType: 'TEXT' },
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

/** Columns to add to the users table if missing (profile pictures, NID docs, etc.) */
const userColumnMigrations = [
  { name: 'phone', pgType: 'VARCHAR(50)', sqliteType: 'VARCHAR(50)' },
  { name: 'address', pgType: 'TEXT', sqliteType: 'TEXT' },
  { name: 'status', pgType: "VARCHAR(20) NOT NULL DEFAULT 'active'", sqliteType: "VARCHAR(20) NOT NULL DEFAULT 'active'" },
  { name: 'nid_number', pgType: 'VARCHAR(50)', sqliteType: 'VARCHAR(50)' },
  { name: 'profile_picture_key', pgType: 'TEXT', sqliteType: 'TEXT' },
  { name: 'profile_picture_name', pgType: 'VARCHAR(255)', sqliteType: 'VARCHAR(255)' },
  { name: 'profile_picture_type', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'profile_picture_size', pgType: 'INTEGER', sqliteType: 'INTEGER' },
  { name: 'nid_document_key', pgType: 'TEXT', sqliteType: 'TEXT' },
  { name: 'nid_document_name', pgType: 'VARCHAR(255)', sqliteType: 'VARCHAR(255)' },
  { name: 'nid_document_type', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'nid_document_size', pgType: 'INTEGER', sqliteType: 'INTEGER' },
  { name: 'updated_at', pgType: 'TIMESTAMPTZ DEFAULT NOW()', sqliteType: 'DATETIME DEFAULT CURRENT_TIMESTAMP' },
  { name: 'force_password_change', pgType: 'BOOLEAN NOT NULL DEFAULT FALSE', sqliteType: 'BOOLEAN NOT NULL DEFAULT 0' },
];

/** Columns to add to the shops table if missing (shop-wide settings) */
const shopColumnMigrations = [
  { name: 'tax_percentage', pgType: 'DECIMAL(5, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(5, 2) NOT NULL DEFAULT 0' },
];

/** Columns to add to the sales table if missing (tax breakdown for totals) */
const saleColumnMigrations = [
  { name: 'subtotal', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'tax_percentage', pgType: 'DECIMAL(5, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(5, 2) NOT NULL DEFAULT 0' },
  { name: 'tax_amount', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'product_discount_amount', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'order_discount_type', pgType: "VARCHAR(20) NOT NULL DEFAULT 'fixed'", sqliteType: "VARCHAR(20) NOT NULL DEFAULT 'fixed'" },
  { name: 'order_discount_value', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'order_discount_amount', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'total_discount_amount', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'payment_status', pgType: "VARCHAR(20) NOT NULL DEFAULT 'paid'", sqliteType: "VARCHAR(20) NOT NULL DEFAULT 'paid'" },
  { name: 'paid_amount', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'change_amount', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'payment_mobile_number', pgType: 'VARCHAR(50)', sqliteType: 'VARCHAR(50)' },
  { name: 'payment_transaction_id', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'card_tid', pgType: 'VARCHAR(100)', sqliteType: 'VARCHAR(100)' },
  { name: 'card_last4', pgType: 'VARCHAR(4)', sqliteType: 'VARCHAR(4)' },
];

/** Columns to add to sale line items if missing (product-level discount snapshots) */
const saleItemColumnMigrations = [
  { name: 'discount_type', pgType: "VARCHAR(20) NOT NULL DEFAULT 'fixed'", sqliteType: "VARCHAR(20) NOT NULL DEFAULT 'fixed'" },
  { name: 'discount_value', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'discount_amount', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
  { name: 'line_total', pgType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0', sqliteType: 'DECIMAL(12, 2) NOT NULL DEFAULT 0' },
];

// CREATE TABLE statements for tables that may not exist yet
// (used by ensureDatabaseSchema to create missing tables)

const customerDeliveriesSql = {
  pg: `CREATE TABLE IF NOT EXISTS customer_deliveries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    medicine_id UUID NOT NULL REFERENCES medicines(id) ON DELETE RESTRICT,
    required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
    delivery_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'prepared', 'completed', 'cancelled')),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  sqlite: `CREATE TABLE IF NOT EXISTS customer_deliveries (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    medicine_id TEXT NOT NULL,
    required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
    delivery_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'prepared', 'completed', 'cancelled')),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
};

const notificationsSql = {
  pg: `CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    category VARCHAR(50),
    related_entity_type VARCHAR(50),
    related_entity_id TEXT,
    link_path VARCHAR(255),
    dedup_key VARCHAR(255) NOT NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  sqlite: `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    category VARCHAR(50),
    related_entity_type VARCHAR(50),
    related_entity_id TEXT,
    link_path VARCHAR(255),
    dedup_key VARCHAR(255) NOT NULL,
    read_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
};

const medicinesMasterDataSql = {
  pg: `CREATE TABLE IF NOT EXISTS medicines_master_data (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    brand_name VARCHAR(255) NOT NULL,
    type VARCHAR(100),
    dosage_form VARCHAR(100),
    generic_name VARCHAR(255) NOT NULL,
    strength VARCHAR(100),
    manufacturer VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  sqlite: `CREATE TABLE IF NOT EXISTS medicines_master_data (
    id TEXT PRIMARY KEY,
    brand_name VARCHAR(255) NOT NULL,
    type VARCHAR(100),
    dosage_form VARCHAR(100),
    generic_name VARCHAR(255) NOT NULL,
    strength VARCHAR(100),
    manufacturer VARCHAR(255),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
};

const passwordRecoveryTokensSql = {
  pg: `CREATE TABLE IF NOT EXISTS password_recovery_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  sqlite: `CREATE TABLE IF NOT EXISTS password_recovery_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
};

/**
 * Ensures the database schema is up-to-date at server startup.
 * Safe to run multiple times (idempotent).
 *
 * Actions:
 *   1. Creates tables that may not exist yet (master data, deliveries, notifications)
 *   2. Adds missing columns to existing tables (for schema migrations)
 *   3. Creates indexes for query performance
 *   4. Normalizes email casing for consistent lookups
 *
 * Handles both PostgreSQL and SQLite with separate migration paths.
 */
export async function ensureDatabaseSchema() {
  if (USE_SQLITE) {
    // SQLite: must check existing columns before ALTER TABLE (no IF NOT EXISTS for columns)
    await sqlite.query(medicinesMasterDataSql.sqlite);

    // Check which columns already exist on the medicines table
    const medicineInfo = await sqlite.query('PRAGMA table_info(medicines)');
    const existingMedicineColumns = new Set(medicineInfo.rows.map((row: any) => row.name));

    // Add any missing columns (safe to run repeatedly)
    for (const column of medicineColumnMigrations) {
      if (!existingMedicineColumns.has(column.name)) {
        await sqlite.query(`ALTER TABLE medicines ADD COLUMN ${column.name} ${column.sqliteType}`);
      }
    }

    // Same migration pattern for users table
    const userInfo = await sqlite.query('PRAGMA table_info(users)');
    const existingUserColumns = new Set(userInfo.rows.map((row: any) => row.name));
    for (const column of userColumnMigrations) {
      if (!existingUserColumns.has(column.name)) {
        await sqlite.query(`ALTER TABLE users ADD COLUMN ${column.name} ${column.sqliteType}`);
      }
    }

    // Same migration pattern for shops table
    const shopInfo = await sqlite.query('PRAGMA table_info(shops)');
    const existingShopColumns = new Set(shopInfo.rows.map((row: any) => row.name));
    for (const column of shopColumnMigrations) {
      if (!existingShopColumns.has(column.name)) {
        await sqlite.query(`ALTER TABLE shops ADD COLUMN ${column.name} ${column.sqliteType}`);
      }
    }

    // Same migration pattern for sales table
    const saleInfo = await sqlite.query('PRAGMA table_info(sales)');
    const existingSaleColumns = new Set(saleInfo.rows.map((row: any) => row.name));
    for (const column of saleColumnMigrations) {
      if (!existingSaleColumns.has(column.name)) {
        await sqlite.query(`ALTER TABLE sales ADD COLUMN ${column.name} ${column.sqliteType}`);
      }
    }
    await sqlite.query('UPDATE sales SET subtotal = total WHERE subtotal = 0 AND tax_amount = 0');

    const saleItemInfo = await sqlite.query('PRAGMA table_info(sale_items)');
    const existingSaleItemColumns = new Set(saleItemInfo.rows.map((row: any) => row.name));
    for (const column of saleItemColumnMigrations) {
      if (!existingSaleItemColumns.has(column.name)) {
        await sqlite.query(`ALTER TABLE sale_items ADD COLUMN ${column.name} ${column.sqliteType}`);
      }
    }
    await sqlite.query('UPDATE sale_items SET line_total = price * quantity WHERE line_total = 0');

    // Create tables and indexes (IF NOT EXISTS makes these safe)
    await sqlite.query(customerDeliveriesSql.sqlite);
    await sqlite.query(notificationsSql.sqlite);
    await sqlite.query(passwordRecoveryTokensSql.sqlite);
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_users_email_lower_unique ON users(LOWER(email))');
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_user ON password_recovery_tokens(user_id)');
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_hash ON password_recovery_tokens(token_hash)');
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_customer_deliveries_shop_date ON customer_deliveries(shop_id, delivery_date)');
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_customer_deliveries_medicine ON customer_deliveries(medicine_id)');
    await sqlite.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_dedup ON notifications(user_id, dedup_key)');
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at)');
    await sqlite.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_shop_phone_unique ON customers(shop_id, phone)');
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_medicines_master_brand_lower ON medicines_master_data(LOWER(brand_name))');
    await sqlite.query('CREATE INDEX IF NOT EXISTS idx_medicines_master_generic_lower ON medicines_master_data(LOWER(generic_name))');
    await sqlite.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_medicines_master_unique
      ON medicines_master_data(LOWER(brand_name), LOWER(generic_name), COALESCE(LOWER(strength), ''), COALESCE(LOWER(manufacturer), ''))`);
    return;
  }

  // PostgreSQL: uses native IF NOT EXISTS syntax
  await query(medicinesMasterDataSql.pg);

  // Normalize email casing to prevent duplicate accounts with different cases
  await query('UPDATE users SET email = LOWER(TRIM(email)) WHERE email <> LOWER(TRIM(email))');

  // Add any missing columns (PostgreSQL supports ADD COLUMN IF NOT EXISTS)
  for (const column of medicineColumnMigrations) {
    await query(`ALTER TABLE medicines ADD COLUMN IF NOT EXISTS ${column.name} ${column.pgType}`);
  }
  for (const column of userColumnMigrations) {
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS ${column.name} ${column.pgType}`);
  }
  for (const column of shopColumnMigrations) {
    await query(`ALTER TABLE shops ADD COLUMN IF NOT EXISTS ${column.name} ${column.pgType}`);
  }
  for (const column of saleColumnMigrations) {
    await query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS ${column.name} ${column.pgType}`);
  }
  await query('UPDATE sales SET subtotal = total WHERE subtotal = 0 AND tax_amount = 0');
  for (const column of saleItemColumnMigrations) {
    await query(`ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS ${column.name} ${column.pgType}`);
  }
  await query('UPDATE sale_items SET line_total = price * quantity WHERE line_total = 0');

  // Create tables and performance indexes
  await query(customerDeliveriesSql.pg);
  await query(notificationsSql.pg);
  await query(passwordRecoveryTokensSql.pg);
  await query('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower_unique ON users(LOWER(email))');
  await query('CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_user ON password_recovery_tokens(user_id)');
  await query('CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_hash ON password_recovery_tokens(token_hash)');
  await query('CREATE INDEX IF NOT EXISTS idx_customer_deliveries_shop_date ON customer_deliveries(shop_id, delivery_date)');
  await query('CREATE INDEX IF NOT EXISTS idx_customer_deliveries_medicine ON customer_deliveries(medicine_id)');
  await query('CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_dedup ON notifications(user_id, dedup_key)');
  await query('CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC)');
  await query('CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_shop_phone_unique ON customers(shop_id, phone)');
  await query('CREATE INDEX IF NOT EXISTS idx_medicines_master_brand_lower ON medicines_master_data(LOWER(brand_name))');
  await query('CREATE INDEX IF NOT EXISTS idx_medicines_master_generic_lower ON medicines_master_data(LOWER(generic_name))');
  await query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_medicines_master_unique
    ON medicines_master_data(LOWER(brand_name), LOWER(generic_name), COALESCE(LOWER(strength), ''), COALESCE(LOWER(manufacturer), ''))`);
}
