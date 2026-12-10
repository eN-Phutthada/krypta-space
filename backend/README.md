# backend-test

Node.js (ESM) + Express 5 + Sequelize + PostgreSQL (`native uuidv7()`, `pgcrypto`) + `better-auth` + Socket.IO Real-time Chat.

## Stack

- **Runtime**: Node.js (ESM `"type": "module"`)
- **Framework**: Express 5 + Zod validation
- **Auth**: `better-auth` (`bearer`, `username`, `pg.Pool`) + SHA-256 + Argon2id
- **ORM / Database**: Sequelize 6 + PostgreSQL 18+ (`auth` & `chat` schemas, native `uuidv7()`, `pgcrypto`)
- **Real-time**: Socket.IO (presence, typing, rooms, messages, reactions, read receipts)

## Quick Start

1. Start PostgreSQL via Docker Compose:

   ```bash
   docker compose up -d
   ```

2. Run Better Auth migration (creates `auth.user`, `auth.session`, `auth.account`, `auth.verification`):

   ```bash
   npx @better-auth/cli migrate --config src/lib/auth.js
   ```

3. Start the API + Socket.IO server:

   ```bash
   npm run dev
   ```

4. Run tests:

   ```bash
   npm test
   ```

## Main Endpoints

| Area | Endpoints |
| --- | --- |
| **Health** | `GET /`, `GET /api/health` |
| **Better Auth** | `POST /api/auth/sign-up/email`, `POST /api/auth/sign-in/email`, `POST /api/auth/sign-in/username`, `GET /api/auth/get-session`, `POST /api/auth/sign-out` |
| **Users & Avatar** | `GET /api/users`, `GET /api/users/search`, `GET/PATCH/DELETE /api/users/:id`, `PATCH /api/users/:id/restore`, `PATCH /api/users/:id/status`, `PATCH /api/users/:id/password`, `GET/PATCH/DELETE /api/users/:id/avatar` |
| **Chat** | `GET/POST /api/chat/rooms`, `GET/PATCH/DELETE /api/chat/rooms/:roomId`, `POST/DELETE /api/chat/rooms/:roomId/members`, `PATCH /api/chat/rooms/:roomId/read`, `GET/POST /api/chat/rooms/:roomId/messages`, `PATCH/DELETE /api/chat/message/:messageId`, `POST /api/chat/message/:messageId/reactions`, `POST /api/chat/rooms/:roomId/attachments`, `GET /api/chat/attachments/:attachmentId`, `GET /api/chat/presence` |

Postman collection is available at [postman/backend-test.postman_collection.json](postman/backend-test.postman_collection.json).
