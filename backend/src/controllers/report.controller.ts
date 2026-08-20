import { Response } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

const expiryWarningDays = Number(process.env.EXPIRY_WARNING_DAYS || 30);

function asDate(value: any) {
  return value ? new Date(value) : null;
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function rangeFromQuery(req: AuthRequest) {
  const now = new Date();
  const type = String(req.query.type || 'daily');
  const fromRaw = String(req.query.from || '');
  const toRaw = String(req.query.to || '');

  if (type === 'custom' && fromRaw && toRaw) {
    return { type, from: startOfDay(new Date(fromRaw)), to: endOfDay(new Date(toRaw)) };
  }
  if (type === 'monthly') {
    const base = fromRaw ? new Date(`${fromRaw.slice(0, 7)}-01`) : now;
    return { type, from: new Date(base.getFullYear(), base.getMonth(), 1), to: endOfDay(new Date(base.getFullYear(), base.getMonth() + 1, 0)) };
  }
  if (type === 'yearly') {
    const year = fromRaw ? Number(fromRaw.slice(0, 4)) : now.getFullYear();
    return { type, from: new Date(year, 0, 1), to: endOfDay(new Date(year, 11, 31)) };
  }
  const base = fromRaw ? new Date(fromRaw) : now;
  return { type: 'daily', from: startOfDay(base), to: endOfDay(base) };
}

function inRange(value: any, from: Date, to: Date) {
  const date = asDate(value);
  return Boolean(date && date >= from && date <= to);
}

function isoDay(value: any) {
  const date = asDate(value);
  return date ? date.toISOString().slice(0, 10) : 'Unknown';
}

function monthKey(value: any) {
  const date = asDate(value);
  return date ? date.toISOString().slice(0, 7) : 'Unknown';
}

function yearKey(value: any) {
  const date = asDate(value);
  return date ? String(date.getFullYear()) : 'Unknown';
}

function medicineStatus(row: any) {
  const quantity = Number(row.quantity || 0);
  const reorderLevel = Number(row.reorder_level || 0);
  const expiryDate = new Date(row.expiry_date);
  const today = startOfDay(new Date());
  if (expiryDate < today) return 'expired';
  if (quantity === 0) return 'out_of_stock';
  if (expiryDate <= addDays(today, expiryWarningDays)) return 'expiring_soon';
  if (quantity <= reorderLevel) return 'low_stock';
  return 'in_stock';
}

function sum(rows: any[], selector: (row: any) => number) {
  return rows.reduce((total, row) => total + selector(row), 0);
}

function groupSum(rows: any[], keyFn: (row: any) => string, valueFn: (row: any) => number) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = keyFn(row);
    totals.set(key, (totals.get(key) || 0) + valueFn(row));
  }
  return Array.from(totals.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([label, value]) => ({ label, value }));
}

function money(value: any) {
  return Number(value || 0);
}

function displayMoney(value: any) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value || 0));
}

function displayDate(value: any) {
  return value ? new Date(value).toLocaleString('en-US', { hour12: true }) : '';
}

function displayDateOnly(value: any) {
  if (!value) return '';
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function filenameRange(data: any) {
  return `${displayDateOnly(data.range.from)}_to_${displayDateOnly(data.range.to)}`;
}

function titleize(value: string) {
  return value.replace(/([A-Z])/g, ' $1').replace(/^./, (char) => char.toUpperCase());
}

function htmlEscape(value: any) {
  return String(value ?? '').replace(/[<>&'"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&#39;', '"': '&quot;' }[char] || char));
}

function statusClass(value: any) {
  const text = String(value || '').toLowerCase();
  if (text.includes('out') || text.includes('critical') || text.includes('inactive')) return 'status-critical';
  if (text.includes('low') || text.includes('warning')) return 'status-warning';
  if (text.includes('active') || text.includes('paid') || text.includes('completed') || text.includes('stock')) return 'status-active';
  return '';
}

function salesExportRows(data: any) {
  return data.sales.rows.map((row: any) => ({
    orderId: row.orderId,
    date: displayDate(row.date),
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    itemsCount: row.items.length,
    quantity: row.quantity,
    unitPrice: row.items.length ? row.items.map((item: any) => `${item.name}: ${displayMoney(item.price)}`).join('; ') : '',
    originalAmount: row.originalAmount,
    productLevelDiscount: row.productLevelDiscount,
    productDiscountType: row.items.length ? row.items.map((item: any) => `${item.name}: ${item.discountType === 'percent' ? `${item.discountValue}%` : displayMoney(item.discountValue)}`).join('; ') : '',
    orderLevelDiscount: row.orderLevelDiscount,
    orderDiscountType: row.orderDiscountType === 'percent' ? `${row.orderDiscountValue}%` : displayMoney(row.orderDiscountValue),
    totalDiscountAmount: row.totalDiscountAmount,
    totalAmount: row.totalAmount,
    paidAmount: row.paidAmount,
    changeAmount: row.changeAmount,
    paymentMobileNumber: row.paymentMobileNumber,
    paymentTransactionId: row.paymentTransactionId,
    cardTid: row.cardTid,
    cardLast4: row.cardLast4,
    paymentStatus: row.paymentStatus,
    notes: `${row.paymentMethod} / ${row.orderStatus}`,
  }));
}

function inventoryExportRows(data: any) {
  return data.inventory.rows.map((row: any) => ({
    productId: row.productId,
    sku: row.sku,
    productName: row.productName,
    category: row.category,
    currentStock: row.currentStock,
    reorderLevel: row.reorderLevel ?? '',
    status: row.status,
    lastUpdated: '',
  }));
}

function employeeExportRows(data: any) {
  return data.employees.rows.map((row: any) => ({
    employeeId: row.employeeId,
    employeeName: row.employeeName,
    phone: row.phone,
    email: row.email,
    role: row.role,
    status: row.status,
    hireDate: displayDate(row.joiningDate),
    department: 'Pharmacy',
    ordersHandled: row.ordersHandled,
    totalSalesGenerated: row.totalSalesGenerated,
  }));
}

