import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';
import { getDeliverySummary } from './delivery.controller.js';

const expiryWarningDays = Number(process.env.EXPIRY_WARNING_DAYS || 30);

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function medicineStatus(row: any) {
  const quantity = Number(row.quantity || 0);
  const reorderLevel = Number(row.reorder_level || 0);
  const expiryDate = new Date(row.expiry_date);
  const today = new Date(new Date().toDateString());
  const warningDate = addDays(today, expiryWarningDays);

  if (expiryDate < today) return 'expired';
  if (quantity === 0) return 'out_of_stock';
  if (expiryDate <= warningDate) return 'expiring_soon';
  if (quantity <= reorderLevel) return 'low_stock';
  return 'in_stock';
}

export async function getDashboardStats(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;

    const medicinesResult = await query(
      `SELECT id, name, category, quantity, purchase_price, expiry_date, reorder_level
       FROM medicines WHERE shop_id = $1`,
      [shopId]
    );

    const medicines = medicinesResult.rows;
    const statusCounts = medicines.reduce((counts: any, row: any) => {
      const status = medicineStatus(row);
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, {});

    const stockValueResult = await query(
      'SELECT COALESCE(SUM(CASE WHEN expiry_date >= CURRENT_DATE THEN purchase_price * quantity ELSE 0 END), 0) as total_purchase_cost FROM medicines WHERE shop_id = $1',
      [shopId]
    );

    const monthlyResult = await query(
      `SELECT COALESCE(SUM(total), 0) as monthly_sales, COALESCE(SUM(profit), 0) as monthly_profit
       FROM sales WHERE shop_id = $1
       AND created_at >= date_trunc('month', CURRENT_DATE)
       AND created_at < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'`,
      [shopId]
    );

    const lifetimeResult = await query(
      'SELECT COALESCE(SUM(total_cost), 0) as total FROM purchase_records WHERE shop_id = $1',
      [shopId]
    );

    const customerResult = await query('SELECT COUNT(*) as total FROM customers WHERE shop_id = $1', [shopId]);
    const employeeResult = await query("SELECT COUNT(*) as total FROM users WHERE shop_id = $1 AND role = 'employee' AND status = 'active'", [shopId]);

    const recentSalesResult = await query(
      `SELECT s.id, s.total, s.profit, s.created_at, s.customer_name, s.employee_name,
              (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) as item_count
       FROM sales s WHERE s.shop_id = $1 ORDER BY s.created_at DESC LIMIT 10`,
      [shopId]
    );

    const topMedsResult = await query(
      `SELECT id, name, category, quantity FROM medicines
       WHERE shop_id = $1 AND quantity > 0 AND expiry_date >= CURRENT_DATE ORDER BY quantity DESC LIMIT 5`,
      [shopId]
    );

    const inventoryAlerts = medicines
      .map((row: any) => ({ id: row.id, name: row.name, category: row.category, quantity: Number(row.quantity), reorderLevel: Number(row.reorder_level || 0), expiryDate: row.expiry_date, status: medicineStatus(row) }))
      .filter((item: any) => item.status !== 'in_stock')
      .slice(0, 8);

    const deliverySummary = await getDeliverySummary(shopId);

    return res.json({
      stats: {
        totalMedicines: medicines.length,
        lowStock: Number(statusCounts.low_stock || 0),
        outOfStock: Number(statusCounts.out_of_stock || 0),
        expired: Number(statusCounts.expired || 0),
        expiringSoon: Number(statusCounts.expiring_soon || 0),
        todayDeliveries: deliverySummary.today,
        upcomingDeliveries: deliverySummary.upcoming,
        overdueDeliveries: deliverySummary.overdue,
        deliveryStockShortages: deliverySummary.shortages,
        totalCustomers: Number(customerResult.rows[0].total || 0),
        activeEmployees: Number(employeeResult.rows[0].total || 0),
        monthlySales: Number(monthlyResult.rows[0].monthly_sales),
        monthlyProfit: Number(monthlyResult.rows[0].monthly_profit),
        totalPurchaseCost: Number(stockValueResult.rows[0].total_purchase_cost),
        totalLifetimePurchase: Number(lifetimeResult.rows[0].total),
        expiryWarningDays,
      },
      inventoryAlerts,
      upcomingDeliveries: deliverySummary.deliveries.slice(0, 8),
      deliveryStockProblems: deliverySummary.deliveries.filter((delivery: any) => ['unavailable', 'insufficient', 'future_shortage'].includes(delivery.stockStatus)).slice(0, 8),
      recentSales: recentSalesResult.rows.map((row: any) => ({
        id: row.id,
        total: Number(row.total),
        profit: Number(row.profit),
        createdAt: row.created_at,
        customerName: row.customer_name,
        employeeName: row.employee_name,
        itemCount: Number(row.item_count),
      })),
      topMedicines: topMedsResult.rows.map((row: any) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        quantity: row.quantity,
      })),
    });
  } catch (error: any) {
    console.error('GetDashboardStats error:', error);
    return res.status(500).json({ error: 'Failed to fetch dashboard stats.' });
  }
}
