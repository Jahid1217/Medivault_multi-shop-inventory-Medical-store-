export interface Shop {
  id: string;
  name: string;
  ownerId: string;
  address?: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  role: 'admin' | 'employee';
  shopId: string;
  name: string;
  salary?: number;
}

export interface Medicine {
  id: string;
  shopId: string;
  name: string;
  genericName?: string;
  category?: string;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
  expiryDate: string;
  supplier?: string;
  barcode?: string;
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
  items: SaleItem[];
  total: number;
  profit: number;
  employeeId: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  address?: string;
  recurringMedicines?: string[];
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