function customerExportRows(data: any) {
  return data.customers.rows.map((row: any) => ({
    customerId: row.customerId,
    customerName: row.customerName,
    phone: row.phone,
    address: row.address,
    email: row.email || '',
    totalPurchases: row.totalOrders,
    totalSpent: row.totalPurchaseAmount,
    createdDate: displayDate(row.createdDate),
    lastPurchaseDate: displayDate(row.lastPurchaseDate),
  }));
}

function summaryExportRows(data: any) {
  return [
    { category: 'Sales', metric: 'Total Sales', currentValue: data.sales.summary.totalSales, previousPeriodValue: '', variance: '', status: data.sales.summary.totalSales > 0 ? 'Good' : 'Warning' },
    { category: 'Sales', metric: 'Total Orders', currentValue: data.sales.summary.totalOrders, previousPeriodValue: '', variance: '', status: data.sales.summary.totalOrders > 0 ? 'Good' : 'Warning' },
    { category: 'Sales', metric: 'Items Sold', currentValue: data.sales.summary.totalItemsSold, previousPeriodValue: '', variance: '', status: 'Good' },
    { category: 'Sales', metric: 'Total Paid', currentValue: data.sales.summary.totalPaid, previousPeriodValue: '', variance: '', status: 'Good' },
    { category: 'Sales', metric: 'Total Due', currentValue: data.sales.summary.totalDue, previousPeriodValue: '', variance: '', status: data.sales.summary.totalDue > 0 ? 'Warning' : 'Good' },
    { category: 'Sales', metric: 'Total Discount', currentValue: data.sales.summary.totalDiscount, previousPeriodValue: '', variance: '', status: data.sales.summary.totalDiscount > 0 ? 'Good' : 'Warning' },
    { category: 'Inventory', metric: 'Total Products', currentValue: data.inventory.summary.totalProducts, previousPeriodValue: '', variance: '', status: 'Good' },
    { category: 'Inventory', metric: 'Inventory Value', currentValue: data.inventory.summary.totalInventoryValue, previousPeriodValue: '', variance: '', status: 'Good' },
    { category: 'Inventory', metric: 'Low Stock Items', currentValue: data.inventory.summary.lowStockItems, previousPeriodValue: '', variance: '', status: data.inventory.summary.lowStockItems > 0 ? 'Warning' : 'Good' },
    { category: 'Inventory', metric: 'Out of Stock Items', currentValue: data.inventory.summary.outOfStockItems, previousPeriodValue: '', variance: '', status: data.inventory.summary.outOfStockItems > 0 ? 'Critical' : 'Good' },
    { category: 'Employees', metric: 'Total Employees', currentValue: data.employees.summary.totalEmployees, previousPeriodValue: '', variance: '', status: 'Good' },
    { category: 'Employees', metric: 'Active Employees', currentValue: data.employees.summary.activeEmployees, previousPeriodValue: '', variance: '', status: 'Good' },
    { category: 'Customers', metric: 'Total Customers', currentValue: data.customers.summary.totalCustomers, previousPeriodValue: '', variance: '', status: 'Good' },
    { category: 'Customers', metric: 'New Customers', currentValue: data.customers.summary.newCustomers, previousPeriodValue: '', variance: '', status: 'Good' },
  ];
}

function reportTables(data: any) {
  return {
    summary: summaryExportRows(data),
    sales: salesExportRows(data),
    inventory: inventoryExportRows(data),
    employees: employeeExportRows(data),
    customers: customerExportRows(data),
  };
}

type ExportReportType = 'complete' | 'sales' | 'inventory' | 'employees' | 'customers';

function selectedReportType(req: AuthRequest): ExportReportType {
  const raw = String(req.query.reportType || req.query.report || 'complete').toLowerCase();
  if (['sales', 'inventory', 'employees', 'customers', 'complete'].includes(raw)) {
    return raw as ExportReportType;
  }
  return 'complete';
}

function reportTitle(type: ExportReportType) {
  const titles: Record<ExportReportType, string> = {
    complete: 'Complete Business Report',
    sales: 'Sales Report',
    inventory: 'Inventory Report',
    employees: 'Employee Report',
    customers: 'Customer Report',
  };
  return titles[type];
}

function reportFilenamePart(type: ExportReportType) {
  const names: Record<ExportReportType, string> = {
    complete: 'Complete_Business_Report',
    sales: 'Sales_Report',
    inventory: 'Inventory_Report',
    employees: 'Employee_Report',
    customers: 'Customer_Report',
  };
  return names[type];
}

function selectedSummaryRows(data: any, type: ExportReportType) {
  if (type === 'complete') return summaryExportRows(data);
  return summaryExportRows(data).filter((row) => row.category.toLowerCase() === (type === 'employees' ? 'employees' : type));
}

