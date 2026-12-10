import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUuidV7, isUuid } from '../src/utils/uuid.js';
import { hashPassword, sha256, verifyPassword } from '../src/utils/crypto.js';
import { createApp } from '../src/app.js';

test('UUID generation and basic validation', () => {
  const id1 = generateUuidV7();
  const id2 = generateUuidV7();

  assert.equal(isUuid(id1), true);
  assert.equal(isUuid(id2), true);
  assert.notEqual(id1, id2);
  assert.equal(isUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuid('not-a-uuid'), false);
});

test('SHA-256 produces deterministic 64-char hex digest', () => {
  const digest = sha256('hello@example.com');
  assert.equal(digest.length, 64);
  assert.equal(digest, sha256('hello@example.com'));
  assert.notEqual(digest, sha256('other@example.com'));
});

test('SHA-256 + Argon2id password hashing and verification', async () => {
  const plain = 'S3cur3P@ssword!2026';
  const hashed = await hashPassword(plain);

  assert.match(hashed, /^\$argon2id\$/);
  assert.equal(await verifyPassword(plain, hashed), true);
  assert.equal(await verifyPassword('WrongPassword!', hashed), false);
});

test('Express app serves root, validates payloads, and enforces better-auth requireAuth', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const rootRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(rootRes.status, 200);
    const rootBody = await rootRes.json();
    assert.equal(rootBody.Message, "It's Working");

    const notFoundRes = await fetch(`http://127.0.0.1:${port}/api/unknown`);
    assert.equal(notFoundRes.status, 404);

    const invalidUserRes = await fetch(`http://127.0.0.1:${port}/api/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'ab', email: 'bad-email', password: '123' }),
    });
    assert.equal(invalidUserRes.status, 400);
    const invalidUserBody = await invalidUserRes.json();
    assert.equal(invalidUserBody.error, 'Validation error');
    assert.equal(invalidUserBody.details.length >= 3, true);

    const reservedUserRes = await fetch(`http://127.0.0.1:${port}/api/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'Admin', email: 'valid@example.com', password: 'Password123!' }),
    });
    assert.equal(reservedUserRes.status, 400);
    const reservedUserBody = await reservedUserRes.json();
    assert.equal(reservedUserBody.error, 'Validation error');

    const sessionRes = await fetch(`http://127.0.0.1:${port}/api/auth/get-session`);
    assert.equal(sessionRes.status, 200);
    const sessionBody = await sessionRes.json();
    assert.equal(sessionBody, null);

    const usersUnauthRes = await fetch(`http://127.0.0.1:${port}/api/users`);
    assert.equal(usersUnauthRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
