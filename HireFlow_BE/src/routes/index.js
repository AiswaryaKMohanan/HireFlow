import { Router } from 'express';
import { healthCheck } from '../controllers/healthController.js';
import { createPost, getPosts } from '../controllers/postController.js';
import jobRoutes from './jobRoute.js';
import candidateRoute from '../routes/candidateRoute.js';
import applicationRoutes from './applicationRoute.js';
import authRoute from './authRoute.js';
import {authenticateToken} from '../middlewares/middleware.js'
import userRoutes from '../routes/useRoutes.js'
const router = Router();

router.get('/health', healthCheck);
router.get('/posts', getPosts);
router.post('/posts', createPost);
router.use('/candidate', candidateRoute);
router.use('/auth',authRoute);
router.use('/candidates', authenticateToken, candidateRoute);
router.use('/jobs', authenticateToken, jobRoutes);
router.use('/applications', authenticateToken, applicationRoutes);
router.use('/users', userRoutes);
export default router;
