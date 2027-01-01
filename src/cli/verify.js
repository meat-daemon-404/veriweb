#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { verifyAuditDocument } from '../runtime/audit_verifier.js';

function printUsage() {
  console.error('Usage: node src/cli/verify.js <path-to-audit-or-bundle.json> [--json]');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printUsage();
    process.exit(args.length === 0 ? 2 : 0);
  }

  const jsonFlag = args.includes('--json');
  const fileArg = args.find((a) => !a.startsWith('-'));
  if (!fileArg) {
    printUsage();
    process.exit(2);
  }

  const resolved = path.resolve(process.cwd(), fileArg);
  let parsed;
  try {
    const raw = await fs.readFile(resolved, 'utf8');
    parsed = JSON.parse(raw);
  } catch (err) {
    const out = { valid: false, file: resolved, issues: [`Failed to read/parse JSON: ${err.message}`], tamperedFields: ['file'] };
    if (jsonFlag) console.log(JSON.stringify(out, null, 2));
    else console.error(`FAIL: ${out.issues[0]}`);
    process.exit(1);
  }

  const result = verifyAuditDocument(parsed);
  if (jsonFlag) {
    console.log(JSON.stringify({ file: resolved, ...result }, null, 2));
  } else {
    console.log(`File:           ${resolved}`);
    console.log(`Format:         ${result.format}`);
    console.log(`Run ID:         ${result.runId || 'N/A'}`);
    console.log(`Steps Verified: ${result.stepsVerified}`);
    console.log(`Head SHA-256:   ${result.headHash || 'N/A'}`);
    console.log(`Verdict:        ${result.valid ? 'PASS (Cryptographically Intact)' : 'FAIL (Tamper / Integrity Error)'}`);
    if (!result.valid) {
      console.log(`Tampered Fields:${result.tamperedFields.join(', ')}`);
      for (const issue of result.issues) {
        console.log(`  - ${issue}`);
      }
    }
  }

  process.exit(result.valid ? 0 : 1);
}

main();
