
/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login to HireFlow
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 example: recruiter@example.com
 *               password:
 *                 type: string
 *                 example: Password123
 *     responses:
 *       200:
 *         description: Login successful
 *       401:
 *         description: Invalid credentials
 */

import { Router } from 'express';

import {
  registerRecruiter,
  loginRecruiter
} from '../controllers/authController.js';

import { authenticateToken } from '../middlewares/middleware.js';

const router = Router();

// Recruiter registration
router.post('/register', registerRecruiter);
router.post('/login', loginRecruiter);

// Protected profile route
router.get('/profile', authenticateToken, (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Authenticated successfully',
    user: req.user,
  });
});

export default router;
