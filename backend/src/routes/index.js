import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.js';
import { userRouter } from './user.routes.js';
import { chatRouter } from './chat.routes.js';
import { serverRouter } from './server.routes.js';

export const apiRouter = Router();

apiRouter.get('/health', getHealth);
apiRouter.use('/users', userRouter);
apiRouter.use('/chat', chatRouter);
apiRouter.use('/servers', serverRouter);
