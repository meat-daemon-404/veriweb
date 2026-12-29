/**
 * Open Agentic Web (OAW) Minimum Viable Profile (MVP) Specification
 * Generator and Conformance Validator.
 *
 * Aligns with:
 * - Open Agentic Web agent-manifest.json & .network.json conventions
 * - WebMCP structured browser tool discovery
 * - NANDA-style cross-site trust, identity, and human consent gates
 */

export const OAW_SPEC_VERSION = 'oaw-mvp/0.2';

/**
 * Build the root VeriWeb hub agent-manifest.json.
 */
export function buildRootManifest(origin = 'http://localhost:4173') {
  return {
    spec_version: OAW_SPEC_VERSION,
    id: 'veriweb.open-agentic-runtime',
    site: {
      name: 'VeriWeb Open Agentic Runtime',
      origin,
      description:
        'Verifiable browser & multi-site workflow runtime with WebMCP planning, cryptographic step ledgers, cross-site consent gates, and deterministic replay.',
      license: 'MIT',
      repository: 'https://github.com/meat-daemon-404/veriweb'
    },
    front_agent: {
      id: 'veriweb.orchestrator',
      name: 'VeriWeb Verifiable Orchestrator',
      network_ref: '/networks/veriweb.network.json',
      protocol: 'webmcp/1.0',
      capabilities: [
        'multi_site_planning',
        'dom_action_grounding',
        'hash_chained_ledger',
        'cross_site_consent_gate',
        'time_travel_fork',
        'deterministic_replay'
      ],
      consent_policy: {
        mode: 'explicit_human_approval',
        gated_risk_levels: ['high', 'financial', 'pii'],
        audit_ledger: 'sha256-chain'
      }
    },
    networks: [
      {
        id: 'veriweb.core',
        title: 'VeriWeb Multi-Site Orchestration Network',
        path: '/networks/veriweb.network.json',
        protocol: 'webmcp/1.0',
        verification: 'sha256-ledger'
      }
    ],
    federated_sites: [
      {
        id: 'shopflow',
        name: 'ShopFlow Commerce',
        manifest_url: `${origin}/sites/shopflow/agent-manifest.json`,
        network_url: `${origin}/sites/shopflow/network.json`,
        page_url: `${origin}/sites/shopflow`
      },
      {
        id: 'travelhub',
        name: 'TravelHub Itinerary',
        manifest_url: `${origin}/sites/travelhub/agent-manifest.json`,
        network_url: `${origin}/sites/travelhub/network.json`,
        page_url: `${origin}/sites/travelhub`
      },
      {
        id: 'compliance',
        name: 'ComplianceVault Trust Registry',
        manifest_url: `${origin}/sites/compliance/agent-manifest.json`,
        network_url: `${origin}/sites/compliance/network.json`,
        page_url: `${origin}/sites/compliance`
      }
    ],
    trust: {
      discovery_protocol: 'nanda-registry/0.1',
      attestation_endpoint: `${origin}/sites/compliance/api/attest`,
      cors_policy: 'open-agentic-cors',
      human_consent_required_for: ['commit_checkout', 'confirm_itinerary', 'share_pii']
    }
  };
}

/**
 * Build the portable .network.json agent graph for the root VeriWeb hub.
 */
export function buildRootNetwork(origin = 'http://localhost:4173') {
  return {
    spec_version: OAW_SPEC_VERSION,
    network_id: 'veriweb.core',
    entry_agent: 'veriweb.orchestrator',
    description: 'Cross-site verifiable browser workflow graph connecting ShopFlow, TravelHub, and ComplianceVault.',
    agents: [
      {
        id: 'veriweb.orchestrator',
        role: 'planner_and_verifier',
        site_origin: origin,
        protocol: 'webmcp/1.0',
        risk_level: 'low',
        tools: ['discover_manifest', 'verify_postcondition', 'checkpoint_ledger']
      },
      {
        id: 'shopflow.front',
        role: 'commerce_site_agent',
        site_origin: `${origin}/sites/shopflow`,
        protocol: 'webmcp/1.0',
        risk_level: 'financial',
        tools: ['search_catalog', 'inspect_product', 'add_to_cart', 'commit_checkout']
      },
      {
        id: 'travelhub.front',
        role: 'travel_site_agent',
        site_origin: `${origin}/sites/travelhub`,
        protocol: 'webmcp/1.0',
        risk_level: 'financial',
        tools: ['search_flights', 'filter_flights', 'hold_itinerary', 'confirm_itinerary']
      },
      {
        id: 'compliance.front',
        role: 'trust_and_policy_agent',
        site_origin: `${origin}/sites/compliance`,
        protocol: 'webmcp/1.0',
        risk_level: 'low',
        tools: ['check_budget_policy', 'verify_manifest_trust', 'record_attestation']
      }
    ],
    edges: [
      { from: 'veriweb.orchestrator', to: 'shopflow.front', contract: 'webmcp/catalog-and-cart' },
      { from: 'veriweb.orchestrator', to: 'travelhub.front', contract: 'webmcp/flight-booking' },
      { from: 'veriweb.orchestrator', to: 'compliance.front', contract: 'nanda/policy-and-attestation' },
      { from: 'shopflow.front', to: 'compliance.front', contract: 'receipt-attestation' },
      { from: 'travelhub.front', to: 'compliance.front', contract: 'itinerary-attestation' }
    ],
    consent_gates: [
      {
        agent_id: 'shopflow.front',
        tool: 'commit_checkout',
        risk_level: 'financial',
        reason: 'Commits payment and creates a binding purchase order.'
      },
      {
        agent_id: 'travelhub.front',
        tool: 'confirm_itinerary',
        risk_level: 'financial',
        reason: 'Issues a confirmed flight ticket and charges corporate card.'
      }
    ]
  };
}

