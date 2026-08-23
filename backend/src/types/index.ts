// ============================================================
// Backend TypeScript Interfaces
// ============================================================
// These interfaces map directly to database table columns.
// Used in controllers for type-safe query results and request
// handling. Corresponds to the schema in db/schema.sql.
// ============================================================

import { Request } from 'express';

/** A pharmacy shop — each shop is an isolated tenant */
export interface Shop {
  id: string;
  name: string;
  owner_id: string | null;  // References users.id
  address: string | null;
  tax_percentage: number;
  created_at: string;
}

/** User account — can be admin (shop owner) or employee */
export interface UserProfile {
  id: string;
  email: string;             // Unique login credential
  password_hash?: string;    // Bcrypt hash (only returned internally, never sent to frontend)
  name: string;
  role: 'admin' | 'employee';
  shop_id: string;           // FK → shops.id
  phone: string | null;
  address: string | null;
  status: 'active' | 'inactive';
  nid_number: string | null; // National ID number
  profile_picture_key: string | null;  // MinIO object key
  nid_document_key: string | null;      // MinIO object key
  salary: number;
  created_at: string;
  updated_at: string;
}

/** Medicine inventory item — each row is a batch in a specific shop */
export interface Medicine {
  id: string;
  shop_id: string;            // FK → shops.id (multi-tenant isolation)
  master_medicine_id: string | null; // FK → medicines_master_data.id (for autocomplete)
  name: string;               // Commercial name
  generic_name: string | null;
  brand_manufacturer: string | null;
  category: string | null;    // e.g., "Antibiotic", "Analgesic"
  strength: string | null;    // e.g., "500mg"
  dosage_form: string | null; // e.g., "Tablet", "Syrup"
  batch_lot_number: string | null;
  quantity: number;           // Current stock count
  purchase_date: string | null;
  purchase_price: number;     // Cost per unit
  selling_price: number;      // Retail price per unit
  expiry_date: string;        // Expiration date (ISO string)
  supplier: string | null;
  barcode: string | null;     // Barcode/SKU for scanning
  unit_pack_size: string | null; // e.g., "strips", "bottles"
  reorder_level: number;      // Threshold for low-stock alerts
  storage_location: string | null; // e.g., "Shelf A-3"
  notes: string | null;
  // Computed at runtime by the controller (not in DB)
  status?: 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'expired';
  created_at: string;
}

/** Scheduled medicine delivery to a customer */
export interface CustomerDelivery {
  id: string;
  shop_id: string;           // FK → shops.id
  customer_id: string;       // FK → customers.id
  medicine_id: string;       // FK → medicines.id
  required_quantity: number;
  delivery_date: string;
  status: 'scheduled' | 'prepared' | 'completed' | 'cancelled';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** Individual item within a sale transaction */
export interface SaleItem {
  id?: string;
  sale_id?: string;          // FK → sales.id
  medicine_id: string;       // FK → medicines.id
  name: string;              // Snapshot of medicine name at time of sale
  quantity: number;
  price: number;             // Unit price at time of sale
  discount_type?: 'percent' | 'fixed';
  discount_value?: number;
  discount_amount?: number;
  line_total?: number;
}

/** A completed sale transaction */
export interface Sale {
  id: string;
  shop_id: string;           // FK → shops.id
  customer_id: string | null; // FK → customers.id (optional)
  customer_name: string | null;  // Snapshot (customer may be deleted later)
  customer_phone: string | null;
  employee_id: string;       // FK → users.id (cashier)
  employee_name: string | null;
  payment_method: string | null; // "cash", "bkash", "nogod", "card"
  subtotal: number;          // Sum of (quantity × price) for all items before tax
  product_discount_amount: number;
  order_discount_type: 'percent' | 'fixed';
  order_discount_value: number;
  order_discount_amount: number;
  total_discount_amount: number;
  payment_status: string;
  paid_amount: number;
  change_amount: number;
  payment_mobile_number: string | null;
  payment_transaction_id: string | null;
  card_tid: string | null;
  card_last4: string | null;
  tax_percentage: number;    // Shop tax percentage applied at checkout
  tax_amount: number;        // Calculated tax amount applied to this sale
  total: number;             // Final total including tax
  profit: number;            // Sum of ((selling_price - purchase_price) × quantity)
  items: SaleItem[];         // Populated by controller (not stored in sales table)
  created_at: string;
}

/** Customer in the pharmacy directory */
export interface Customer {
  id: string;
  shop_id: string;           // FK → shops.id
  name: string;
  phone: string;             // Used for auto-lookup at POS checkout
  address: string | null;
  recurring_medicines: string[]; // Auto-populated from sales history
  created_at: string;
}

/** Record of a medicine purchase from a supplier */
export interface PurchaseRecord {
  id: string;
  shop_id: string;           // FK → shops.id
  medicine_id: string;       // FK → medicines.id
  medicine_name: string;     // Snapshot
  quantity: number;
  purchase_price: number;    // Cost per unit
  total_cost: number;        // quantity × purchase_price
  created_at: string;
}

/** Immutable audit log entry — records every significant action */
export interface AuditLog {
  id: string;
  shop_id: string;           // FK → shops.id
  user_id: string;           // Who performed the action
  user_name: string;         // Snapshot
  action: string;            // e.g., "Medicine Created", "Sale Completed"
  details: string | null;    // Human-readable description
  created_at: string;
}

/** Extended Express Request with authenticated user info (set by authMiddleware) */
export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: 'admin' | 'employee';
    shop_id: string;
    name: string;
    force_password_change?: boolean;
  };
}

/** Aggregated dashboard statistics */
export interface DashboardStats {
  totalMedicines: number;    // Total medicine rows for the shop
  lowStock: number;          // Count where quantity <= reorder_level
  expired: number;           // Count where expiry_date < today
  expiringSoon: number;      // Count where expiry_date is within warning window
  monthlySales: number;      // Total revenue this month
  monthlyProfit: number;     // Total profit this month
  totalPurchaseCost: number; // Purchase cost for current month
  totalLifetimePurchase: number; // All-time purchase cost
}