function selectedSummaryCards(data: any, type: ExportReportType) {
  const cards: Record<ExportReportType, [string, string][]> = {
    complete: [
      ['Total Sales', displayMoney(data.sales.summary.totalSales)],
      ['Total Orders', String(data.sales.summary.totalOrders)],
      ['Items Sold', String(data.sales.summary.totalItemsSold)],
      ['Total Paid', displayMoney(data.sales.summary.totalPaid)],
      ['Total Due', displayMoney(data.sales.summary.totalDue)],
      ['Total Discount', displayMoney(data.sales.summary.totalDiscount)],
      ['Inventory Value', displayMoney(data.inventory.summary.totalInventoryValue)],
      ['Active Employees', String(data.employees.summary.activeEmployees)],
      ['Total Customers', String(data.customers.summary.totalCustomers)],
    ],
    sales: [
      ['Total Sales', displayMoney(data.sales.summary.totalSales)],
      ['Total Orders', String(data.sales.summary.totalOrders)],
      ['Items Sold', String(data.sales.summary.totalItemsSold)],
      ['Total Paid', displayMoney(data.sales.summary.totalPaid)],
      ['Total Due', displayMoney(data.sales.summary.totalDue)],
      ['Total Discount', displayMoney(data.sales.summary.totalDiscount)],
      ['Average Order', displayMoney(data.sales.summary.averageOrderValue)],
    ],
    inventory: [
      ['Total Products', String(data.inventory.summary.totalProducts)],
      ['Total Stock Qty', String(data.inventory.summary.totalStockQuantity)],
      ['Inventory Value', displayMoney(data.inventory.summary.totalInventoryValue)],
      ['Low Stock Items', String(data.inventory.summary.lowStockItems)],
      ['Out of Stock Items', String(data.inventory.summary.outOfStockItems)],
    ],
    employees: [
      ['Total Employees', String(data.employees.summary.totalEmployees)],
      ['Active Employees', String(data.employees.summary.activeEmployees)],
      ['Employee Sales', displayMoney(data.employees.summary.totalSalesByEmployees)],
      ['Top Employee', data.employees.summary.topPerformingEmployee || 'N/A'],
    ],
    customers: [
      ['Total Customers', String(data.customers.summary.totalCustomers)],
      ['New Customers', String(data.customers.summary.newCustomers)],
      ['Returning Customers', String(data.customers.summary.returningCustomers)],
      ['Customer Sales', displayMoney(data.customers.summary.totalCustomerSales)],
      ['Customer Due', displayMoney(data.customers.summary.totalCustomerDue)],
      ['Top Customer', data.customers.summary.topCustomerBySales || 'N/A'],
    ],
  };
  return cards[type];
}

function excelReportSections(type: ExportReportType, tables: ReturnType<typeof reportTables>) {
  const sections = {
    summary: {
      name: 'Summary',
      columns: [
        { header: 'Metric Category', key: 'category', width: 20 },
        { header: 'Metric Name', key: 'metric', width: 24 },
        { header: 'Current Value', key: 'currentValue', width: 18 },
        { header: 'Previous Period Value', key: 'previousPeriodValue', width: 22 },
        { header: 'Variance (%)', key: 'variance', width: 14 },
        { header: 'Status', key: 'status', width: 14 },
      ],
      rows: tables.summary,
    },
    sales: {
      name: 'Sales Details',
      columns: [
        { header: 'Order ID', key: 'orderId', width: 22 }, { header: 'Date', key: 'date', width: 22 }, { header: 'Customer Name', key: 'customerName', width: 22 }, { header: 'Customer Phone', key: 'customerPhone', width: 18 }, { header: 'Items Count', key: 'itemsCount', width: 14 }, { header: 'Quantity', key: 'quantity', width: 10 }, { header: 'Unit Price', key: 'unitPrice', width: 35 }, { header: 'Original Amount', key: 'originalAmount', width: 16, style: { numFmt: '$#,##0.00' } }, { header: 'Product Discount', key: 'productLevelDiscount', width: 18, style: { numFmt: '$#,##0.00' } }, { header: 'Product Discount Type', key: 'productDiscountType', width: 35 }, { header: 'Order Discount', key: 'orderLevelDiscount', width: 18, style: { numFmt: '$#,##0.00' } }, { header: 'Order Discount Type', key: 'orderDiscountType', width: 20 }, { header: 'Total Discount', key: 'totalDiscountAmount', width: 18, style: { numFmt: '$#,##0.00' } }, { header: 'Final Amount', key: 'totalAmount', width: 16, style: { numFmt: '$#,##0.00' } }, { header: 'Paid Amount', key: 'paidAmount', width: 16, style: { numFmt: '$#,##0.00' } }, { header: 'Change Amount', key: 'changeAmount', width: 16, style: { numFmt: '$#,##0.00' } }, { header: 'Payment Mobile', key: 'paymentMobileNumber', width: 18 }, { header: 'Transaction ID', key: 'paymentTransactionId', width: 22 }, { header: 'Card TID', key: 'cardTid', width: 18 }, { header: 'Card Last 4', key: 'cardLast4', width: 14 }, { header: 'Payment Status', key: 'paymentStatus', width: 16 }, { header: 'Notes', key: 'notes', width: 24 },
      ],
      rows: tables.sales,
    },
    inventory: {
      name: 'Inventory Report',
      columns: [
        { header: 'Product ID', key: 'productId', width: 22 }, { header: 'SKU', key: 'sku', width: 18 }, { header: 'Product Name', key: 'productName', width: 30 }, { header: 'Category', key: 'category', width: 18 }, { header: 'Current Stock', key: 'currentStock', width: 14 }, { header: 'Reorder Level', key: 'reorderLevel', width: 14 }, { header: 'Status', key: 'status', width: 16 }, { header: 'Last Updated', key: 'lastUpdated', width: 18 },
      ],
      rows: tables.inventory,
    },
    employees: {
      name: 'Employees',
      columns: [
        { header: 'Employee ID', key: 'employeeId', width: 22 }, { header: 'Employee Name', key: 'employeeName', width: 22 }, { header: 'Phone', key: 'phone', width: 18 }, { header: 'Email', key: 'email', width: 28 }, { header: 'Role', key: 'role', width: 14 }, { header: 'Status', key: 'status', width: 14 }, { header: 'Hire Date', key: 'hireDate', width: 22 }, { header: 'Department', key: 'department', width: 16 }, { header: 'Orders Handled', key: 'ordersHandled', width: 16 }, { header: 'Total Sales', key: 'totalSalesGenerated', width: 16, style: { numFmt: '$#,##0.00' } },
      ],
      rows: tables.employees,
    },
    customers: {
      name: 'Customers',
      columns: [
        { header: 'Customer ID', key: 'customerId', width: 22 }, { header: 'Customer Name', key: 'customerName', width: 22 }, { header: 'Phone', key: 'phone', width: 18 }, { header: 'Address', key: 'address', width: 30 }, { header: 'Email', key: 'email', width: 24 }, { header: 'Total Purchases', key: 'totalPurchases', width: 16 }, { header: 'Total Spent', key: 'totalSpent', width: 16, style: { numFmt: '$#,##0.00' } }, { header: 'Created Date', key: 'createdDate', width: 22 }, { header: 'Last Purchase Date', key: 'lastPurchaseDate', width: 22 },
      ],
      rows: tables.customers,
    },
  };
  if (type === 'complete') return [sections.summary, sections.sales, sections.inventory, sections.employees, sections.customers];
  return [{ ...sections.summary, rows: tables.summary }, sections[type]];
}

