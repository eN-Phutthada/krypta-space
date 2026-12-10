import { v7 as uuidv7, validate as uuidValidate } from 'uuid';

export function generateUuidV7() {
  return uuidv7();
}

export function isUuid(value) {
  return typeof value === 'string' && uuidValidate(value);
}
