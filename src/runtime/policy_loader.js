import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_POLICIES_DIR = path.resolve(__dirname, '../../policies');

const VALID_POLICY_NAME = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Validate a declarative VeriWeb policy pack schema.
 */
export function validatePolicyPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
    return { valid: false, errors: ['Policy pack must be a JSON object.'] };
  }
  if (!pack.name || typeof pack.name !== 'string') {
    errors.push('Missing string field "name".');
  }
  const bp = pack.budgetPolicy;
  if (!bp || typeof bp !== 'object') {
    errors.push('Missing object "budgetPolicy".');
  } else {
    if (typeof bp.equipmentLimit !== 'number' || !Number.isFinite(bp.equipmentLimit) || bp.equipmentLimit <= 0) {
      errors.push('budgetPolicy.equipmentLimit must be a positive finite number.');
    }
    if (typeof bp.travelLimit !== 'number' || !Number.isFinite(bp.travelLimit) || bp.travelLimit <= 0) {
      errors.push('budgetPolicy.travelLimit must be a positive finite number.');
    }
  }
  if (pack.consentGates) {
    if (!Array.isArray(pack.consentGates.browserTools) || !Array.isArray(pack.consentGates.desktopTools)) {
      errors.push('consentGates must contain browserTools[] and desktopTools[] arrays.');
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * List available declarative policy packs from `policies/`.
 */
export async function listPolicyPacks(policiesDir = DEFAULT_POLICIES_DIR) {
  let entries = [];
  try {
    entries = await fs.readdir(policiesDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const packs = [];
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.endsWith('.json')) continue;
    const id = ent.name.slice(0, -5);
    const fullPath = path.join(policiesDir, ent.name);
    try {
      const parsed = JSON.parse(await fs.readFile(fullPath, 'utf8'));
      const check = validatePolicyPack(parsed);
      packs.push({
        id,
        file: ent.name,
        valid: check.valid,
        errors: check.errors,
        ...parsed
      });
    } catch (err) {
      packs.push({ id, file: ent.name, valid: false, errors: [err.message] });
    }
  }
  return packs.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Load a single declarative policy pack by id (or absolute/relative file path within policiesDir).
 */
export async function loadPolicyPack(nameOrId, policiesDir = DEFAULT_POLICIES_DIR) {
  const clean = String(nameOrId || '').replace(/\.json$/i, '').trim();
  if (!VALID_POLICY_NAME.test(clean)) {
    throw new Error(`Invalid policy pack identifier "${nameOrId}".`);
  }
  const target = path.resolve(policiesDir, `${clean}.json`);
  const resolvedBase = path.resolve(policiesDir);
  if (!target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Policy path traversal blocked.');
  }
  const raw = await fs.readFile(target, 'utf8');
  const pack = JSON.parse(raw);
  const check = validatePolicyPack(pack);
  if (!check.valid) {
    throw new Error(`Invalid policy pack "${clean}": ${check.errors.join('; ')}`);
  }
  return { id: clean, ...pack };
}
