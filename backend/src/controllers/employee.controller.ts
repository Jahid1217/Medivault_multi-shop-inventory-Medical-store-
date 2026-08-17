import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { query } from '../db/index.js';
import { AuthRequest } from '../types/index.js';
import { deletePrivateFile, readPrivateFile, uploadPrivateFile } from '../lib/storage.js';

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function normalizeRole(role?: string) {
  return role === 'employee' ? 'employee' : 'employee';
}

function mapEmployee(row: any, includeSensitive = false) {
  const employee: any = {
    uid: row.id,
    employeeId: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    shopId: row.shop_id,
    phone: row.phone,
    address: row.address,
    status: row.status || 'active',
    salary: Number(row.salary || 0),
    profilePicture: row.profile_picture_key
      ? {
          key: row.profile_picture_key,
          name: row.profile_picture_name,
          contentType: row.profile_picture_type,
          size: row.profile_picture_size,
        }
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includeSensitive) {
    employee.nidNumber = row.nid_number;
    employee.nidDocument = row.nid_document_key
      ? {
          key: row.nid_document_key,
          name: row.nid_document_name,
          contentType: row.nid_document_type,
          size: row.nid_document_size,
        }
      : null;
  }

  return employee;
}

function validateNid(nidNumber?: string) {
  if (!nidNumber) return;
  if (!/^\d{8,20}$/.test(nidNumber.trim())) {
    throw new Error('NID number must contain 8 to 20 digits.');
  }
}

async function deleteProfilePictureIfUnreferenced(key?: string | null) {
  if (!key) return;
  const references = await query('SELECT COUNT(*) as count FROM users WHERE profile_picture_key = $1', [key]);
  if (Number(references.rows[0]?.count || 0) === 0) {
    await deletePrivateFile(key);
  }
}

async function deleteNidDocumentIfUnreferenced(key?: string | null) {
  if (!key) return;
  const references = await query('SELECT COUNT(*) as count FROM users WHERE nid_document_key = $1', [key]);
  if (Number(references.rows[0]?.count || 0) === 0) {
    await deletePrivateFile(key);
  }
}

async function buildFileUpdates(body: any, employeeId: string, existing?: any) {
  const updates: Record<string, any> = {};
  const oldKeys: string[] = [];

  if (body.profilePicture?.dataUrl) {
    const uploaded = await uploadPrivateFile({
      dataUrl: body.profilePicture.dataUrl,
      originalName: body.profilePicture.name || 'profile-picture',
      purpose: 'profile-picture',
      keyPrefix: `employees/${employeeId}/profile`,
    });
    updates.profile_picture_key = uploaded.key;
    updates.profile_picture_name = uploaded.originalName;
    updates.profile_picture_type = uploaded.contentType;
    updates.profile_picture_size = uploaded.size;
    if (existing?.profile_picture_key) oldKeys.push(existing.profile_picture_key);
  }

  if (body.nidDocument?.dataUrl) {
    const uploaded = await uploadPrivateFile({
      dataUrl: body.nidDocument.dataUrl,
      originalName: body.nidDocument.name || 'nid-document',
      purpose: 'nid-document',
      keyPrefix: `employees/${employeeId}/nid`,
    });
    updates.nid_document_key = uploaded.key;
    updates.nid_document_name = uploaded.originalName;
    updates.nid_document_type = uploaded.contentType;
    updates.nid_document_size = uploaded.size;
    if (existing?.nid_document_key) oldKeys.push(existing.nid_document_key);
  }

  return { updates, oldKeys };
}

export async function getEmployees(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const result = await query(
      `SELECT id, email, name, role, shop_id, phone, address, status, salary,
              profile_picture_key, profile_picture_name, profile_picture_type, profile_picture_size,
              created_at, updated_at
       FROM users WHERE shop_id = $1 AND role = 'employee' ORDER BY created_at DESC`,
      [shopId]
    );

    return res.json(result.rows.map((row: any) => mapEmployee(row)));
  } catch (error: any) {
    console.error('GetEmployees error:', error);
    return res.status(500).json({ error: 'Failed to fetch employees.' });
  }
}

