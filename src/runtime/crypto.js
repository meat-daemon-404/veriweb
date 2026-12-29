import crypto from 'node:crypto';

/**
 * Deterministic canonical JSON serialization with sorted object keys.
 * Guarantees identical SHA-256 digests across platforms, replays, and exports.
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  const pairs = keys
    .filter((k) => value[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`);
  return '{' + pairs.join(',') + '}';
}

/**
 * Compute SHA-256 hex digest of any JSON-serializable object or string.
 */
export function sha256(input) {
  const payload = typeof input === 'string' ? input : canonicalJson(input);
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

/**
 * Generate a short readable run/step identifier.
 */
export function makeId(prefix = 'id') {
  const rand = crypto.randomBytes(4).toString('hex');
  return `${prefix}_${rand}`;
}

export const GENESIS_HASH = '0'.repeat(64);
