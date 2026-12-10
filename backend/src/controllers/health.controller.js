import { ALL_DB_SCHEMAS } from '../constants/schemas.js';
import { sequelize } from '../models/index.js';

export async function getHealth(req, res, next) {
  try {
    await sequelize.authenticate();

    const [extensions] = await sequelize.query(`
      SELECT extname, extversion
      FROM pg_extension
      WHERE extname = 'pgcrypto'
      ORDER BY extname;
    `);

    const [[dbCheck]] = await sequelize.query(`
      SELECT
        uuidv7() AS pg_uuid_v7,
        encode(digest('backend-test', 'sha256'), 'hex') AS pgcrypto_sha256;
    `);

    res.json({
      status: 'ok',
      database: 'connected',
      schemas: ALL_DB_SCHEMAS,
      extensions,
      pgSamples: dbCheck,
    });
  } catch (error) {
    next(error);
  }
}
