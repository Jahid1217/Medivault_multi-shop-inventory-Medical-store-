// ============================================================
// Auth Routes — Login, Registration, Profile Management
// ============================================================
// Public:  POST /register, POST /login
// Private: GET /me, PUT /profile, PUT /profile-picture, GET /profile-picture, PUT /change-password
// ============================================================

import { Router } from 'express';
import {
  register,
  login,
  getMe,
  updateProfile,
  updateProfilePicture,
  viewProfilePicture,
  changePassword,
  updateShopTax,
  requestPasswordRecovery,
  recoveryLogin,
} from '../controllers/auth.controller.js';
import { authMiddleware, adminOnly } from '../middleware/auth.js';

const router = Router();

// Public routes (no auth required)
router.post('/register', register);       // Create new shop + admin account
router.post('/login', login);             // Authenticate and return JWT
router.post('/forgot-password', requestPasswordRecovery); // Send recovery link if email exists
router.post('/recovery-login', recoveryLogin);            // Exchange recovery link for forced-change session

// Protected routes (JWT required)
router.get('/me', authMiddleware, getMe);                  // Get current user + shop info
router.get('/profile-picture', authMiddleware, viewProfilePicture); // Download profile image
router.put('/profile', authMiddleware, updateProfile);     // Update name, phone, address
router.put('/profile-picture', authMiddleware, updateProfilePicture); // Upload profile image
router.put('/change-password', authMiddleware, changePassword);      // Change account password
router.put('/shop/tax', authMiddleware, adminOnly, updateShopTax);   // Update shop-wide order tax percentage

export default router;
