import express from 'express';
import authenticateToken from '../middlewares/middleware.js';
import authorizeRole from '../middlewares/authorizeRole.js';
import { getUsers,getUserById,updateUser} from '../controllers/userController.js';
import { deactivateUser,activateUser} from '../controllers/userController.js';


const router = express.Router();

router.get(
  '/',
  authenticateToken,
  authorizeRole('admin'),
  getUsers
);
router.get('/:id', getUserById);
router.put('/:id', updateUser);
router.patch('/:id/deactivate', deactivateUser);
router.patch('/:id/activate', activateUser);
export default router;