export async function getEmployee(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const result = await query(
      `SELECT id, email, name, role, shop_id, phone, address, status, salary, nid_number,
              profile_picture_key, profile_picture_name, profile_picture_type, profile_picture_size,
              nid_document_key, nid_document_name, nid_document_type, nid_document_size,
              created_at, updated_at
       FROM users WHERE id = $1 AND shop_id = $2 AND role = 'employee'`,
      [id, shopId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    return res.json(mapEmployee(result.rows[0], true));
  } catch (error: any) {
    console.error('GetEmployee error:', error);
    return res.status(500).json({ error: 'Failed to fetch employee details.' });
  }
}

export async function addEmployee(req: AuthRequest, res: Response) {
  let uploadedKeys: string[] = [];
  try {
    const shopId = req.user!.shop_id;
    const { name, email, password, phone, address, status, nidNumber, salary } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }
    validateNid(nidNumber);

    const normalizedEmail = normalizeEmail(email);
    const existing = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const employeeId = randomUUID();
    const { updates } = await buildFileUpdates(req.body, employeeId);
    uploadedKeys = [updates.profile_picture_key, updates.nid_document_key].filter(Boolean);
    const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));

    const result = await query(
      `INSERT INTO users (
        id, email, password_hash, name, role, shop_id, phone, address, status, nid_number, salary,
        profile_picture_key, profile_picture_name, profile_picture_type, profile_picture_size,
        nid_document_key, nid_document_name, nid_document_type, nid_document_size, updated_at
      )
       VALUES ($1, $2, $3, $4, 'employee', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW())
       RETURNING id, email, name, role, shop_id, phone, address, status, salary,
                 profile_picture_key, profile_picture_name, profile_picture_type, profile_picture_size,
                 created_at, updated_at`,
      [
        employeeId, normalizedEmail, passwordHash, name, shopId, phone || null, address || null, status || 'active',
        nidNumber || null, salary || 0, updates.profile_picture_key || null, updates.profile_picture_name || null,
        updates.profile_picture_type || null, updates.profile_picture_size || null, updates.nid_document_key || null,
        updates.nid_document_name || null, updates.nid_document_type || null, updates.nid_document_size || null,
      ]
    );

    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'ADD_EMPLOYEE', `Added employee: ${name}`]
    );

    return res.status(201).json(mapEmployee(result.rows[0]));
  } catch (error: any) {
    await Promise.all(uploadedKeys.map((key) => deletePrivateFile(key)));
    console.error('AddEmployee error:', error);
    if (error?.code === '23505' || String(error?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    return res.status(400).json({ error: error.message || 'Failed to add employee.' });
  }
}

export async function updateEmployee(req: AuthRequest, res: Response) {
  let uploadedKeys: string[] = [];
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const { name, email, password, phone, address, status, nidNumber, salary } = req.body;

    const existing = await query(
      `SELECT id, role, profile_picture_key, nid_document_key FROM users
       WHERE id = $1 AND shop_id = $2 AND role = 'employee'`,
      [id, shopId]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found.' });
    }
    validateNid(nidNumber);

    const normalizedEmail = normalizeEmail(email);
    const duplicate = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2', [normalizedEmail, id]);
    if (duplicate.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const { updates, oldKeys } = await buildFileUpdates(req.body, id, existing.rows[0]);
    uploadedKeys = [updates.profile_picture_key, updates.nid_document_key].filter(Boolean);

    if (password) {
      const passwordHash = await bcrypt.hash(password, await bcrypt.genSalt(10));
      await query(
        `UPDATE users SET name = $1, email = $2, password_hash = $3, role = 'employee', salary = $4,
         phone = $5, address = $6, status = $7, nid_number = $8,
         profile_picture_key = COALESCE($9, profile_picture_key),
         profile_picture_name = COALESCE($10, profile_picture_name),
         profile_picture_type = COALESCE($11, profile_picture_type),
         profile_picture_size = COALESCE($12, profile_picture_size),
         nid_document_key = COALESCE($13, nid_document_key),
         nid_document_name = COALESCE($14, nid_document_name),
         nid_document_type = COALESCE($15, nid_document_type),
         nid_document_size = COALESCE($16, nid_document_size),
         updated_at = NOW()
         WHERE id = $17 AND shop_id = $18 AND role = 'employee'`,
        [name, normalizedEmail, passwordHash, salary || 0, phone || null, address || null, status || 'active', nidNumber || null,
          updates.profile_picture_key || null, updates.profile_picture_name || null, updates.profile_picture_type || null,
          updates.profile_picture_size || null, updates.nid_document_key || null, updates.nid_document_name || null,
          updates.nid_document_type || null, updates.nid_document_size || null, id, shopId]
      );
    } else {
      await query(
        `UPDATE users SET name = $1, email = $2, role = 'employee', salary = $3,
         phone = $4, address = $5, status = $6, nid_number = $7,
         profile_picture_key = COALESCE($8, profile_picture_key),
         profile_picture_name = COALESCE($9, profile_picture_name),
         profile_picture_type = COALESCE($10, profile_picture_type),
         profile_picture_size = COALESCE($11, profile_picture_size),
         nid_document_key = COALESCE($12, nid_document_key),
         nid_document_name = COALESCE($13, nid_document_name),
         nid_document_type = COALESCE($14, nid_document_type),
         nid_document_size = COALESCE($15, nid_document_size),
         updated_at = NOW()
         WHERE id = $16 AND shop_id = $17 AND role = 'employee'`,
        [name, normalizedEmail, salary || 0, phone || null, address || null, status || 'active', nidNumber || null,
          updates.profile_picture_key || null, updates.profile_picture_name || null, updates.profile_picture_type || null,
          updates.profile_picture_size || null, updates.nid_document_key || null, updates.nid_document_name || null,
          updates.nid_document_type || null, updates.nid_document_size || null, id, shopId]
      );
    }

    await Promise.all(oldKeys.map(async (key) => {
      if (key.includes('/nid/')) {
        await deleteNidDocumentIfUnreferenced(key);
      } else {
        await deleteProfilePictureIfUnreferenced(key);
      }
    }));
    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'UPDATE_EMPLOYEE', `Updated employee: ${name}`]
    );

    return res.json({ message: 'Employee updated successfully.' });
  } catch (error: any) {
    await Promise.all(uploadedKeys.map((key) => deletePrivateFile(key)));
    console.error('UpdateEmployee error:', error);
    if (error?.code === '23505' || String(error?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    return res.status(400).json({ error: error.message || 'Failed to update employee.' });
  }
}

export async function deleteEmployee(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;

    const existing = await query(
      `SELECT name, profile_picture_key, nid_document_key FROM users
       WHERE id = $1 AND shop_id = $2 AND role = 'employee'`,
      [id, shopId]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const empName = existing.rows[0].name;
    await query('DELETE FROM users WHERE id = $1 AND shop_id = $2 AND role = $3', [id, shopId, 'employee']);
    await Promise.all([
      deleteProfilePictureIfUnreferenced(existing.rows[0].profile_picture_key),
      deleteNidDocumentIfUnreferenced(existing.rows[0].nid_document_key),
    ]);

    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [shopId, req.user!.id, req.user!.name, 'DELETE_EMPLOYEE', `Removed employee: ${empName}`]
    );

    return res.json({ message: 'Employee deleted successfully.' });
  } catch (error: any) {
    console.error('DeleteEmployee error:', error);
    return res.status(500).json({ error: 'Failed to delete employee.' });
  }
}

