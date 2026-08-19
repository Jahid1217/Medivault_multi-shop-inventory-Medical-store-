// ============================================================
// Authentication & Authorization Middleware
// ============================================================
// This module provides three pieces of functionality:
//   1. generateToken() — Creates a signed JWT with user identity
//   2. authMiddleware  — Express middleware that validates JWTs
//   3. adminOnly       — Express middleware that restricts to admin role
//
// JWT tokens are issued on login (auth.controller) and stored
// in the browser's localStorage. The frontend sends them as
// Authorization: Bearer <token> headers on every API request.
// ============================================================

import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest } from '../types/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-change-me';

/**
 * Generates a signed JWT token for the given user.
 * Token expires in 7 days.
 * @param payload - User identity embedded in the token (id, email, role, shop_id, name)
 * @returns Signed JWT string
 */
export function generateToken(payload: {
  id: string;
  email: string;
  role: 'admin' | 'employee';
  shop_id: string;
  name: string;
}): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

/**
 * Express middleware: validates the JWT from the Authorization header.
 * If valid, attaches the decoded user payload to req.user.
 * If invalid or missing, returns 401 Unauthorized.
 *
 * Usage: router.get('/protected', authMiddleware, handler)
 */
export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  // Reject if no Authorization header or wrong format
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Access denied. No token provided.' });
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    // Verify signature and expiry; decode the payload
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: string;
      email: string;
      role: 'admin' | 'employee';
      shop_id: string;
      name: string;
    };
    // Attach user info to request for downstream route handlers
    req.user = decoded;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

/**
 * Express middleware: restricts access to admin users only.
 * Must be used AFTER authMiddleware (it reads req.user.role).
 *
 * Usage: router.delete('/item', authMiddleware, adminOnly, handler)
 */
export function adminOnly(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.user?.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}
