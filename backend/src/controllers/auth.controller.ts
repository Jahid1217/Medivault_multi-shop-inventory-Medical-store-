// ============================================================
// Auth Controller — Registration, Login, Profile Management
// ============================================================
// Handles:
//   - Shop + admin account creation (register)
//   - JWT-based login
//   - Profile retrieval (/me endpoint)
//   - Profile updates (name, profile picture)
//   - Password changes
//   - Profile picture upload/download via MinIO
// ============================================================

import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/index.js';
import { generateToken } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';
import { deletePrivateFile, readPrivateFile, uploadPrivateFile } from '../lib/storage.js';

/** Normalizes email to lowercase and trims whitespace for consistent lookups */
function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Transforms a DB user row into the safe API response shape (no password_hash) */
function userResponse(user: any) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    shopId: user.shop_id,
    salary: Number(user.salary || 0),
    phone: user.phone,
    address: user.address,
    status: user.status,
    profilePictureKey: user.profile_picture_key,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}

/** Transforms a shop row into the frontend response shape. */
function shopResponse(shop: any) {
  if (!shop) return null;
  return {
    id: shop.id,
    name: shop.name,
    ownerId: shop.owner_id,
    address: shop.address,
    taxPercentage: Number(shop.tax_percentage || 0),
    createdAt: shop.created_at,
  };
}

/**
 * Cleans up orphaned profile pictures from MinIO.
 * Only deletes if no other user references the same file key.
 */
async function deleteProfilePictureIfUnreferenced(key?: string | null) {
  if (!key) return;
  const references = await query('SELECT COUNT(*) as count FROM users WHERE profile_picture_key = $1', [key]);
  if (Number(references.rows[0]?.count || 0) === 0) {
    await deletePrivateFile(key);
  }
}

/**
 * POST /register — Creates a new shop and admin account.
 * Flow: validate → check duplicate email → hash password → create shop → create user → link owner → return JWT
 */
export async function register(req: AuthRequest, res: Response) {
  try {
    const { name, email, password, shopName } = req.body;

    if (!name || !email || !password || !shopName) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const normalizedEmail = normalizeEmail(email);
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    // Check if email already exists (case-insensitive)
    const existingUser = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [normalizedEmail]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
    }

    // Hash password with bcrypt (salt rounds = 10)
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create the pharmacy shop
    const shopResult = await query(
      'INSERT INTO shops (name, created_at) VALUES ($1, NOW()) RETURNING id',
      [shopName]
    );
    const shopId = shopResult.rows[0].id;

    // Create the admin user (first user of the shop is always admin)
    const userResult = await query(
      `INSERT INTO users (email, password_hash, name, role, shop_id, salary, created_at)
       VALUES ($1, $2, $3, 'admin', $4, 0, NOW()) RETURNING id, email, name, role, shop_id, salary, created_at`,
      [normalizedEmail, passwordHash, name, shopId]
    );
    const user = userResult.rows[0];

    // Link the shop owner
    await query('UPDATE shops SET owner_id = $1 WHERE id = $2', [user.id, shopId]);

    // Generate token
    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
      shop_id: user.shop_id,
      name: user.name,
    });

    // Get shop data
    const shopData = await query('SELECT * FROM shops WHERE id = $1', [shopId]);

    return res.status(201).json({
      token,
      user: {
        ...userResponse(user),
      },
      shop: shopResponse(shopData.rows[0]),
    });
  } catch (error: any) {
    console.error('Register error:', error);
    if (error?.code === '23505' || String(error?.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
    }
    return res.status(500).json({ error: 'Failed to register.' });
  }
}

export async function login(req: AuthRequest, res: Response) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = normalizeEmail(email);

    // Find user
    const result = await query(
      'SELECT id, email, password_hash, name, role, shop_id, salary, phone, address, status, profile_picture_key, created_at, updated_at FROM users WHERE LOWER(email) = LOWER($1)',
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = result.rows[0];

    // Check password
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Generate token
    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
      shop_id: user.shop_id,
      name: user.name,
    });

    // Get shop data
    const shopData = await query('SELECT * FROM shops WHERE id = $1', [user.shop_id]);

    return res.json({
      token,
      user: {
        ...userResponse(user),
      },
      shop: shopResponse(shopData.rows[0]),
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Failed to login.' });
  }
}

