export interface Shop {
  id: string;
  name: string;
  ownerId: string;
  address?: string;
  createdAt: string;
}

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
  createdAt?: string;
  updatedAt?: string;
}

export interface Medicine {
  id: string;
  shopId: string;
  masterMedicineId?: string;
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

export interface MasterMedicine {
  id: string;
  brand_name: string;
  generic_name: string;
  type?: string;
  dosage_form?: string;
  strength?: string;
  manufacturer?: string;
}

export interface Employee {
  uid: string;
  employeeId: string;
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

export interface FileReference {
  key: string;
  name: string;
  contentType: string;
  size: number;
}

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

export interface SaleItem {
  medicineId: string;
  name: string;
  quantity: number;
  price: number;
}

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
  total: number;
  profit: number;
  createdAt: string;
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  address?: string;
  recurringMedicines?: string[];
  createdAt?: string;
}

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

export interface AuditLog {
  id: string;
  shopId: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  createdAt: string;
}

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
