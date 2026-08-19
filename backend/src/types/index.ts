import { Request } from 'express';

export interface Shop {
  id: string;
  name: string;
  owner_id: string | null;
  address: string | null;
  created_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  password_hash?: string;
  name: string;
  role: 'admin' | 'employee';
  shop_id: string;
  phone: string | null;
  address: string | null;
  status: 'active' | 'inactive';
  nid_number: string | null;
  profile_picture_key: string | null;
  nid_document_key: string | null;
  salary: number;
  created_at: string;
  updated_at: string;
}

export interface Medicine {
  id: string;
  shop_id: string;
  master_medicine_id: string | null;
  name: string;
  generic_name: string | null;
  brand_manufacturer: string | null;
  category: string | null;
  strength: string | null;
  dosage_form: string | null;
  batch_lot_number: string | null;
  quantity: number;
  purchase_date: string | null;
  purchase_price: number;
  selling_price: number;
  expiry_date: string;
  supplier: string | null;
  barcode: string | null;
  unit_pack_size: string | null;
  reorder_level: number;
  storage_location: string | null;
  notes: string | null;
  status?: 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'expired';
  created_at: string;
}

export interface CustomerDelivery {
  id: string;
  shop_id: string;
  customer_id: string;
  medicine_id: string;
  required_quantity: number;
  delivery_date: string;
  status: 'scheduled' | 'prepared' | 'completed' | 'cancelled';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaleItem {
  id?: string;
  sale_id?: string;
  medicine_id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface Sale {
  id: string;
  shop_id: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  employee_id: string;
  employee_name: string | null;
  payment_method: string | null;
  total: number;
  profit: number;
  items: SaleItem[];
  created_at: string;
}

export interface Customer {
  id: string;
  shop_id: string;
  name: string;
  phone: string;
  address: string | null;
  recurring_medicines: string[];
  created_at: string;
}

export interface PurchaseRecord {
  id: string;
  shop_id: string;
  medicine_id: string;
  medicine_name: string;
  quantity: number;
  purchase_price: number;
  total_cost: number;
  created_at: string;
}

export interface AuditLog {
  id: string;
  shop_id: string;
  user_id: string;
  user_name: string;
  action: string;
  details: string | null;
  created_at: string;
}

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: 'admin' | 'employee';
    shop_id: string;
    name: string;
  };
}

export interface DashboardStats {
  totalMedicines: number;
  lowStock: number;
  expired: number;
  expiringSoon: number;
  monthlySales: number;
  monthlyProfit: number;
  totalPurchaseCost: number;
  totalLifetimePurchase: number;
}
