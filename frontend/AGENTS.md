# CipherCord Frontend — Agent Guidelines

## 1. Tech Stack & Architecture
- **Framework**: Next.js 15 (App Router, `reactStrictMode: true`) on port `3001`
- **UI**: React 19, TypeScript 5.8, Tailwind CSS v4 (`@tailwindcss/postcss`), Lucide React
- **State / Data**: TanStack Query v5 (`@tanstack/react-query`) + Socket.IO Client v4
- **Backend API**: `http://localhost:3000` (configured via `NEXT_PUBLIC_API_URL` / `API_URL` in `.env.local`)

## 2. Project Structure
- `src/app/` — App Router pages (`/`, `/login`, `/chat`, `/users`, `/users/[id]`)
- `src/components/` — Feature views (`chat-view.tsx`, `users-view.tsx`, `health-panel.tsx`, `app-shell.tsx`, `user-panel.tsx`)
- `src/components/chat/` — Chat subcomponents (`message-list.tsx`, `message-composer.tsx`, `room-list.tsx`, `room-details-panel.tsx`, `create-room-modal.tsx`, `attachment-preview.tsx`)
- `src/lib/api.ts` — Centralized REST client (`apiRequest`, `ApiError`), `better-auth` helpers, and chat/user endpoints
- `src/lib/query-keys.ts` — TanStack Query keys
- `src/lib/format.ts` — Date/time/file formatting, `getUserDisplayName`, and `validateUsername` / `getUsernameCooldownInfo`
- `src/types/api.ts` — Shared TypeScript interfaces

## 3. Coding & Product Conventions
- **Authentication (`better-auth`)**:
  - Always send `credentials: 'include'` in `fetch` and `withCredentials: true` in Socket.IO so both Cookie Session and Bearer Token (`Authorization: Bearer <token>`) work seamlessly.
  - Normalize `better-auth` session users (`id` -> `user_id`) via `normalizeAuthUser`.
- **Privacy & UI Rules**:
  - **Never display raw system IDs** (`user_id`, `room_id`, `message_id`, `created_by`, `updated_by`, UUIDs) in user-facing UI. Display `getUserDisplayName(user)` or `@${user.displayUsername ?? user.username}` instead.
  - Keep user-facing pages (`/`, `/users`, `/login`) free of internal backend/DB jargon (schemas, extensions, crypto algorithms, raw endpoint paths).
  - Follow the **Obsidian & Emerald** design tokens (`--dc-*` CSS variables in `src/app/globals.css`) and keep `rounded-md` / `rounded-lg` consistent.
- **Attachments**:
  - Chat attachments require Auth and cannot be loaded directly in `<img src>`; always use `fetchAttachmentBlob` -> `URL.createObjectURL` and revoke object URLs on cleanup.
- **Username Validation**:
  - Pre-validate `username` with `validateUsername` (`USERNAME_REGEX` + `RESERVED_USERNAMES`) and respect the 7-day cooldown for changing to a new lowercase username (case-only changes are allowed immediately).

## 4. Verification Before Finishing
Always run both checks after code edits:
```powershell
npm run typecheck
npm run build
```

## 5. Next.js Version Note
- This project uses Next.js 15 (`node_modules/next/dist/docs/` is bundled in Next.js 16+, not 15).
- For live runtime diagnostics (`/_next/mcp`), use the configured `next-devtools` MCP server while `npm run dev` is running.
