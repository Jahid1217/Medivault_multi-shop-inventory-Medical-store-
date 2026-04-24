import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

export async function getDashboardStats(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;

    // Total medicines (in stock)
    const medResult = await query(
      'SELECT COUNT(*) as total, COALESCE(SUM(CASE WHEN quantity <= 10 AND quantity > 0 THEN 1 ELSE 0 END), 0) as low_stock FROM medicines WHERE shop_id = $1 AND quantity > 0',
      [shopId]
    );

    // Expired and expiring soon
    const expiryResult = await query(
      `SELECT 
        COALESCE(SUM(CASE WHEN expiry_date < CURRENT_DATE AND quantity > 0 THEN 1 ELSE 0 END), 0) as expired,
        COALESCE(SUM(CASE WHEN expiry_date >= CURRENT_DATE AND expiry_date <= CURRENT_DATE + INTERVAL '15 days' AND quantity > 0 THEN 1 ELSE 0 END), 0) as expiring_soon
       FROM medicines WHERE shop_id = $1`,
      [shopId]
    );

    // Current stock value (purchase price * quantity)
    const stockValueResult = await query(
      'SELECT COALESCE(SUM(purchase_price * quantity), 0) as total_purchase_cost FROM medicines WHERE shop_id = $1',
      [shopId]
    );

    // Monthly sales
    const monthlyResult = await query(
      `SELECT COALESCE(SUM(total), 0) as monthly_sales, COALESCE(SUM(profit), 0) as monthly_profit
       FROM sales WHERE shop_id = $1
       AND created_at >= date_trunc('month', CURRENT_DATE)
       AND created_at < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'`,
      [shopId]
    );

    // Lifetime purchase cost
    const lifetimeResult = await query(
      'SELECT COALESCE(SUM(total_cost), 0) as total FROM purchase_records WHERE shop_id = $1',
      [shopId]
    );

    // Recent sales (last 10)
    const recentSalesResult = await query(
      `SELECT s.id, s.total, s.profit, s.created_at, s.customer_name, s.employee_name,
              (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) as item_count
       FROM sales s WHERE s.shop_id = $1 ORDER BY s.created_at DESC LIMIT 10`,
      [shopId]
    );

    // Top 5 medicines by quantity
    const topMedsResult = await query(
      `SELECT id, name, category, quantity FROM medicines
       WHERE shop_id = $1 AND quantity > 0 ORDER BY quantity DESC LIMIT 5`,
      [shopId]
    );

    return res.json({
      stats: {
        totalMedicines: Number(medResult.rows[0].total),
        lowStock: Number(medResult.rows[0].low_stock),
        expired: Number(expiryResult.rows[0].expired),
        expiringSoon: Number(expiryResult.rows[0].expiring_soon),
        monthlySales: Number(monthlyResult.rows[0].monthly_sales),
        monthlyProfit: Number(monthlyResult.rows[0].monthly_profit),
        totalPurchaseCost: Number(stockValueResult.rows[0].total_purchase_cost),
        totalLifetimePurchase: Number(lifetimeResult.rows[0].total),
      },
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
