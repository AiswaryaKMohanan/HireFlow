import express from 'express';
import { getUsers } from '../controllers/userController.js';
import authenticateToken from '../middlewares/middleware.js';
import authorizeRole from '../middlewares/authorizeRole.js';

const router = express.Router();

router.get(
  '/',
  authenticateToken,
  authorizeRole('admin'),
  getUsers
);

export default router;