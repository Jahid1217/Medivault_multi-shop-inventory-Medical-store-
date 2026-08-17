import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/index.js';
import { generateToken } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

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

    // Check if email already exists
    const existingUser = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [normalizedEmail]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create shop
    const shopResult = await query(
      'INSERT INTO shops (name, created_at) VALUES ($1, NOW()) RETURNING id',
      [shopName]
    );
    const shopId = shopResult.rows[0].id;

    // Create user
    const userResult = await query(
      `INSERT INTO users (email, password_hash, name, role, shop_id, salary, created_at)
       VALUES ($1, $2, $3, 'admin', $4, 0, NOW()) RETURNING id, email, name, role, shop_id, salary, created_at`,
      [normalizedEmail, passwordHash, name, shopId]
    );
    const user = userResult.rows[0];

    // Update shop owner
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
      shop: {
        id: shopData.rows[0].id,
        name: shopData.rows[0].name,
        ownerId: shopData.rows[0].owner_id,
        address: shopData.rows[0].address,
        createdAt: shopData.rows[0].created_at,
      },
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
      shop: shopData.rows[0]
        ? {
            id: shopData.rows[0].id,
            name: shopData.rows[0].name,
            ownerId: shopData.rows[0].owner_id,
            address: shopData.rows[0].address,
            createdAt: shopData.rows[0].created_at,
          }
        : null,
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
      shop: shopResult.rows[0]
        ? {
            id: shopResult.rows[0].id,
            name: shopResult.rows[0].name,
            ownerId: shopResult.rows[0].owner_id,
            address: shopResult.rows[0].address,
            createdAt: shopResult.rows[0].created_at,
          }
        : null,
    });
  } catch (error: any) {
    console.error('GetMe error:', error);
    return res.status(500).json({ error: 'Failed to fetch profile.' });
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