async function buildReportData(req: AuthRequest) {
    const shopId = req.user!.shop_id;
    const range = rangeFromQuery(req);

    const [shopResult, medicinesResult, purchasesResult, salesResult, saleItemsResult, usersResult, customersResult] = await Promise.all([
      query('SELECT id, name, address FROM shops WHERE id = $1', [shopId]),
      query(`SELECT id, name, category, quantity, purchase_price, selling_price, reorder_level, barcode, created_at
             FROM medicines WHERE shop_id = $1`, [shopId]),
      query('SELECT id, medicine_id, medicine_name, quantity, purchase_price, total_cost, created_at FROM purchase_records WHERE shop_id = $1', [shopId]),
      query(`SELECT id, customer_id, customer_name, customer_phone, employee_id, employee_name, payment_method, subtotal,
                    product_discount_amount, order_discount_type, order_discount_value, order_discount_amount,
                    total_discount_amount, payment_status, paid_amount, change_amount, payment_mobile_number,
                    payment_transaction_id, card_tid, card_last4, tax_percentage, tax_amount, total, profit, created_at
             FROM sales WHERE shop_id = $1`, [shopId]),
      query(`SELECT si.sale_id, si.medicine_id, si.name, si.quantity, si.price,
                    si.discount_type, si.discount_value, si.discount_amount, si.line_total
             FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE s.shop_id = $1`, [shopId]),
      query(`SELECT id, email, name, role, phone, status, created_at, updated_at
             FROM users WHERE shop_id = $1`, [shopId]),
      query('SELECT id, name, phone, address, recurring_medicines, created_at FROM customers WHERE shop_id = $1', [shopId]),
    ]);

    const purchases = purchasesResult.rows.filter((row: any) => inRange(row.created_at, range.from, range.to));
    const sales = salesResult.rows.filter((row: any) => inRange(row.created_at, range.from, range.to));
    const saleItems = saleItemsResult.rows.filter((item: any) => sales.some((sale: any) => sale.id === item.sale_id));
    const itemsBySale = new Map<string, any[]>();
    for (const item of saleItems) {
      itemsBySale.set(item.sale_id, [...(itemsBySale.get(item.sale_id) || []), item]);
    }

    const soldByMedicine = new Map<string, number>();
    const salesValueByMedicine = new Map<string, number>();
    for (const item of saleItems) {
      soldByMedicine.set(item.medicine_id, (soldByMedicine.get(item.medicine_id) || 0) + Number(item.quantity || 0));
      salesValueByMedicine.set(item.medicine_id, (salesValueByMedicine.get(item.medicine_id) || 0) + Number(item.quantity || 0) * Number(item.price || 0));
    }

    const addedByMedicine = new Map<string, { qty: number; value: number }>();
    for (const purchase of purchases) {
      const current = addedByMedicine.get(purchase.medicine_id) || { qty: 0, value: 0 };
      current.qty += Number(purchase.quantity || 0);
      current.value += Number(purchase.total_cost || 0);
      addedByMedicine.set(purchase.medicine_id, current);
    }

    const inventoryRows = medicinesResult.rows.map((row: any) => {
      const currentStock = Number(row.quantity || 0);
      const stockAdded = addedByMedicine.get(row.id)?.qty || 0;
      const stockSold = soldByMedicine.get(row.id) || 0;
      const openingStock = currentStock - stockAdded + stockSold;
      return {
        productId: row.id,
        sku: row.barcode || row.id,
        productName: row.name,
        category: row.category,
        currentStock,
        reorderLevel: Number(row.reorder_level || 0),
        openingStock,
        stockAdded,
        stockSold,
        remainingStock: currentStock,
        purchasePrice: Number(row.purchase_price || 0),
        sellingPrice: Number(row.selling_price || 0),
        currentStockValue: currentStock * Number(row.purchase_price || 0),
        totalPurchaseValue: addedByMedicine.get(row.id)?.value || 0,
        totalSalesValue: salesValueByMedicine.get(row.id) || 0,
        status: medicineStatus(row),
      };
    });

    const salesRows = sales.map((sale: any) => {
      const items = (itemsBySale.get(sale.id) || []).map((item: any) => ({
        medicineId: item.medicine_id,
        name: item.name,
        quantity: Number(item.quantity || 0),
        price: Number(item.price || 0),
        originalTotal: Number(item.quantity || 0) * Number(item.price || 0),
        discountType: item.discount_type || 'fixed',
        discountValue: Number(item.discount_value || 0),
        discountAmount: Number(item.discount_amount || 0),
        total: Number(item.line_total || Number(item.quantity || 0) * Number(item.price || 0)),
      }));
      const originalAmount = Number(sale.subtotal || sale.total || 0);
      const productLevelDiscount = Number(sale.product_discount_amount || 0);
      const orderLevelDiscount = Number(sale.order_discount_amount || 0);
      const totalDiscountAmount = Number(sale.total_discount_amount || productLevelDiscount + orderLevelDiscount);
      const productDiscountType = items.length ? items.map((item: any) => `${item.name}: ${item.discountType === 'percent' ? `${item.discountValue}%` : displayMoney(item.discountValue)}`).join('; ') : '';
      const orderDiscountTypeDisplay = (sale.order_discount_type || 'fixed') === 'percent' ? `${Number(sale.order_discount_value || 0)}%` : displayMoney(sale.order_discount_value || 0);
      return {
        orderId: sale.id,
        date: sale.created_at,
        customerName: sale.customer_name || 'Guest',
        customerPhone: sale.customer_phone || '',
        items,
        quantity: sum(items, (item) => item.quantity),
        subtotal: originalAmount,
        originalAmount,
        productLevelDiscount,
        productDiscountAmount: productLevelDiscount,
        productDiscountType,
        orderDiscountType: sale.order_discount_type || 'fixed',
        orderDiscountTypeDisplay,
        orderDiscountValue: Number(sale.order_discount_value || 0),
        orderLevelDiscount,
        orderDiscountAmount: orderLevelDiscount,
        totalDiscountAmount,
        discount: totalDiscountAmount,
        tax: Number(sale.tax_amount || 0),
        taxPercentage: Number(sale.tax_percentage || 0),
        totalAmount: Number(sale.total || 0),
        paidAmount: Number(sale.paid_amount || sale.total || 0),
        changeAmount: Number(sale.change_amount || 0),
        dueAmount: 0,
        paymentMethod: sale.payment_method || 'Not recorded',
        paymentStatus: sale.payment_status || 'Paid',
        paymentMobileNumber: sale.payment_mobile_number || '',
        paymentTransactionId: sale.payment_transaction_id || '',
        cardTid: sale.card_tid || '',
        cardLast4: sale.card_last4 || '',
        orderStatus: 'Completed',
        employeeId: sale.employee_id,
        employeeName: sale.employee_name || 'Unknown',
      };
    });

    const employeeRows = usersResult.rows.filter((user: any) => user.role === 'employee').map((employee: any) => {
      const handledSales = salesRows.filter((sale: any) => sale.employeeId === employee.id);
      return {
        employeeId: employee.id,
        employeeName: employee.name,
        phone: employee.phone,
        email: employee.email,
        role: employee.role,
        status: employee.status || 'active',
        joiningDate: employee.created_at,
        ordersHandled: handledSales.length,
        totalSalesGenerated: sum(handledSales, (sale: any) => sale.totalAmount),
        totalAmountCollected: sum(handledSales, (sale: any) => sale.totalAmount),
      };
    });

    const customerRows = customersResult.rows.map((customer: any) => {
      const customerSales = salesRows.filter((sale: any) => sale.customerPhone && sale.customerPhone === customer.phone);
      return {
        customerId: customer.id,
        customerName: customer.name,
        phone: customer.phone,
        address: customer.address,
        email: null,
        createdDate: customer.created_at,
        totalOrders: customerSales.length,
        totalQuantityPurchased: sum(customerSales, (sale: any) => sale.quantity),
        totalPurchaseAmount: sum(customerSales, (sale: any) => sale.totalAmount),
        totalPaid: sum(customerSales, (sale: any) => sale.totalAmount),
        totalDue: sum(customerSales, (sale: any) => sale.dueAmount),
        lastPurchaseDate: customerSales.map((sale: any) => asDate(sale.date)).filter(Boolean).sort((a: any, b: any) => b.getTime() - a.getTime())[0]?.toISOString() || null,
      };
    });

    const totalSales = sum(salesRows, (sale: any) => sale.totalAmount);
    const totalOrders = salesRows.length;
    const totalEmployees = employeeRows.length;
    const activeEmployees = employeeRows.filter((employee: any) => employee.status === 'active').length;
    const topEmployee = [...employeeRows].sort((a, b) => b.totalSalesGenerated - a.totalSalesGenerated)[0] || null;
    const topCustomer = [...customerRows].sort((a, b) => b.totalPurchaseAmount - a.totalPurchaseAmount)[0] || null;
    const newCustomers = customersResult.rows.filter((row: any) => inRange(row.created_at, range.from, range.to)).length;

    return {
      shop: shopResult.rows[0] || { id: shopId, name: 'MediVault' },
      range: { type: range.type, from: range.from.toISOString(), to: range.to.toISOString() },
      inventory: {
        summary: {
          totalProducts: inventoryRows.length,
          totalStockQuantity: sum(inventoryRows, (row: any) => row.currentStock),
          totalInventoryValue: sum(inventoryRows, (row: any) => row.currentStockValue),
          lowStockItems: inventoryRows.filter((row: any) => row.status === 'low_stock').length,
          outOfStockItems: inventoryRows.filter((row: any) => row.status === 'out_of_stock').length,
        },
        rows: inventoryRows,
        movement: purchases.map((purchase: any) => ({ type: 'Stock Added', date: purchase.created_at, medicineId: purchase.medicine_id, medicineName: purchase.medicine_name, quantity: Number(purchase.quantity || 0), value: Number(purchase.total_cost || 0) })),
      },
      sales: {
        summary: {
          totalSales,
          totalOrders,
          totalItemsSold: sum(salesRows, (sale: any) => sale.quantity),
          totalPaid: totalSales,
          totalDue: 0,
          totalDiscount: sum(salesRows, (sale: any) => sale.totalDiscountAmount),
          averageOrderValue: totalOrders ? totalSales / totalOrders : 0,
        },
        rows: salesRows,
        charts: {
          dailySalesTrend: groupSum(salesRows, (sale: any) => isoDay(sale.date), (sale: any) => sale.totalAmount),
          monthlySalesTrend: groupSum(salesRows, (sale: any) => monthKey(sale.date), (sale: any) => sale.totalAmount),
          yearlySalesComparison: groupSum(salesRows, (sale: any) => yearKey(sale.date), (sale: any) => sale.totalAmount),
          paymentMethodBreakdown: groupSum(salesRows, (sale: any) => sale.paymentMethod, (sale: any) => sale.totalAmount),
        },
      },
      employees: {
        summary: {
          totalEmployees,
          activeEmployees,
          totalSalesByEmployees: sum(employeeRows, (employee: any) => employee.totalSalesGenerated),
          topPerformingEmployee: topEmployee?.employeeName || null,
        },
        rows: employeeRows,
      },
      customers: {
        summary: {
          totalCustomers: customerRows.length,
          newCustomers,
          returningCustomers: customerRows.filter((customer: any) => customer.totalOrders > 1).length,
          totalCustomerSales: sum(customerRows, (customer: any) => customer.totalPurchaseAmount),
          totalCustomerDue: 0,
          topCustomerBySales: topCustomer?.customerName || null,
        },
        rows: customerRows,
      },
    };
}

