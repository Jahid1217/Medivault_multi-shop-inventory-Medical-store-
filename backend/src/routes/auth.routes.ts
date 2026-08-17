import { Router } from 'express';
import { register, login, getMe, updateProfile, updateProfilePicture, viewProfilePicture, changePassword } from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authMiddleware, getMe);
router.get('/profile-picture', authMiddleware, viewProfilePicture);
router.put('/profile', authMiddleware, updateProfile);
router.put('/profile-picture', authMiddleware, updateProfilePicture);
router.put('/change-password', authMiddleware, changePassword);

export default router;
