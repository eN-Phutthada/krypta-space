import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { apiRouter } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './lib/auth.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));

  app.all('/api/auth/*splat', toNodeHandler(auth))
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (req, res) => {
    res.json({
      Message: "It's Working",
    });
  });

  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
