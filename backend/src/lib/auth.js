import { betterAuth } from 'better-auth';
import { bearer, username } from 'better-auth/plugins';
import { pgPool } from '../config/database.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { generateUuidV7 } from '../utils/uuid.js';

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

export const auth = betterAuth({
  database: pgPool,
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
  trustedOrigins: ['http://localhost:3000', 'http://localhost:3001'],
  ...(googleClientId && googleClientSecret
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        },
      }
    : {}),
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
