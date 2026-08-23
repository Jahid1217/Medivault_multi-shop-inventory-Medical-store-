import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, '../../medivault.db');

console.log('Initializing SQLite database...');

// Create or open database
const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

// Define schema SQL statements
const schemaStatements = [
  // Shops table
  `CREATE TABLE IF NOT EXISTS shops (
    id TEXT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    owner_id TEXT,
    address TEXT,
    tax_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  // Users table
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee')),
    shop_id TEXT NOT NULL,
    phone VARCHAR(50),
    address TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    nid_number VARCHAR(50),
    profile_picture_key TEXT,
    profile_picture_name VARCHAR(255),
    profile_picture_type VARCHAR(100),
    profile_picture_size INTEGER,
    nid_document_key TEXT,
    nid_document_name VARCHAR(255),
    nid_document_type VARCHAR(100),
    nid_document_size INTEGER,
    salary DECIMAL(12, 2) DEFAULT 0,
    force_password_change BOOLEAN NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  // Medicines table
  `CREATE TABLE IF NOT EXISTS medicines (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    name VARCHAR(255) NOT NULL,
    generic_name VARCHAR(255),
    brand_manufacturer VARCHAR(255),
    category VARCHAR(100),
    strength VARCHAR(100),
    dosage_form VARCHAR(100),
    batch_lot_number VARCHAR(100),
    quantity INTEGER NOT NULL DEFAULT 0,
    purchase_date DATE,
    purchase_price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    selling_price DECIMAL(12, 2) NOT NULL DEFAULT 0,
    expiry_date DATE NOT NULL,
    supplier VARCHAR(255),
    barcode VARCHAR(255),
    unit_pack_size VARCHAR(100),
    reorder_level INTEGER NOT NULL DEFAULT 0,
    storage_location VARCHAR(255),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  // Customers table
  `CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    address TEXT,
    recurring_medicines TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  // Sales table
  `CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    customer_id TEXT,
    customer_name VARCHAR(255),
    customer_phone VARCHAR(50),
    employee_id TEXT NOT NULL,
    employee_name VARCHAR(255),
    payment_method VARCHAR(20),
    subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0,
    product_discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    order_discount_type VARCHAR(20) NOT NULL DEFAULT 'fixed',
    order_discount_value DECIMAL(12, 2) NOT NULL DEFAULT 0,
    order_discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total_discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'paid',
    paid_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    change_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    payment_mobile_number VARCHAR(50),
    payment_transaction_id VARCHAR(100),
    card_tid VARCHAR(100),
    card_last4 VARCHAR(4),
    tax_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0,
    tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    total DECIMAL(12, 2) NOT NULL DEFAULT 0,
    profit DECIMAL(12, 2) NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  // Sale items table
  `CREATE TABLE IF NOT EXISTS sale_items (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL,
    medicine_id TEXT NOT NULL,
    name VARCHAR(255) NOT NULL,
    quantity INTEGER NOT NULL,
    price DECIMAL(12, 2) NOT NULL,
    discount_type VARCHAR(20) NOT NULL DEFAULT 'fixed',
    discount_value DECIMAL(12, 2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
    line_total DECIMAL(12, 2) NOT NULL DEFAULT 0
  )`,

  // Purchase records table
  `CREATE TABLE IF NOT EXISTS purchase_records (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    medicine_id TEXT NOT NULL,
    medicine_name VARCHAR(255) NOT NULL,
    quantity INTEGER NOT NULL,
    purchase_price DECIMAL(12, 2) NOT NULL,
    total_cost DECIMAL(12, 2) NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS customer_deliveries (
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

  `CREATE TABLE IF NOT EXISTS notifications (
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

  // Audit logs table
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    action VARCHAR(100) NOT NULL,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS password_recovery_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,

  // Create indexes
  'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)',
  'CREATE INDEX IF NOT EXISTS idx_users_shop_id ON users(shop_id)',
  'CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_user ON password_recovery_tokens(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_hash ON password_recovery_tokens(token_hash)',
  'CREATE INDEX IF NOT EXISTS idx_medicines_shop_id ON medicines(shop_id)',
  'CREATE INDEX IF NOT EXISTS idx_medicines_barcode ON medicines(barcode)',
  'CREATE INDEX IF NOT EXISTS idx_sales_shop_id ON sales(shop_id)',
  'CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at)',
  'CREATE INDEX IF NOT EXISTS idx_sales_employee_id ON sales(employee_id)',
  'CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id)',
  'CREATE INDEX IF NOT EXISTS idx_customers_shop_id ON customers(shop_id)',
  'CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone)',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_shop_phone_unique ON customers(shop_id, phone)',
  'CREATE INDEX IF NOT EXISTS idx_purchase_records_shop_id ON purchase_records(shop_id)',
  'CREATE INDEX IF NOT EXISTS idx_customer_deliveries_shop_date ON customer_deliveries(shop_id, delivery_date)',
  'CREATE INDEX IF NOT EXISTS idx_customer_deliveries_medicine ON customer_deliveries(medicine_id)',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_dedup ON notifications(user_id, dedup_key)',
  'CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_audit_logs_shop_id ON audit_logs(shop_id)',
  'CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at)',
];

try {
  // Execute each statement
  for (let i = 0; i < schemaStatements.length; i++) {
    const stmt = schemaStatements[i];
    try {
      db.exec(stmt);
    } catch (err: any) {
      if (!err.message.includes('already exists')) {
        console.error(`Error executing statement ${i + 1}:`, stmt.substring(0, 50) + '...', err.message);
        throw err;
      }
    }
  }

  // Verify tables were created
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  console.log('SQLite database initialized successfully!');
  console.log(`Database file: ${dbPath}`);
  console.log(`Tables created: ${tables.map((t: any) => t.name).join(', ')}`);
} catch (error) {
  console.error('Failed to initialize database:', error);
  process.exit(1);
} finally {
  db.close();
}