export async function getReports(req: AuthRequest, res: Response) {
  try {
    return res.json(await buildReportData(req));
  } catch (error: any) {
    console.error('GetReports error:', error);
    return res.status(500).json({ error: 'Failed to load reports.' });
  }
}

function htmlTable(title: string, rows: any[], columns: { key: string; label: string; money?: boolean; date?: boolean; status?: boolean }[]) {
  return `<section class="report-section">
    <h2 class="section-header">${htmlEscape(title)}</h2>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr>${columns.map((column) => `<th>${htmlEscape(column.label)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.length ? rows.map((row) => `<tr>${columns.map((column) => {
            const raw = row[column.key];
            const value = column.money ? displayMoney(raw) : column.date ? displayDate(raw) : raw;
            return `<td class="${column.status ? statusClass(raw) : ''}">${htmlEscape(value)}</td>`;
          }).join('')}</tr>`).join('') : `<tr><td colspan="${columns.length}">No data available for this period.</td></tr>`}
        </tbody>
      </table>
    </div>
  </section>`;
}

function createReportHtml(data: any) {
  const tables = reportTables(data);
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Business Report</title>
  <style>
    body { margin: 0; background: #f5f7fb; color: #1f2937; font-family: Arial, sans-serif; }
    .report-container { max-width: 1200px; margin: 0 auto; padding: 24px; }
    .report-header { background: #ffffff; border: 1px solid #dbe3ef; border-radius: 12px; padding: 24px; margin-bottom: 24px; }
    .report-title { margin: 0 0 6px; font-size: 26px; letter-spacing: .04em; }
    .report-subtitle { color: #64748b; margin: 0; }
    .summary-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px; margin: 20px 0; }
    .card { background: #fff; padding: 16px; border-radius: 8px; border-left: 4px solid #2563eb; box-shadow: 0 1px 3px rgba(15,23,42,.08); }
    .card-label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; margin-bottom: 6px; }
    .card-value { font-size: 22px; font-weight: 800; color: #111827; }
    .report-section { margin: 24px 0; background: #fff; padding: 20px; border-radius: 12px; border: 1px solid #dbe3ef; box-shadow: 0 1px 3px rgba(15,23,42,.06); }
    .section-header { font-size: 18px; font-weight: 800; color: #111827; border-bottom: 3px solid #2563eb; padding-bottom: 10px; margin: 0 0 16px; }
    .table-wrap { overflow-x: auto; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .data-table thead { background: #eef2f7; border-bottom: 2px solid #94a3b8; }
    .data-table th { padding: 11px; text-align: left; color: #1f2937; white-space: nowrap; }
    .data-table td { padding: 10px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    .data-table tbody tr:nth-child(even) { background: #f8fafc; }
    .status-active { color: #15803d; font-weight: 800; }
    .status-warning { color: #b45309; font-weight: 800; }
    .status-critical { color: #b91c1c; font-weight: 800; }
    @media print { body { background: #fff; } .report-container { padding: 0; } .report-section { page-break-inside: avoid; box-shadow: none; } }
  </style>
</head>
<body>
  <main class="report-container">
    <header class="report-header">
      <h1 class="report-title">${htmlEscape(data.shop.name || 'MediVault')} Business Report</h1>
      <p class="report-subtitle">Report Period: ${displayDate(data.range.from)} to ${displayDate(data.range.to)}</p>
      <p class="report-subtitle">Generated: ${displayDate(new Date())}</p>
    </header>
    <section class="report-section">
      <h2 class="section-header">Business Report Summary</h2>
      <div class="summary-cards">
        <div class="card"><div class="card-label">Total Sales</div><div class="card-value">${displayMoney(data.sales.summary.totalSales)}</div></div>
        <div class="card"><div class="card-label">Total Orders</div><div class="card-value">${data.sales.summary.totalOrders}</div></div>
        <div class="card"><div class="card-label">Items Sold</div><div class="card-value">${data.sales.summary.totalItemsSold}</div></div>
        <div class="card"><div class="card-label">Total Paid</div><div class="card-value">${displayMoney(data.sales.summary.totalPaid)}</div></div>
        <div class="card"><div class="card-label">Total Due</div><div class="card-value">${displayMoney(data.sales.summary.totalDue)}</div></div>
        <div class="card"><div class="card-label">Total Discount</div><div class="card-value">${displayMoney(data.sales.summary.totalDiscount)}</div></div>
        <div class="card"><div class="card-label">Inventory Value</div><div class="card-value">${displayMoney(data.inventory.summary.totalInventoryValue)}</div></div>
      </div>
    </section>
    ${htmlTable('Sales Details', tables.sales, [
      { key: 'orderId', label: 'Order ID' }, { key: 'date', label: 'Date' }, { key: 'customerName', label: 'Customer Name' }, { key: 'customerPhone', label: 'Phone' }, { key: 'quantity', label: 'Qty' }, { key: 'originalAmount', label: 'Original', money: true }, { key: 'productLevelDiscount', label: 'Product Discount', money: true }, { key: 'productDiscountType', label: 'Product Discount Type' }, { key: 'orderLevelDiscount', label: 'Order Discount', money: true }, { key: 'orderDiscountTypeDisplay', label: 'Order Discount Type' }, { key: 'totalDiscountAmount', label: 'Total Discount', money: true }, { key: 'totalAmount', label: 'Final Amount', money: true }, { key: 'paymentStatus', label: 'Payment', status: true }
    ])}
    ${htmlTable('Inventory Report', tables.inventory, [
      { key: 'productId', label: 'Product ID' }, { key: 'sku', label: 'SKU' }, { key: 'productName', label: 'Product Name' }, { key: 'category', label: 'Category' }, { key: 'currentStock', label: 'Current Qty' }, { key: 'reorderLevel', label: 'Reorder' }, { key: 'status', label: 'Status', status: true }
    ])}
    ${htmlTable('Employees', tables.employees, [
      { key: 'employeeId', label: 'Employee ID' }, { key: 'employeeName', label: 'Employee Name' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'status', label: 'Status', status: true }, { key: 'totalSalesGenerated', label: 'Sales', money: true }
    ])}
    ${htmlTable('Customers', tables.customers, [
      { key: 'customerId', label: 'Customer ID' }, { key: 'customerName', label: 'Customer Name' }, { key: 'phone', label: 'Phone' }, { key: 'createdDate', label: 'Created Date' }, { key: 'totalPurchases', label: 'Orders' }, { key: 'totalSpent', label: 'Total Spent', money: true }
    ])}
  </main>
</body>
</html>`;
}

