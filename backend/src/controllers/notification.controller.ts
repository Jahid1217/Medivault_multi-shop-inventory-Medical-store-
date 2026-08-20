import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';
import { getDeliverySummary } from './delivery.controller.js';

const expiryWarningDays = Number(process.env.EXPIRY_WARNING_DAYS || 30);

function dateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function mapNotification(row: any) {
  return {
    id: row.id,
    shopId: row.shop_id,
    userId: row.user_id,
    title: row.title,
    message: row.message,
    type: row.type,
    category: row.category,
    relatedEntityType: row.related_entity_type,
    relatedEntityId: row.related_entity_id,
    linkPath: row.link_path,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

function setNotificationCacheHeaders(res: Response) {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'Surrogate-Control': 'no-store',
  });
}

async function createNotificationIfMissing(input: {
  shopId: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  category?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  linkPath?: string;
  dedupKey: string;
}) {
  await query(
    `INSERT INTO notifications (
      shop_id, user_id, title, message, type, category,
      related_entity_type, related_entity_id, link_path, dedup_key
    )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (user_id, dedup_key) DO NOTHING`,
    [
      input.shopId,
      input.userId,
      input.title,
      input.message,
      input.type,
      input.category || null,
      input.relatedEntityType || null,
      input.relatedEntityId || null,
      input.linkPath || null,
      input.dedupKey,
    ]
  );
}

async function syncInventoryNotifications(shopId: string, userId: string) {
  const today = dateOnly(new Date());
  const warningDate = dateOnly(addDays(new Date(), expiryWarningDays));
  const result = await query(
    `SELECT id, name, strength, quantity, reorder_level, expiry_date
     FROM medicines
     WHERE shop_id = $1
       AND (
         quantity <= 0
         OR quantity <= reorder_level
         OR expiry_date < $2
         OR expiry_date <= $3
       )
     ORDER BY expiry_date ASC, quantity ASC
     LIMIT 100`,
    [shopId, today, warningDate]
  );

  for (const medicine of result.rows) {
    const name = [medicine.name, medicine.strength].filter(Boolean).join(' ');
    const quantity = Number(medicine.quantity || 0);
    const reorderLevel = Number(medicine.reorder_level || 0);
    const expiryDate = String(medicine.expiry_date).slice(0, 10);

    if (quantity <= 0) {
      await createNotificationIfMissing({
        shopId,
        userId,
        title: 'Out of Stock',
        message: `${name} is out of stock.`,
        type: 'out_of_stock',
        category: 'inventory',
        relatedEntityType: 'medicine',
        relatedEntityId: medicine.id,
        linkPath: '/inventory?status=out_of_stock',
        dedupKey: `medicine:${medicine.id}:out_of_stock`,
      });
    } else if (quantity <= reorderLevel) {
      await createNotificationIfMissing({
        shopId,
        userId,
        title: 'Low Stock',
        message: `${name} is at or below its reorder level.`,
        type: 'low_stock',
        category: 'inventory',
        relatedEntityType: 'medicine',
        relatedEntityId: medicine.id,
        linkPath: '/inventory?status=low_stock',
        dedupKey: `medicine:${medicine.id}:low_stock`,
      });
    }

    if (expiryDate < today) {
      await createNotificationIfMissing({
        shopId,
        userId,
        title: 'Medicine Expired',
        message: `${name} expired on ${expiryDate}.`,
        type: 'expired',
        category: 'inventory',
        relatedEntityType: 'medicine',
        relatedEntityId: medicine.id,
        linkPath: '/inventory?status=expired',
        dedupKey: `medicine:${medicine.id}:expired`,
      });
    } else if (expiryDate <= warningDate) {
      await createNotificationIfMissing({
        shopId,
        userId,
        title: 'Medicine Expiring Soon',
        message: `${name} expires on ${expiryDate}.`,
        type: 'expiring_soon',
        category: 'inventory',
        relatedEntityType: 'medicine',
        relatedEntityId: medicine.id,
        linkPath: '/inventory?status=expiring_soon',
        dedupKey: `medicine:${medicine.id}:expiring_soon:${expiryDate}`,
      });
    }
  }
}

