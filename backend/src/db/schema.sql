-- MediVault PostgreSQL Schema
-- Run this to initialize the database

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Shops table
CREATE TABLE IF NOT EXISTS shops (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  owner_id UUID,
  address TEXT,
  tax_percentage DECIMAL(5, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee')),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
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
  force_password_change BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Master medicine catalog imported from CSV
CREATE TABLE IF NOT EXISTS medicines_master_data (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  brand_name VARCHAR(255) NOT NULL,
  type VARCHAR(100),
  dosage_form VARCHAR(100),
  generic_name VARCHAR(255) NOT NULL,
  strength VARCHAR(100),
  manufacturer VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Medicines table
CREATE TABLE IF NOT EXISTS medicines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  master_medicine_id UUID REFERENCES medicines_master_data(id) ON DELETE SET NULL,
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
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  address TEXT,
  recurring_medicines TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sales table
CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  customer_name VARCHAR(255),
  customer_phone VARCHAR(50),
  employee_id UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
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
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sale items table
CREATE TABLE IF NOT EXISTS sale_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL,
  name VARCHAR(255) NOT NULL,
  quantity INTEGER NOT NULL,
  price DECIMAL(12, 2) NOT NULL,
  discount_type VARCHAR(20) NOT NULL DEFAULT 'fixed',
  discount_value DECIMAL(12, 2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  line_total DECIMAL(12, 2) NOT NULL DEFAULT 0
);

-- Purchase records table
CREATE TABLE IF NOT EXISTS purchase_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL,
  medicine_name VARCHAR(255) NOT NULL,
  quantity INTEGER NOT NULL,
  purchase_price DECIMAL(12, 2) NOT NULL,
  total_cost DECIMAL(12, 2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Customer delivery schedule table
CREATE TABLE IF NOT EXISTS customer_deliveries (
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
);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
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
);

-- Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_name VARCHAR(255) NOT NULL,
  action VARCHAR(100) NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Password recovery tokens are stored hashed and are single-use.
CREATE TABLE IF NOT EXISTS password_recovery_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower_unique ON users(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_shop_id ON users(shop_id);
CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_user ON password_recovery_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_recovery_tokens_hash ON password_recovery_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_medicines_shop_id ON medicines(shop_id);
CREATE INDEX IF NOT EXISTS idx_medicines_barcode ON medicines(barcode);
CREATE INDEX IF NOT EXISTS idx_medicines_master_brand_lower ON medicines_master_data(LOWER(brand_name));
CREATE INDEX IF NOT EXISTS idx_medicines_master_generic_lower ON medicines_master_data(LOWER(generic_name));
CREATE UNIQUE INDEX IF NOT EXISTS idx_medicines_master_unique
  ON medicines_master_data(LOWER(brand_name), LOWER(generic_name), COALESCE(LOWER(strength), ''), COALESCE(LOWER(manufacturer), ''));
CREATE INDEX IF NOT EXISTS idx_sales_shop_id ON sales(shop_id);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_employee_id ON sales(employee_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_customers_shop_id ON customers(shop_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_shop_phone_unique ON customers(shop_id, phone);
CREATE INDEX IF NOT EXISTS idx_purchase_records_shop_id ON purchase_records(shop_id);
CREATE INDEX IF NOT EXISTS idx_customer_deliveries_shop_date ON customer_deliveries(shop_id, delivery_date);
CREATE INDEX IF NOT EXISTS idx_customer_deliveries_medicine ON customer_deliveries(medicine_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_dedup ON notifications(user_id, dedup_key);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_shop_id ON audit_logs(shop_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- Update shops owner_id FK after users table exists
ALTER TABLE shops DROP CONSTRAINT IF EXISTS fk_shops_owner;
ALTER TABLE shops ADD CONSTRAINT fk_shops_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL;
