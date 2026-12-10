import 'dotenv/config';
import http from 'node:http';
import { createApp } from './app.js';
import { initPostgresExtensions } from './config/database.js';
import { sequelize } from './models/index.js';
import { initSocket } from './socket/index.js';
import { cleanupOrphanAttachments } from './jobs/cleanup-attachments.js';

const port = Number(process.env.PORT || 3000);
const nodeEnv = process.env.NODE_ENV || 'development';

async function startServer() {
  try {
    await sequelize.authenticate();
    await initPostgresExtensions();
    await sequelize.sync();

    const app = createApp();
    const httpServer = http.createServer(app);
    initSocket(httpServer);

    httpServer.listen(port, () => {
      console.log(`Server + Socket.IO running at http://localhost:${port} (${nodeEnv})`);
    });

    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
    setInterval(() => {
      cleanupOrphanAttachments(24)
        .then((count) => {
          if (count > 0) console.log(`[Cleanup] Removed ${count} orphan attachments`);
        })
        .catch((err) => console.error('[Cleanup] Failed:', err));
    }, SIX_HOURS_MS).unref();
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
