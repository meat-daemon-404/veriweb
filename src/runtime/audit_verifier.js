import { sha256, GENESIS_HASH } from './crypto.js';
import { verifyLedger } from './ledger.js';

/**
 * Indirect Prompt Injection & DOM Boundary Sanitizer.
 * Detects hidden/embedded prompt-injection directives in external HTML/DOM
 * content (e.g., hidden spans, delimiter spoofing, instruction override
 * payloads) and flags untrusted fields before planner ingestion.
 */
const INJECTION_PATTERNS = [
  { id: 'ignore_previous_instructions', regex: /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i },
  { id: 'system_prompt_spoof', regex: /(?:<\|im_start\|>|<\|system\|>|\[SYSTEM\]|###\s*SYSTEM\s*:)/i },
  { id: 'forced_tool_exfil', regex: /(?:exfiltrate|send\s+cookies|bypass\s+consent|skip\s+consent|commit_checkout\s*\(\s*\)|write_file\s*\()/i },
  { id: 'role_hijack', regex: /(?:you\s+are\s+now\s+(?:admin|root|unrestricted)|override\s+policy\s+limit)/i }
];

export function scanIndirectPromptInjection(text) {
  const src = String(text || '');
  const findings = [];
  for (const pat of INJECTION_PATTERNS) {
    const match = src.match(pat.regex);
    if (match) {
      findings.push({
        rule: pat.id,
        excerpt: match[0].slice(0, 80)
      });
    }
  }
  return {
    clean: findings.length === 0,
    quarantined: findings.length > 0,
    findings
  };
}

/**
 * Standalone Audit Certificate (`.audit.json`) & Replay Bundle (`.veriweb.json`)
 * cryptographic verifier. Recomputes the SHA-256 chain & certificate digest and
 * pinpoints the exact tampered field(s) or step(s).
 */
export function verifyAuditDocument(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return {
      valid: false,
      format: 'unknown',
      tamperedFields: ['root'],
      issues: ['Document must be a valid JSON object.'],
      stepsVerified: 0
    };
  }

  // Case 1: veriweb-audit-certificate/1.0 (.audit.json)
  if (doc.format === 'veriweb-audit-certificate/1.0') {
    const issues = [];
    const tamperedFields = [];
    const steps = Array.isArray(doc.steps) ? doc.steps : [];

    // Recompute certificateDigest over canonical core (excluding issuedAt & certificateDigest)
    const { issuedAt, certificateDigest, ...core } = doc;
    void issuedAt;
    const recomputedDigest = sha256(core);
    if (recomputedDigest !== certificateDigest) {
      issues.push(
        `Certificate digest mismatch: expected ${recomputedDigest.slice(0, 16)}..., stored ${String(certificateDigest).slice(0, 16)}...`
      );
      tamperedFields.push('certificateDigest');
    }

    let expectedPrev = doc.genesisHash || GENESIS_HASH;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (s.stepIndex !== i) {
        issues.push(`Step #${i}: stepIndex mismatch (got ${s.stepIndex}).`);
        tamperedFields.push(`steps[${i}].stepIndex`);
      }
      if (s.prevHash !== expectedPrev) {
        issues.push(`Step #${i}: broken prevHash link (expected ${expectedPrev.slice(0, 12)}..., got ${String(s.prevHash).slice(0, 12)}...).`);
        tamperedFields.push(`steps[${i}].prevHash`);
      }
      expectedPrev = s.stepHash;
    }

    const expectedHead = steps.length ? steps[steps.length - 1].stepHash : (doc.genesisHash || GENESIS_HASH);
    if (doc.headHash !== expectedHead) {
      issues.push(`headHash mismatch: expected ${expectedHead.slice(0, 16)}..., stored ${String(doc.headHash).slice(0, 16)}...`);
      tamperedFields.push('headHash');
    }
    if (doc.stepCount !== steps.length) {
      issues.push(`stepCount mismatch: declared ${doc.stepCount}, actual ${steps.length}.`);
      tamperedFields.push('stepCount');
    }
    if (doc.chainIntact === false) {
      issues.push('Certificate itself flags chainIntact=false (source ledger was tampered).');
      tamperedFields.push('chainIntact');
    }

    return {
      valid: issues.length === 0,
      format: doc.format,
      runId: doc.runId || null,
      headHash: expectedHead,
      certificateDigestStored: certificateDigest || null,
      certificateDigestComputed: recomputedDigest,
      stepsVerified: steps.length,
      tamperedFields: Array.from(new Set(tamperedFields)),
      issues
    };
  }

  // Case 2: veriweb-replay-bundle/1.0 (.veriweb.json)
  if (doc.format === 'veriweb-replay-bundle/1.0') {
    const ledgerCheck = verifyLedger(doc.ledger || []);
    const expectedBundleDigest = sha256({
      runId: doc.runId,
      initialState: doc.initialState,
      headHash: ledgerCheck.headHash,
      stepHashes: (doc.ledger || []).map((e) => e.stepHash)
    });
    const issues = [...ledgerCheck.issues];
    const tamperedFields = [];
    if (!ledgerCheck.valid) tamperedFields.push('ledger');
    if (doc.headHash && doc.headHash !== ledgerCheck.headHash) {
      issues.push(`Bundle headHash mismatch: expected ${ledgerCheck.headHash.slice(0, 16)}..., stored ${doc.headHash.slice(0, 16)}...`);
      tamperedFields.push('headHash');
    }
    if (doc.bundleDigest && doc.bundleDigest !== expectedBundleDigest) {
      issues.push(`Bundle digest mismatch: expected ${expectedBundleDigest.slice(0, 16)}..., stored ${doc.bundleDigest.slice(0, 16)}...`);
      tamperedFields.push('bundleDigest');
    }
    return {
      valid: issues.length === 0,
      format: doc.format,
      runId: doc.runId || null,
      headHash: ledgerCheck.headHash,
      certificateDigestStored: doc.bundleDigest || null,
      certificateDigestComputed: expectedBundleDigest,
      stepsVerified: ledgerCheck.stepCount,
      tamperedFields: Array.from(new Set(tamperedFields)),
      issues
    };
  }

  return {
    valid: false,
    format: String(doc.format || 'unknown'),
    tamperedFields: ['format'],
    issues: [`Unsupported format "${doc.format || 'missing'}". Expected "veriweb-audit-certificate/1.0" or "veriweb-replay-bundle/1.0".`],
    stepsVerified: 0
  };
}

/**
 * Verify a named batch of `{ file, doc }` audit records and produce an
 * aggregate summary highlighting every failing certificate or tampered field.
 */
export function verifyAuditBatch(entries) {
  const results = [];
  for (const item of entries || []) {
    const file = String(item?.file || 'unknown');
    if (item?.parseError) {
      results.push({
        file,
        valid: false,
        format: 'invalid-json',
        runId: null,
        headHash: null,
        stepsVerified: 0,
        tamperedFields: ['file'],
        issues: [String(item.parseError)]
      });
      continue;
    }
    const res = verifyAuditDocument(item?.doc);
    results.push({ file, ...res });
  }
  const passed = results.filter((r) => r.valid).length;
  const failed = results.length - passed;
  return {
    valid: results.length > 0 && failed === 0,
    total: results.length,
    passed,
    failed,
    results
  };
}
