// ============================================================
// Frontend TypeScript Interfaces
// ============================================================
// These interfaces mirror the API response shapes (camelCase).
// They are used throughout the frontend for type-safe props,
// state, and API response handling.
//
// Note: Backend uses snake_case (e.g., shop_id), but the API
// controller transforms to camelCase (e.g., shopId) before sending.
// ============================================================

/** A pharmacy shop */
export interface Shop {
  id: string;
  name: string;
  ownerId: string;
  address?: string;
  taxPercentage?: number;
  createdAt: string;
}

/** Authenticated user profile (safe to send to frontend — no password_hash) */
export interface UserProfile {
  id: string;
  email: string;
  role: 'admin' | 'employee';
  shopId: string;
  name: string;
  phone?: string;
  address?: string;
  status?: 'active' | 'inactive';
  profilePictureKey?: string;
  salary?: number;
  forcePasswordChange?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Medicine inventory item — status is computed at runtime by the backend */
export interface Medicine {
  id: string;
  shopId: string;
  masterMedicineId?: string;  // Links to master catalog for autocomplete
  name: string;
  genericName?: string;
  brandManufacturer?: string;
  category?: string;
  strength?: string;
  dosageForm?: string;
  batchLotNumber?: string;
  quantity: number;
  purchaseDate?: string;
  purchasePrice: number;
  sellingPrice: number;
  expiryDate: string;
  supplier?: string;
  barcode?: string;
  unitPackSize?: string;
  reorderLevel?: number;
  storageLocation?: string;
  notes?: string;
  status?: 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring_soon' | 'expired';
  createdAt?: string;
}

/** Master medicine catalog entry (imported via CSV, used for autocomplete) */
export interface MasterMedicine {
  id: string;
  brand_name: string;   // Note: uses snake_case as it comes directly from ES/DB
  generic_name: string;
  type?: string;
  dosage_form?: string;
  strength?: string;
  manufacturer?: string;
}

/** Employee (staff) profile — admin-managed */
export interface Employee {
  uid: string;          // Firebase-style UID (legacy, maps to users.id)
  employeeId: string;   // Display ID
  email: string;
  name: string;
  role: 'employee';
  shopId: string;
  phone?: string;
  address?: string;
  status: 'active' | 'inactive';
  salary: number;
  nidNumber?: string;
  profilePicture?: FileReference | null;
  nidDocument?: FileReference | null;
  createdAt: string;
  updatedAt?: string;
}

/** Reference to a file stored in MinIO (profile picture or NID document) */
/** Reference to a file stored in MinIO (profile picture or NID document) */
export interface FileReference {
  key: string;          // MinIO object key
  name: string;         // Original filename
  contentType: string;  // MIME type
  size: number;         // File size in bytes
}

/** Scheduled medicine delivery — includes computed timing and stock status */
export interface CustomerDelivery {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  medicineId: string;
  medicineName: string;
  medicineStrength?: string;
  requiredQuantity: number;
  availableQuantity: number;
  cumulativeRequired: number;
  deliveryDate: string;
  deliveryStatus: 'scheduled' | 'prepared' | 'completed' | 'cancelled';
  timingStatus: 'overdue' | 'due_today' | 'due_soon' | 'upcoming';
  stockStatus: 'available' | 'unavailable' | 'insufficient' | 'future_shortage';
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

/** Individual line item in a sale */
export interface SaleItem {
  medicineId: string;
  name: string;
  quantity: number;
  price: number;
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
  discountAmount?: number;
  lineTotal?: number;
}

/** Completed sale transaction with line items */
export interface Sale {
  id: string;
  shopId: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  employeeId: string;
  employeeName?: string;
  paymentMethod?: string;
  items: SaleItem[];
  subtotal?: number;
  productDiscountAmount?: number;
  orderDiscountType?: 'percent' | 'fixed';
  orderDiscountValue?: number;
  orderDiscountAmount?: number;
  totalDiscountAmount?: number;
  paymentStatus?: string;
  paidAmount?: number;
  changeAmount?: number;
  paymentMobileNumber?: string;
  paymentTransactionId?: string;
  cardTid?: string;
  cardLast4?: string;
  taxPercentage?: number;
  taxAmount?: number;
  total: number;
  profit: number;
  createdAt: string;
}

/** Customer in the pharmacy directory */
export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  address?: string;
  recurringMedicines?: string[];
  createdAt?: string;
}

/** Record of a medicine purchase from a supplier */
export interface PurchaseRecord {
  id: string;
  shopId: string;
  medicineId: string;
  medicineName: string;
  quantity: number;
  purchasePrice: number;
  totalCost: number;
  createdAt: string;
}

/** Immutable audit trail entry */
export interface AuditLog {
  id: string;
  shopId: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  createdAt: string;
}

/** Complete dashboard data returned by GET /dashboard/stats */
export interface DashboardData {
  stats: {
    totalMedicines: number;
    lowStock: number;
    outOfStock: number;
    expired: number;
    expiringSoon: number;
    todayDeliveries: number;
    upcomingDeliveries: number;
    overdueDeliveries: number;
    deliveryStockShortages: number;
    totalCustomers: number;
    activeEmployees: number;
    expiryWarningDays: number;
    monthlySales: number;
    monthlyProfit: number;
    totalPurchaseCost: number;
    totalLifetimePurchase: number;
  };
  recentSales: {
    id: string;
    total: number;
    profit: number;
    createdAt: string;
    customerName: string;
    employeeName: string;
    itemCount: number;
  }[];
  topMedicines: {
    id: string;
    name: string;
    category: string;
    quantity: number;
  }[];
  inventoryAlerts: {
    id: string;
    name: string;
    category?: string;
    quantity: number;
    reorderLevel: number;
    expiryDate: string;
    status: string;
  }[];
  upcomingDeliveries: CustomerDelivery[];
  deliveryStockProblems: CustomerDelivery[];
}

/** In-app notification for alerts and system events */
export interface AppNotification {
  id: string;
  shopId: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  category?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  linkPath?: string;
  readAt?: string | null;
  createdAt: string;
}
