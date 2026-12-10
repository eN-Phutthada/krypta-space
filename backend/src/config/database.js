import 'dotenv/config';
import { Pool } from 'pg';
import { Sequelize } from 'sequelize';
import { ALL_DB_SCHEMAS, DB_SCHEMA } from '../constants/schemas.js';

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5433),
  database: process.env.DB_NAME || 'app_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'mypassword',
};

export const pgPool = new Pool({
  ...dbConfig,
  options: `-c search_path=${DB_SCHEMA.AUTH}`,
  max: 10,
});

export const sequelize = new Sequelize(
  dbConfig.database,
  dbConfig.user,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: 'postgres',
    dialectOptions: {
      options: `-c search_path=${DB_SCHEMA.AUTH}`,
    },
    logging: process.env.DB_LOGGING === 'true' ? console.log : false,
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  }
);

export async function initPostgresExtensions(extraSchemas = []) {
  const schemasToCreate = [...new Set([...ALL_DB_SCHEMAS, ...extraSchemas])];

  for (const schema of schemasToCreate) {
    await sequelize.query(`CREATE SCHEMA IF NOT EXISTS "${schema}";`);
  }

  await sequelize.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA "${DB_SCHEMA.AUTH}";`);
}
