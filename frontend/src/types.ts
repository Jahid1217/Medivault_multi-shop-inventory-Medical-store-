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
  salary?: number;
  createdAt?: string;
}

export interface Medicine {
  id: string;
  shopId: string;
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
  createdAt?: string;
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
    expired: number;
    expiringSoon: number;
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
}
