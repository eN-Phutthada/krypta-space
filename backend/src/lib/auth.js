import { betterAuth } from 'better-auth';
import { bearer, username } from 'better-auth/plugins';
import { pgPool } from '../config/database.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { generateUuidV7 } from '../utils/uuid.js';

export const auth = betterAuth({
  database: pgPool,
  trustedOrigins: ['http://localhost:3000', 'http://localhost:3001'],
  emailAndPassword: {
    enabled: true,
    password: {
      hash: hashPassword,
      verify: ({ hash, password }) => verifyPassword(password, hash),
    },
  },
  plugins: [
    bearer(),
    username(),
  ],
  advanced: {
    database: {
      generateId: () => generateUuidV7(),
    },
  },
});
