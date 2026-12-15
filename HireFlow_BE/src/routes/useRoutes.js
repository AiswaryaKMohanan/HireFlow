import express from 'express';
import authenticateToken from '../middlewares/middleware.js';
import authorizeRole from '../middlewares/authorizeRole.js';
import {
  getUsers,
  getUserById,
  updateUser,
  deactivateUser,
  activateUser,
  createUser
} from '../controllers/userController.js';

const router = express.Router();

// Every user-management endpoint requires an authenticated admin
router.use(authenticateToken, authorizeRole('admin'));

router.get('/', getUsers);
router.post('/', createUser);
router.get('/:id', getUserById);
router.put('/:id', updateUser);
router.patch('/:id/deactivate', deactivateUser);
router.patch('/:id/activate', activateUser);

export default router;