function styleWorksheet(sheet: ExcelJS.Worksheet) {
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: 'A1', to: `${sheet.getColumn(sheet.columnCount).letter}1` };
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    cell.alignment = { vertical: 'middle' };
  });
  sheet.eachRow((row, rowNumber) => {
    row.eachCell((cell) => {
      cell.border = { top: { style: 'thin', color: { argb: 'FFE5E7EB' } }, left: { style: 'thin', color: { argb: 'FFE5E7EB' } }, bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } }, right: { style: 'thin', color: { argb: 'FFE5E7EB' } } };
      if (rowNumber > 1 && rowNumber % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    });
  });
}

function addSheet(workbook: ExcelJS.Workbook, name: string, columns: Partial<ExcelJS.Column>[], rows: any[]) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns;
  rows.forEach((row) => sheet.addRow(row));
  styleWorksheet(sheet);
  return sheet;
}

export async function exportExcelReport(req: AuthRequest, res: Response) {
  try {
    const data = await buildReportData(req);
    const type = selectedReportType(req);
    const tables = { ...reportTables(data), summary: selectedSummaryRows(data, type) };
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'MediVault';
    workbook.created = new Date();

    for (const section of excelReportSections(type, tables)) {
      addSheet(workbook, section.name, section.columns, section.rows);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${reportFilenamePart(type)}_${filenameRange(data)}.xlsx"`);
    return res.send(Buffer.from(buffer));
  } catch (error: any) {
    console.error('ExportExcelReport error:', error);
    return res.status(500).json({ error: 'Failed to export Excel report.' });
  }
}

function drawPdfHeader(doc: PDFKit.PDFDocument, data: any, title = 'Business Report') {
  doc.rect(50, 40, 495, 90).fillAndStroke('#F8FAFC', '#CBD5E1');
  doc.fillColor('#111827').fontSize(18).font('Helvetica-Bold').text(title.toUpperCase(), 50, 58, { width: 495, align: 'center' });
  doc.fontSize(10).font('Helvetica').fillColor('#475569').text(data.shop.name || 'MediVault', 50, 82, { width: 495, align: 'center' });
  doc.text(`Report Period: ${displayDateOnly(data.range.from)} to ${displayDateOnly(data.range.to)}`, 50, 100, { width: 495, align: 'center' });
  doc.text(`Generated On: ${displayDate(new Date())}`, 50, 116, { width: 495, align: 'center' });
}

function drawPdfFooter(doc: PDFKit.PDFDocument, pageNumber?: number, totalPages?: number) {
  const footerY = doc.page.height - 62;
  const originalBottomMargin = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  try {
    doc.fontSize(8).fillColor('#64748B').text('MediVault Reports', 50, footerY, { lineBreak: false });
    doc.text(`Generated: ${displayDate(new Date())}`, 210, footerY, { width: 200, align: 'center', lineBreak: false });
    if (pageNumber && totalPages) {
      doc.text(`Page ${pageNumber} of ${totalPages}`, 430, footerY, { width: 115, align: 'right', lineBreak: false });
    }
  } finally {
    doc.page.margins.bottom = originalBottomMargin;
  }
}

function drawPdfTableHeader(doc: PDFKit.PDFDocument, y: number, columns: { key: string; label: string; width: number; money?: boolean }[]) {
  const tableWidth = columns.reduce((total, column) => total + column.width, 0);
  doc.rect(50, y, tableWidth, 22).fillAndStroke('#EFEFEF', '#CBD5E1');
  doc.fillColor('#111827').fontSize(8).font('Helvetica-Bold');
  let x = 50;
  for (const column of columns) {
    doc.text(column.label, x + 4, y + 7, { width: column.width - 8, lineBreak: false });
    x += column.width;
  }
}

function pdfCellValue(row: any, column: { key: string; label: string; width: number; money?: boolean }) {
  const value = row[column.key];
  if (column.money) return displayMoney(value);
  if (column.key.toLowerCase().includes('date') && value) return String(value).slice(0, 22);
  return String(value ?? '');
}

function drawPdfTable(doc: PDFKit.PDFDocument, title: string, rows: any[], columns: { key: string; label: string; width: number; money?: boolean }[]) {
  doc.addPage();
  doc.fillColor('#111827').font('Helvetica-Bold').fontSize(14).text(title, 50, 50);
  let y = 78;
  const rowHeight = 22;
  const tableWidth = columns.reduce((total, column) => total + column.width, 0);
  drawPdfTableHeader(doc, y, columns);
  y += rowHeight;
  doc.font('Helvetica').fontSize(7);
  for (const [index, row] of rows.entries()) {
    if (y > 735) {
      doc.addPage();
      doc.fillColor('#111827').font('Helvetica-Bold').fontSize(14).text(`${title} (continued)`, 50, 50);
      y = 78;
      drawPdfTableHeader(doc, y, columns);
      y += rowHeight;
      doc.font('Helvetica').fontSize(7);
    }
    doc.rect(50, y, tableWidth, rowHeight).fillAndStroke(index % 2 === 0 ? '#FFFFFF' : '#F8FAFC', '#CBD5E1');
    let x = 50;
    for (const column of columns) {
      const value = pdfCellValue(row, column);
      doc.fillColor('#111827').font('Helvetica').fontSize(7).text(value.slice(0, Math.max(10, Math.floor(column.width / 4))), x + 4, y + 7, { width: column.width - 8, lineBreak: false });
      x += column.width;
    }
    y += rowHeight;
  }
  if (rows.length === 0) {
    doc.rect(50, y, tableWidth, rowHeight).fillAndStroke('#FFFFFF', '#CBD5E1');
    doc.fillColor('#64748B').font('Helvetica').fontSize(8).text('No data available for this period.', 56, y + 7);
  }
}

function pdfReportSections(type: ExportReportType, tables: ReturnType<typeof reportTables>) {
  const sections = {
    sales: {
      title: 'Sales Report',
      rows: tables.sales,
      columns: [
        { key: 'orderId', label: 'Order', width: 44 },
        { key: 'date', label: 'Date', width: 52 },
        { key: 'customerName', label: 'Customer', width: 48 },
        { key: 'originalAmount', label: 'Original', width: 48, money: true },
        { key: 'productLevelDiscount', label: 'Prod Disc', width: 48, money: true },
        { key: 'productDiscountType', label: 'Prod Type', width: 52 },
        { key: 'orderLevelDiscount', label: 'Order Disc', width: 48, money: true },
        { key: 'orderDiscountTypeDisplay', label: 'Order Type', width: 43 },
        { key: 'totalDiscountAmount', label: 'Total Disc', width: 48, money: true },
        { key: 'totalAmount', label: 'Final', width: 48, money: true },
      ],
    },
    inventory: {
      title: 'Inventory Report',
      rows: tables.inventory,
      columns: [
        { key: 'productId', label: 'Product ID', width: 80 },
        { key: 'sku', label: 'SKU', width: 60 },
        { key: 'productName', label: 'Product', width: 110 },
        { key: 'category', label: 'Category', width: 70 },
        { key: 'currentStock', label: 'Qty', width: 45 },
        { key: 'status', label: 'Status', width: 80 },
      ],
    },
    employees: {
      title: 'Employee Report',
      rows: tables.employees,
      columns: [
        { key: 'employeeId', label: 'Employee ID', width: 80 },
        { key: 'employeeName', label: 'Name', width: 95 },
        { key: 'email', label: 'Email', width: 130 },
        { key: 'status', label: 'Status', width: 60 },
        { key: 'totalSalesGenerated', label: 'Sales', width: 75, money: true },
      ],
    },
    customers: {
      title: 'Customer Report',
      rows: tables.customers,
      columns: [
        { key: 'customerId', label: 'Customer ID', width: 80 },
        { key: 'customerName', label: 'Name', width: 95 },
        { key: 'phone', label: 'Phone', width: 85 },
        { key: 'totalPurchases', label: 'Orders', width: 55 },
        { key: 'totalSpent', label: 'Spent', width: 75, money: true },
        { key: 'createdDate', label: 'Created', width: 95 },
      ],
    },
  };
  if (type === 'complete') return [sections.sales, sections.inventory, sections.employees, sections.customers];
  return [sections[type]];
}

export async function exportPdfReport(req: AuthRequest, res: Response) {
  try {
    const data = await buildReportData(req);
    const type = selectedReportType(req);
    const tables = reportTables(data);
    const doc = new PDFDocument({ size: 'A4', margin: 50, autoFirstPage: true, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => {
      const pdf = Buffer.concat(chunks);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${reportFilenamePart(type)}_${filenameRange(data)}.pdf"`);
      res.send(pdf);
    });

    drawPdfHeader(doc, data, reportTitle(type));
    doc.fillColor('#111827').font('Helvetica-Bold').fontSize(14).text('Executive Summary', 50, 170);
    const summaryCards = selectedSummaryCards(data, type);
    let x = 50;
    let y = 200;
    for (const [index, card] of summaryCards.entries()) {
      doc.rect(x, y, 115, 54).fillAndStroke('#FFFFFF', '#CBD5E1');
      doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(7).text(card[0], x + 8, y + 10, { width: 99 });
      doc.fillColor('#111827').fontSize(13).text(card[1], x + 8, y + 28, { width: 99 });
      x += 125;
      if ((index + 1) % 4 === 0) { x = 50; y += 66; }
    }

    for (const section of pdfReportSections(type, tables)) {
      drawPdfTable(doc, section.title, section.rows, section.columns);
    }

    const pageRange = doc.bufferedPageRange();
    for (let i = pageRange.start; i < pageRange.start + pageRange.count; i += 1) {
      doc.switchToPage(i);
      drawPdfFooter(doc, i + 1, pageRange.count);
    }

    doc.end();
  } catch (error: any) {
    console.error('ExportPdfReport error:', error);
    return res.status(500).json({ error: 'Failed to export PDF report.' });
  }
}

export async function viewHtmlReport(req: AuthRequest, res: Response) {
  try {
    const data = await buildReportData(req);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(createReportHtml(data));
  } catch (error: any) {
    console.error('ViewHtmlReport error:', error);
    return res.status(500).send('<h1>Failed to load report.</h1>');
  }
}