export async function getMe(req: AuthRequest, res: Response) {
  try {
    const userId = req.user!.id;

    const userResult = await query(
      'SELECT id, email, name, role, shop_id, salary, phone, address, status, profile_picture_key, created_at, updated_at FROM users WHERE id = $1',
      [userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const user = userResult.rows[0];
    const shopResult = await query('SELECT * FROM shops WHERE id = $1', [user.shop_id]);

    return res.json({
      user: {
        ...userResponse(user),
      },
      shop: shopResponse(shopResult.rows[0]),
    });
  } catch (error: any) {
    console.error('GetMe error:', error);
    return res.status(500).json({ error: 'Failed to fetch profile.' });
  }
}

export async function updateShopTax(req: AuthRequest, res: Response) {
  try {
    const rawTax = req.body.taxPercentage === '' || req.body.taxPercentage === null || req.body.taxPercentage === undefined
      ? 0
      : Number(req.body.taxPercentage);

    if (!Number.isFinite(rawTax) || rawTax < 0 || rawTax > 100) {
      return res.status(400).json({ error: 'Tax must be a percentage between 0 and 100.' });
    }

    const taxPercentage = Math.round(rawTax * 100) / 100;
    const result = await query(
      `UPDATE shops SET tax_percentage = $1 WHERE id = $2
       RETURNING id, name, owner_id, address, tax_percentage, created_at`,
      [taxPercentage, req.user!.shop_id]
    );

    await query(
      `INSERT INTO audit_logs (shop_id, user_id, user_name, action, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [req.user!.shop_id, req.user!.id, req.user!.name, 'UPDATE_TAX', `Updated order tax to ${taxPercentage}%`]
    );

    return res.json({ shop: shopResponse(result.rows[0]) });
  } catch (error: any) {
    console.error('UpdateShopTax error:', error);
    return res.status(500).json({ error: 'Failed to update tax.' });
  }
}

export async function updateProfile(req: AuthRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Name is required.' });
    }

    await query('UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2', [name, userId]);

    return res.json({ message: 'Profile updated successfully.' });
  } catch (error: any) {
    console.error('UpdateProfile error:', error);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
}

export async function updateProfilePicture(req: AuthRequest, res: Response) {
  let uploadedKey: string | null = null;
  try {
    const userId = req.user!.id;
    const existing = await query(
      'SELECT profile_picture_key FROM users WHERE id = $1 AND shop_id = $2',
      [userId, req.user!.shop_id]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (!req.body?.profilePicture?.dataUrl) {
      return res.status(400).json({ error: 'Choose a JPG or PNG profile picture to upload.' });
    }

    const uploaded = await uploadPrivateFile({
      dataUrl: req.body.profilePicture.dataUrl,
      originalName: req.body.profilePicture.name || 'profile-picture',
      purpose: 'profile-picture',
      keyPrefix: `users/${userId}/profile`,
    });
    uploadedKey = uploaded.key;

    await query(
      `UPDATE users
       SET profile_picture_key = $1, profile_picture_name = $2, profile_picture_type = $3,
           profile_picture_size = $4, updated_at = NOW()
       WHERE id = $5 AND shop_id = $6`,
      [uploaded.key, uploaded.originalName, uploaded.contentType, uploaded.size, userId, req.user!.shop_id]
    );

    await deleteProfilePictureIfUnreferenced(existing.rows[0].profile_picture_key);

    return res.json({ message: 'Profile picture updated successfully.', profilePictureKey: uploaded.key });
  } catch (error: any) {
    if (uploadedKey) await deletePrivateFile(uploadedKey);
    console.error('UpdateProfilePicture error:', error);
    return res.status(400).json({ error: error.message || 'Failed to update profile picture.' });
  }
}

export async function viewProfilePicture(req: AuthRequest, res: Response) {
  try {
    const result = await query(
      'SELECT profile_picture_key, profile_picture_type FROM users WHERE id = $1 AND shop_id = $2',
      [req.user!.id, req.user!.shop_id]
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
    console.error('ViewProfilePicture error:', error);
    return res.status(500).json({ error: 'Failed to load profile picture.' });
  }
}

export async function changePassword(req: AuthRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'Current password, new password, and confirmation are required.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New password and confirmation do not match.' });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ error: 'New password must be different from your current password.' });
    }

    const result = await query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const validPassword = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
    if (!validPassword) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, userId]);

    return res.json({ message: 'Password changed successfully.' });
  } catch (error: any) {
    console.error('ChangePassword error:', error);
    return res.status(500).json({ error: 'Failed to change password.' });
  }
}
