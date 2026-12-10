const IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export const DB_SCHEMA = Object.freeze({
  AUTH: 'app',
  CHAT: 'app',
});

const envSchemas = (process.env.DB_SCHEMAS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const ALL_DB_SCHEMAS = Object.freeze([
  ...new Set([...Object.values(DB_SCHEMA), ...envSchemas]),
]);

for (const schema of ALL_DB_SCHEMAS) {
  if (!IDENTIFIER_REGEX.test(schema)) {
    throw new Error(`Invalid PostgreSQL schema identifier: ${schema}`);
  }
}