async function syncDeliveryNotifications(shopId: string, userId: string) {
  const summary = await getDeliverySummary(shopId);
  for (const delivery of summary.deliveries.slice(0, 100)) {
    if (delivery.timingStatus === 'due_today' || delivery.timingStatus === 'overdue') {
      await createNotificationIfMissing({
        shopId,
        userId,
        title: delivery.timingStatus === 'overdue' ? 'Delivery Overdue' : 'Delivery Due Today',
        message: `${delivery.customerName}'s ${delivery.medicineName} delivery is ${delivery.timingStatus === 'overdue' ? 'overdue' : 'due today'}.`,
        type: delivery.timingStatus,
        category: 'delivery',
        relatedEntityType: 'delivery',
        relatedEntityId: delivery.id,
        linkPath: '/deliveries',
        dedupKey: `delivery:${delivery.id}:${delivery.timingStatus}`,
      });
    }

    if (['unavailable', 'insufficient', 'future_shortage'].includes(delivery.stockStatus)) {
      await createNotificationIfMissing({
        shopId,
        userId,
        title: 'Delivery Stock Shortage',
        message: `${delivery.customerName} needs ${delivery.requiredQuantity} ${delivery.medicineName}; ${delivery.availableQuantity} available.`,
        type: 'delivery_shortage',
        category: 'delivery',
        relatedEntityType: 'delivery',
        relatedEntityId: delivery.id,
        linkPath: '/deliveries',
        dedupKey: `delivery:${delivery.id}:stock:${delivery.stockStatus}`,
      });
    }
  }
}

async function syncPharmacyNotifications(shopId: string, userId: string) {
  await syncInventoryNotifications(shopId, userId);
  await syncDeliveryNotifications(shopId, userId);
}

export async function getNotifications(req: AuthRequest, res: Response) {
  try {
    setNotificationCacheHeaders(res);
    const shopId = req.user!.shop_id;
    const userId = req.user!.id;
    await syncPharmacyNotifications(shopId, userId);

    const result = await query(
      `SELECT id, shop_id, user_id, title, message, type, category,
              related_entity_type, related_entity_id, link_path, read_at, created_at
       FROM notifications
       WHERE shop_id = $1 AND user_id = $2
       ORDER BY created_at DESC
       LIMIT 50`,
      [shopId, userId]
    );
    const unread = await query(
      'SELECT COUNT(*) as count FROM notifications WHERE shop_id = $1 AND user_id = $2 AND read_at IS NULL',
      [shopId, userId]
    );

    return res.json({
      notifications: result.rows.map(mapNotification),
      unreadCount: Number(unread.rows[0]?.count || 0),
    });
  } catch (error: any) {
    console.error('GetNotifications error:', error);
    return res.status(500).json({ error: 'Failed to load notifications.' });
  }
}

export async function markNotificationRead(req: AuthRequest, res: Response) {
  try {
    setNotificationCacheHeaders(res);
    await query(
      `UPDATE notifications SET read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND shop_id = $2 AND user_id = $3`,
      [req.params.id, req.user!.shop_id, req.user!.id]
    );
    return res.json({ message: 'Notification marked as read.' });
  } catch (error: any) {
    console.error('MarkNotificationRead error:', error);
    return res.status(500).json({ error: 'Failed to update notification.' });
  }
}

export async function markAllNotificationsRead(req: AuthRequest, res: Response) {
  try {
    setNotificationCacheHeaders(res);
    await query(
      `UPDATE notifications SET read_at = COALESCE(read_at, NOW())
       WHERE shop_id = $1 AND user_id = $2 AND read_at IS NULL`,
      [req.user!.shop_id, req.user!.id]
    );
    return res.json({ message: 'All notifications marked as read.' });
  } catch (error: any) {
    console.error('MarkAllNotificationsRead error:', error);
    return res.status(500).json({ error: 'Failed to update notifications.' });
  }
}
