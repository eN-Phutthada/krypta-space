import crypto from 'node:crypto';
import argon2 from 'argon2';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 4,
};

export function sha256(input) {
  return crypto.createHash('sha256').update(String(input), 'utf8').digest('hex');
}

export async function hashPassword(plainPassword) {
  const preHashed = sha256(plainPassword);
  return argon2.hash(preHashed, ARGON2_OPTIONS);
}

export async function verifyPassword(plainPassword, storedHash) {
  if (!plainPassword || !storedHash) {
    return false;
  }
  const preHashed = sha256(plainPassword);
  return argon2.verify(storedHash, preHashed);
}
