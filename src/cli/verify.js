#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { verifyAuditBatch, verifyAuditDocument } from '../runtime/audit_verifier.js';

function printUsage() {
  console.error(
    'Usage:\n' +
      '  node src/cli/verify.js <audit-or-bundle.json> [<more.json>...] [--json]\n' +
      '  node src/cli/verify.js --dir <directory> [--json]'
  );
}

async function collectJsonFilesInDir(dirPath) {
  const out = [];
  async function walk(current) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === '.git') continue;
      const full = path.join(current, ent.name);
      if (ent.isDirectory()) {
        await walk(full);
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.json')) {
        out.push(full);
      }
    }
  }
  await walk(dirPath);
  return out;
}

function parseCliArgs(args) {
  let json = false;
  const dirs = [];
  const files = [];
  let missingDirArg = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--json') {
      json = true;
    } else if (a === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('-')) {
        missingDirArg = true;
      } else {
        dirs.push(next);
        i++;
      }
    } else if (a.startsWith('--dir=')) {
      const val = a.slice('--dir='.length).trim();
      if (!val) missingDirArg = true;
      else dirs.push(val);
    } else if (!a.startsWith('-')) {
      files.push(a);
    }
  }
  return { json, dirs, files, missingDirArg };
}

async function loadEntries(targetPaths) {
  const entries = [];
  for (const resolved of targetPaths) {
    try {
      const raw = await fs.readFile(resolved, 'utf8');
      entries.push({ file: resolved, doc: JSON.parse(raw) });
    } catch (err) {
      entries.push({ file: resolved, parseError: `Failed to read/parse JSON: ${err.message}` });
    }
  }
  return entries;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printUsage();
    process.exit(args.length === 0 ? 2 : 0);
  }

  const parsedArgs = parseCliArgs(args);
  if (parsedArgs.missingDirArg || (parsedArgs.dirs.length === 0 && parsedArgs.files.length === 0)) {
    printUsage();
    process.exit(2);
  }

  const resolvedSet = new Set();
  for (const f of parsedArgs.files) {
    resolvedSet.add(path.resolve(process.cwd(), f));
  }
  for (const d of parsedArgs.dirs) {
    const dirResolved = path.resolve(process.cwd(), d);
    try {
      const stat = await fs.stat(dirResolved);
      if (!stat.isDirectory()) {
        throw new Error(`Not a directory: ${dirResolved}`);
      }
      const found = await collectJsonFilesInDir(dirResolved);
      for (const f of found) resolvedSet.add(f);
    } catch (err) {
      const out = {
        valid: false,
        total: 0,
        passed: 0,
        failed: 1,
        results: [],
        issues: [`Failed to scan directory "${dirResolved}": ${err.message}`]
      };
      if (parsedArgs.json) console.log(JSON.stringify(out, null, 2));
      else console.error(`FAIL: ${out.issues[0]}`);
      process.exit(1);
    }
  }

  const targets = Array.from(resolvedSet);
  const isBatchMode = parsedArgs.dirs.length > 0 || targets.length > 1;
  const entries = await loadEntries(targets);

  // Single-file backwards-compatible output shape
  if (!isBatchMode && targets.length === 1) {
    const entry = entries[0];
    if (entry.parseError) {
      const out = { valid: false, file: entry.file, issues: [entry.parseError], tamperedFields: ['file'] };
      if (parsedArgs.json) console.log(JSON.stringify(out, null, 2));
      else console.error(`FAIL: ${entry.parseError}`);
      process.exit(1);
    }
    const result = verifyAuditDocument(entry.doc);
    if (parsedArgs.json) {
      console.log(JSON.stringify({ file: entry.file, ...result }, null, 2));
    } else {
      console.log(`File:           ${entry.file}`);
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

  // Batch multi-certificate mode
  if (entries.length === 0) {
    const emptyOut = { valid: false, total: 0, passed: 0, failed: 0, results: [], issues: ['No .json files found.'] };
    if (parsedArgs.json) console.log(JSON.stringify(emptyOut, null, 2));
    else console.error('FAIL: No .json certificate or bundle files found.');
    process.exit(1);
  }

  const batch = verifyAuditBatch(entries);
  if (parsedArgs.json) {
    console.log(JSON.stringify(batch, null, 2));
  } else {
    console.log(`Batch Verified: ${batch.passed}/${batch.total} PASS (${batch.failed} FAILED)`);
    for (const r of batch.results) {
      const tag = r.valid ? 'PASS' : 'FAIL';
      const detail = r.valid
        ? `steps=${r.stepsVerified} head=${String(r.headHash || '').slice(0, 12)}`
        : `tampered=[${(r.tamperedFields || []).join(', ')}] ${r.issues?.[0] || ''}`;
      console.log(`  [${tag}] ${path.basename(r.file)} — ${detail}`);
    }
  }
  process.exit(batch.valid ? 0 : 1);
}

main();
