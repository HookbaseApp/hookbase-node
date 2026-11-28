/**
 * Keeps secrets out of what the SDK prints. Internal: not exported from the package.
 *
 * Debug mode used to log every request body as it was sent, so a source's `signingSecret`, a
 * destination's `authConfig`, a warehouse's `secretAccessKey` or a connected source's provider
 * `credential` all went to the console in full.
 */

/** Shown in place of a redacted value. */
export const REDACTED = '[REDACTED]';

/**
 * Parts of a body key whose value is a secret. Keys are compared lowercased with everything but
 * letters and digits removed, so `credential`, `signingSecret`, `verifyToken`, `secretAccessKey`,
 * `serviceAccountKey`, `x-api-key` and `Authorization` all match.
 */
const SECRET_KEY_PARTS = [
  'credential',
  'secret',
  'password',
  'passwd',
  'token',
  'authorization',
  'cookie',
  'apikey',
  'accesskey',
  'accountkey',
  'privatekey',
  // Destination auth: every value in it is a credential (a bearer token, a password, an API key).
  'authconfig',
];

export function isSecretKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SECRET_KEY_PARTS.some((part) => normalized.includes(part));
}

/**
 * A `JSON.stringify` replacer that redacts the values of secret keys. Strings, objects and arrays
 * under such a key are replaced; null, booleans and numbers are kept, since they show intent
 * (`signingSecret: null` removes a secret) without revealing one. A `{ name, value }` header pair
 * whose name is secret (an endpoint's `Authorization` header) has its value redacted.
 */
export function redactSecretsReplacer(key: string, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (key !== '' && isSecretKey(key) && typeof value !== 'boolean' && typeof value !== 'number') {
    return REDACTED;
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    const pair = value as { name?: unknown; value?: unknown };
    if (typeof pair.name === 'string' && typeof pair.value === 'string' && isSecretKey(pair.name)) {
      return { ...value, value: REDACTED };
    }
  }
  return value;
}

/** `JSON.stringify(value, null, 2)` with the values of secret keys redacted. */
export function stringifyRedacted(value: unknown): string | undefined {
  return JSON.stringify(value, redactSecretsReplacer, 2);
}
