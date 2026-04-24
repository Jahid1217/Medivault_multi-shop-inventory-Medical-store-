import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';

export async function getEmployees(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, email, name, role, shop_id, salary, created_at
       FROM users WHERE shop_id = $1 ORDER BY created_at DESC`,
      [shopId]
    );

    const employees = result.rows.map((row: any) => ({
      uid: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      shopId: row.shop_id,
      salary: Number(row.salary),
      createdAt: row.created_at,
    }));

    return res.json(employees);
  } catch (error: any) {
    console.error('GetEmployees error:', error);
    return res.status(500).json({ error: 'Failed to fetch employees.' });
  }
}

export async function addEmployee(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { name, email, password, role, salary } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    // Check if email exists
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const result = await query(
      `INSERT INTO users (email, password_hash, name, role, shop_id, salary)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at`,
      [email, passwordHash, name, role || 'employee', shopId, salary || 0]
    );

    // Audit log
    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'ADD_EMPLOYEE', `Added new employee: ${name} (${role || 'employee'})`]
    );

    return res.status(201).json({
      uid: result.rows[0].id,
      email,
      name,
      role: role || 'employee',
      shopId,
      salary: salary || 0,
      createdAt: result.rows[0].created_at,
    });
  } catch (error: any) {
    console.error('AddEmployee error:', error);
    return res.status(500).json({ error: 'Failed to add employee.' });
  }
}

export async function updateEmployee(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const { name, email, password, role, salary } = req.body;

    const existing = await query('SELECT id FROM users WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    if (password) {
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);
      await query(
        `UPDATE users SET name = $1, email = $2, password_hash = $3, role = $4, salary = $5
         WHERE id = $6 AND shop_id = $7`,
        [name, email, passwordHash, role, salary || 0, id, shopId]
      );
    } else {
      await query(
        `UPDATE users SET name = $1, email = $2, role = $3, salary = $4
         WHERE id = $5 AND shop_id = $6`,
        [name, email, role, salary || 0, id, shopId]
      );
    }

    // Audit log
    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'UPDATE_EMPLOYEE', `Updated employee: ${name} (${role})`]
    );

    return res.json({ message: 'Employee updated successfully.' });
  } catch (error: any) {
    console.error('UpdateEmployee error:', error);
    return res.status(500).json({ error: 'Failed to update employee.' });
  }
}

export async function deleteEmployee(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const userId = req.user!.id;

    if (id === userId) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }

    const existing = await query('SELECT name FROM users WHERE id = $1 AND shop_id = $2', [id, shopId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const empName = existing.rows[0].name;
    await query('DELETE FROM users WHERE id = $1 AND shop_id = $2', [id, shopId]);

    // Audit log
    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, userId, req.user!.name, 'DELETE_EMPLOYEE', `Removed employee: ${empName}`]
    );

    return res.json({ message: 'Employee deleted successfully.' });
  } catch (error: any) {
    console.error('DeleteEmployee error:', error);
    return res.status(500).json({ error: 'Failed to delete employee.' });
  }
}