export async function downloadEmployeeDocument(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const result = await query(
      `SELECT nid_document_key, nid_document_name, nid_document_type
       FROM users WHERE id = $1 AND shop_id = $2 AND role = 'employee'`,
      [id, shopId]
    );
    if (result.rows.length === 0 || !result.rows[0].nid_document_key) {
      return res.status(404).json({ error: 'NID document not found.' });
    }

    const file = await readPrivateFile(result.rows[0].nid_document_key);
    if (!file) {
      return res.status(404).json({ error: 'NID document not found.' });
    }

    res.setHeader('Content-Type', result.rows[0].nid_document_type || 'application/octet-stream');
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Disposition', `${disposition}; filename="${result.rows[0].nid_document_name || 'nid-document'}"`);
    return res.send(file);
  } catch (error: any) {
    console.error('DownloadEmployeeDocument error:', error);
    return res.status(500).json({ error: 'Failed to download employee document.' });
  }
}

export async function viewEmployeeProfilePicture(req: AuthRequest, res: Response) {
  try {
    const shopId = req.user!.shop_id;
    const { id } = req.params;
    const result = await query(
      `SELECT profile_picture_key, profile_picture_type
       FROM users WHERE id = $1 AND shop_id = $2 AND role = 'employee'`,
      [id, shopId]
    );
    if (result.rows.length === 0 || !result.rows[0].profile_picture_key) {
      return res.status(404).json({ error: 'Profile picture not found.' });
    }

    const file = await readPrivateFile(result.rows[0].profile_picture_key);
    if (!file) {
      return res.status(404).json({ error: 'Profile picture not found.' });
    }

    res.setHeader('Content-Type', result.rows[0].profile_picture_type || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(file);
  } catch (error: any) {
    console.error('ViewEmployeeProfilePicture error:', error);
    return res.status(500).json({ error: 'Failed to load profile picture.' });
  }
}
