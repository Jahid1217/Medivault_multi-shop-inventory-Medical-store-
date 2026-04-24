import { Response } from 'express';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

export async function getAuditLogs(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, shop_id, user_id, user_name, action, details, created_at
       FROM audit_logs WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [shopId]
    );

    const logs = result.rows.map((row: any) => ({
      id: row.id,
      shopId: row.shop_id,
      userId: row.user_id,
      userName: row.user_name,
      action: row.action,
      details: row.details,
      createdAt: row.created_at,
    }));

    return res.json(logs);
  } catch (error: any) {
    console.error('GetAuditLogs error:', error);
    return res.status(500).json({ error: 'Failed to fetch audit logs.' });
  }
}