/**
 * Validate an Open Agentic Web agent-manifest.json document against MVP spec rules.
 */
export function validateAgentManifest(manifest) {
  const errors = [];
  const warnings = [];
  const checks = [];

  const record = (id, label, passed, severity = 'error', detail = '') => {
    checks.push({ id, label, passed, severity, detail });
    if (!passed) {
      if (severity === 'error') errors.push(`${label}: ${detail}`);
      else warnings.push(`${label}: ${detail}`);
    }
  };

  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return {
      valid: false,
      score: 0,
      errors: ['Manifest must be a valid JSON object.'],
      warnings: [],
      checks: [{ id: 'root-object', label: 'Root JSON Object', passed: false, severity: 'error', detail: 'Not an object' }]
    };
  }

  record(
    'spec-version',
    'Spec Version Present',
    typeof manifest.spec_version === 'string' && manifest.spec_version.trim().length > 0,
    'error',
    'Missing required string field "spec_version" (e.g. "oaw-mvp/0.2").'
  );

  record(
    'site-metadata',
    'Site Identity Metadata',
    Boolean(manifest.site && typeof manifest.site.name === 'string' && typeof manifest.site.origin === 'string'),
    'error',
    'Missing "site.name" or "site.origin".'
  );

  const hasValidOrigin =
    typeof manifest.site?.origin === 'string' && /^https?:\/\/.+/.test(manifest.site.origin);
  record(
    'site-origin-url',
    'Valid Site Origin URL',
    hasValidOrigin,
    'error',
    'site.origin must be a valid http(s) URL.'
  );

  const fa = manifest.front_agent;
  record(
    'front-agent',
    'Front Agent Contract',
    Boolean(fa && typeof fa.id === 'string' && typeof fa.network_ref === 'string' && Array.isArray(fa.capabilities) && fa.capabilities.length > 0),
    'error',
    'front_agent requires id, network_ref, and non-empty capabilities array.'
  );

  const hasNetworks =
    Array.isArray(manifest.networks) &&
    manifest.networks.length > 0 &&
    manifest.networks.every((n) => n && typeof n.id === 'string' && typeof n.path === 'string');
  record(
    'networks-index',
    'Networks Index',
    hasNetworks,
    'error',
    'networks must be a non-empty array of { id, path } entries.'
  );

  const hasConsentPolicy = Boolean(
    fa?.consent_policy && typeof fa.consent_policy.mode === 'string'
  );
  record(
    'consent-policy',
    'Human Consent Policy',
    hasConsentPolicy,
    'warning',
    'Recommended: specify front_agent.consent_policy.mode for cross-site user safety.'
  );

  const hasTrust = Boolean(
    manifest.trust &&
      typeof manifest.trust.discovery_protocol === 'string' &&
      Array.isArray(manifest.trust.human_consent_required_for)
  );
  record(
    'trust-metadata',
    'Discovery & Trust Metadata (NANDA)',
    hasTrust,
    'warning',
    'Recommended: include trust.discovery_protocol and trust.human_consent_required_for.'
  );

  const hasOpenLicense = typeof manifest.site?.license === 'string' && manifest.site.license.length > 0;
  record(
    'open-license',
    'Open-Source License Declaration',
    hasOpenLicense,
    'warning',
    'Recommended: declare site.license (e.g. MIT, Apache-2.0).'
  );

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return {
    valid: errors.length === 0,
    score,
    errors,
    warnings,
    checks
  };
}

/**
 * Validate a portable .network.json agent graph definition.
 */
export function validateAgentNetwork(network) {
  const errors = [];
  const warnings = [];

  if (!network || typeof network !== 'object' || Array.isArray(network)) {
    return { valid: false, score: 0, errors: ['Network must be a JSON object.'], warnings: [] };
  }

  if (!network.network_id || typeof network.network_id !== 'string') {
    errors.push('Missing string field "network_id".');
  }
  if (!network.entry_agent || typeof network.entry_agent !== 'string') {
    errors.push('Missing string field "entry_agent".');
  }
  if (!Array.isArray(network.agents) || network.agents.length === 0) {
    errors.push('Field "agents" must be a non-empty array.');
  }

  const agentIds = new Set((network.agents || []).map((a) => a.id));
  if (network.entry_agent && !agentIds.has(network.entry_agent)) {
    errors.push(`entry_agent "${network.entry_agent}" is not declared in agents[].`);
  }

  if (Array.isArray(network.edges)) {
    for (const edge of network.edges) {
      if (!agentIds.has(edge.from) || !agentIds.has(edge.to)) {
        errors.push(`Edge ${edge.from} -> ${edge.to} references unknown agent.`);
      }
    }
  } else {
    warnings.push('No "edges" array declared; single-agent graph assumed.');
  }

  if (!Array.isArray(network.consent_gates)) {
    warnings.push('Recommended: declare "consent_gates" array for risky actions.');
  }

  const totalChecks = 5;
  const failedPenalty = Math.min(totalChecks, errors.length + warnings.length * 0.5);
  const score = Math.max(0, Math.round(((totalChecks - failedPenalty) / totalChecks) * 100));

  return {
    valid: errors.length === 0,
    score,
    errors,
    warnings
  };
}
