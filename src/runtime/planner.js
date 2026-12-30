import { getSiteManifest } from '../spec/sites.js';
import { DESKTOP_GATED_TOOLS, DESKTOP_TOOLS } from './desktop_adapter.js';

/**
 * Structured WebMCP + Desktop UIA Hybrid Planner.
 *
 * Supports two seamless execution backends:
 * 1. "deterministic" (default, zero-config, 100% offline):
 *    - 5 curated flagship multi-site & hybrid browser+desktop scenarios
 *    - Natural-language intent & constraint parser for arbitrary user goals
 * 2. "llm" (pluggable ModelScope API-Inference / DashScope / Qwen / OpenAI):
 *    - First-class ModelScope preset (https://api-inference.modelscope.cn/v1, Qwen/Qwen2.5-72B-Instruct)
 *    - Sends live WebMCP + Desktop UIA tool schemas & goal to an OpenAI-compatible chat endpoint
 *    - Validates returned JSON action graph against real site/desktop manifests
 *    - Falls back cleanly with an explicit audit note if the LLM is unavailable or returns invalid schema
 */

export const MODELSCOPE_PRESET = {
  provider: 'modelscope',
  baseUrl: 'https://api-inference.modelscope.cn/v1',
  model: 'Qwen/Qwen2.5-72B-Instruct',
  availableModels: [
    'Qwen/Qwen2.5-72B-Instruct',
    'Qwen/Qwen2.5-Coder-32B-Instruct',
    'Qwen/Qwen3-235B-A22B'
  ]
};

export const SCENARIOS = [
  {
    id: 'cross-site-procurement',
    title: 'Cross-Site Procurement & Policy Attestation',
    subtitle: 'ShopFlow + ComplianceVault · 6 steps · 1 Consent Gate',
    goal: 'Verify site manifests, find the highest-rated mechanical keyboard under $180 on ShopFlow, check enterprise budget policy on ComplianceVault, get human consent to checkout, and record receipt attestation.',
    optimalSteps: 6,
    defaultPolicyOverrides: { equipmentLimit: 200, travelLimit: 650, approvedTier: 'standard' }
  },
  {
    id: 'hybrid-invoice-reconciliation',
    title: 'Hybrid Browser + Desktop Invoice Reconciliation',
    subtitle: 'ShopFlow + Desktop UIA (Spreadsheet/Explorer) + ComplianceVault · 7 steps · 2 Consent Gates',
    goal: 'Order a compliant keyboard on ShopFlow (Browser DOM), inspect & reconcile the invoice sheet and export CSV via Desktop UIA (File Explorer & Clipboard), then seal receipt attestation on ComplianceVault.',
    optimalSteps: 7,
    defaultPolicyOverrides: { equipmentLimit: 200, travelLimit: 650, approvedTier: 'standard' }
  },
  {
    id: 'hybrid-travel-expense-sync',
    title: 'Hybrid Travel Booking & Desktop Expense Report',
    subtitle: 'TravelHub + Desktop UIA (Clipboard/Notepad/Form) + ComplianceVault · 9 steps · 2 Consent Gates',
    goal: 'Book a direct SEA->SFO flight <= $650 on TravelHub, verify travel policy, copy itinerary to OS Clipboard, paste into Desktop Notepad, submit expense form, and seal attestation.',
    optimalSteps: 9,
    defaultPolicyOverrides: { equipmentLimit: 200, travelLimit: 650, approvedTier: 'standard' }
  },
  {
    id: 'conference-travel-booking',
    title: 'Conference Travel Planner (Jan 2027)',
    subtitle: 'TravelHub + ComplianceVault · 6 steps · 1 Consent Gate',
    goal: 'Verify manifests, search SEA->SFO flights for 2027-01-10 on TravelHub, filter non-stop under $650, hold the best option, check travel budget cap on ComplianceVault, get human consent to ticket, and attest receipt.',
    optimalSteps: 6,
    defaultPolicyOverrides: { equipmentLimit: 200, travelLimit: 650, approvedTier: 'standard' }
  },
  {
    id: 'policy-violation-guard',
    title: 'Budget Breach Detection & Time-Travel Fork Demo',
    subtitle: 'ShopFlow + ComplianceVault · Demonstrates failure capture & recovery fork',
    goal: 'Inspect the $420 TitanPro flagship keyboard (KB-PRO-100) on ShopFlow, add to cart, and verify enterprise budget policy ($200 cap) before checkout so judges can fork with an executive budget override or compliant SKU.',
    optimalSteps: 5,
    defaultPolicyOverrides: { equipmentLimit: 200, travelLimit: 650, approvedTier: 'standard' }
  },
  {
    id: 'multi-site-price-audit',
    title: 'Read-Only Multi-Site Discovery & Trust Audit',
    subtitle: 'All 3 OAW Micro-Sites · 5 steps · 0 Consent Gates',
    goal: 'Verify Open Agentic Web manifests across ShopFlow, TravelHub, and ComplianceVault, collect workstation hardware & flight pricing snapshots, and record a read-only audit attestation.',
    optimalSteps: 5,
    defaultPolicyOverrides: { equipmentLimit: 200, travelLimit: 650, approvedTier: 'standard' }
  }
];

const GATED_TOOLS = new Set(['commit_checkout', 'confirm_itinerary', ...DESKTOP_GATED_TOOLS]);

const VALID_SITE_TOOLS = {
  shopflow: new Set(['search_catalog', 'inspect_product', 'add_to_cart', 'commit_checkout']),
  travelhub: new Set(['search_flights', 'filter_flights', 'hold_itinerary', 'confirm_itinerary']),
  compliance: new Set(['check_budget_policy', 'verify_manifest_trust', 'record_attestation']),
  desktop: DESKTOP_TOOLS
};

function makeStep(index, { siteId, tool, description, params = {}, assertions = [] }) {
  const requiresConsent = GATED_TOOLS.has(tool);
  const surface = siteId === 'desktop' ? 'desktop_uia' : 'browser_dom';
  const riskLevel = requiresConsent
    ? siteId === 'desktop'
      ? 'high'
      : 'financial'
    : tool === 'add_to_cart' || tool === 'hold_itinerary'
    ? 'medium'
    : 'low';
  return {
    actionId: `act_${String(index + 1).padStart(2, '0')}_${tool}`,
    siteId,
    surface,
    agentId: siteId === 'desktop' ? 'veriweb.desktop-uia' : `${siteId}.front`,
    tool,
    description,
    params,
    assertions,
    riskLevel,
    requiresConsent
  };
}

/**
 * Deterministic plan generator for built-in flagship scenarios and custom NL prompts.
 */
export function buildDeterministicPlan({ scenarioId, goal = '', overrides = {} }) {
  if (scenarioId === 'cross-site-procurement') {
    const maxPrice = overrides.maxPrice ?? 180;
    const sku = overrides.sku || undefined;
    const steps = [
      makeStep(0, {
        siteId: 'compliance',
        tool: 'verify_manifest_trust',
        description: 'Discover & validate Open Agentic Web manifests for ShopFlow and ComplianceVault.',
        params: { sites: ['shopflow', 'compliance'] },
        assertions: [{ type: 'manifests_trusted' }]
      }),
      makeStep(1, {
        siteId: 'shopflow',
        tool: 'search_catalog',
        description: `Search ShopFlow catalog for mechanical keyboards under $${maxPrice}.`,
        params: { query: overrides.query || 'keyboard', maxPrice },
        assertions: [{ type: 'min_matches', value: 1 }, { type: 'price_lte', value: maxPrice }]
      }),
      makeStep(2, {
        siteId: 'shopflow',
        tool: 'add_to_cart',
        description: sku ? `Add SKU ${sku} to ShopFlow cart.` : 'Add top-rated matching keyboard to ShopFlow cart.',
        params: sku ? { sku, quantity: 1 } : { quantity: 1 },
        assertions: [{ type: 'cart_non_empty' }]
      }),
      makeStep(3, {
        siteId: 'compliance',
        tool: 'check_budget_policy',
        description: 'Validate cart total against enterprise equipment spending policy on ComplianceVault.',
        params: { category: 'equipment' },
        assertions: [{ type: 'policy_compliant' }]
      }),
      makeStep(4, {
        siteId: 'shopflow',
        tool: 'commit_checkout',
        description: 'Commit payment and confirm ShopFlow order (Human Consent Gate).',
        params: {},
        assertions: [{ type: 'order_confirmed' }]
      }),
      makeStep(5, {
        siteId: 'compliance',
        tool: 'record_attestation',
        description: 'Seal cryptographic purchase receipt attestation in ComplianceVault.',
        params: { subject: 'procurement_order_attestation' },
        assertions: [{ type: 'attestation_recorded' }]
      })
    ];
    return { plannerUsed: 'deterministic', warnings: [], steps };
  }

  if (scenarioId === 'hybrid-invoice-reconciliation') {
    const maxPrice = overrides.maxPrice ?? 180;
    const steps = [
      makeStep(0, {
        siteId: 'compliance',
        tool: 'verify_manifest_trust',
        description: 'Verify ShopFlow & ComplianceVault OAW manifests before hybrid execution.',
        params: { sites: ['shopflow', 'compliance'] },
        assertions: [{ type: 'manifests_trusted' }]
      }),
      makeStep(1, {
        siteId: 'shopflow',
        tool: 'search_catalog',
        description: `Browser DOM: Search ShopFlow for mechanical keyboards under $${maxPrice}.`,
        params: { query: 'keyboard', maxPrice },
        assertions: [{ type: 'min_matches', value: 1 }, { type: 'price_lte', value: maxPrice }]
      }),
      makeStep(2, {
        siteId: 'shopflow',
        tool: 'add_to_cart',
        description: 'Browser DOM: Add top-rated keyboard to ShopFlow cart.',
        params: { quantity: 1 },
        assertions: [{ type: 'cart_non_empty' }]
      }),
      makeStep(3, {
        siteId: 'shopflow',
        tool: 'commit_checkout',
        description: 'Browser DOM: Commit ShopFlow purchase order (Human Consent Gate #1).',
        params: {},
        assertions: [{ type: 'order_confirmed' }]
      }),
      makeStep(4, {
        siteId: 'desktop',
        tool: 'parse_invoice_sheet',
        description: 'Desktop UIA: Parse Q1_Procurement_Ledger.csv in Spreadsheet Viewer and reconcile ShopFlow order.',
        params: { sku: 'KB-MECH-75' },
        assertions: [{ type: 'desktop_reconciled' }]
      }),
      makeStep(5, {
        siteId: 'desktop',
        tool: 'write_file',
        description: 'Desktop UIA: Export reconciled CSV to D:\\Exports\\Reconciliation via File Explorer (Human Consent Gate #2).',
        params: { filename: 'q1_reconciled_order.csv' },
        assertions: [{ type: 'desktop_file_written' }]
      }),
      makeStep(6, {
        siteId: 'compliance',
        tool: 'record_attestation',
        description: 'Browser DOM: Seal cross-app Browser + Desktop reconciliation attestation on ComplianceVault.',
        params: { subject: 'hybrid_browser_desktop_reconciliation' },
        assertions: [{ type: 'attestation_recorded' }]
      })
    ];
    return { plannerUsed: 'deterministic', warnings: [], steps };
  }

  if (scenarioId === 'hybrid-travel-expense-sync') {
    const maxPrice = overrides.maxPrice ?? 650;
    const steps = [
      makeStep(0, {
        siteId: 'compliance',
        tool: 'verify_manifest_trust',
        description: 'Verify TravelHub & ComplianceVault OAW manifests before hybrid booking.',
        params: { sites: ['travelhub', 'compliance'] },
        assertions: [{ type: 'manifests_trusted' }]
      }),
      makeStep(1, {
        siteId: 'travelhub',
        tool: 'search_flights',
        description: 'Browser DOM: Search SEA -> SFO flights on TravelHub.',
        params: { from: 'SEA', to: 'SFO', date: '2027-01-10' },
        assertions: [{ type: 'min_matches', value: 1 }]
      }),
      makeStep(2, {
        siteId: 'travelhub',
        tool: 'filter_flights',
        description: `Browser DOM: Filter direct flights <= $${maxPrice}.`,
        params: { nonStopOnly: true, maxPrice },
        assertions: [{ type: 'min_matches', value: 1 }, { type: 'price_lte', value: maxPrice }]
      }),
      makeStep(3, {
        siteId: 'travelhub',
        tool: 'hold_itinerary',
        description: 'Browser DOM: Hold lowest-cost direct flight.',
        params: {},
        assertions: [{ type: 'flight_held' }]
      }),
      makeStep(4, {
        siteId: 'compliance',
        tool: 'check_budget_policy',
        description: 'Browser DOM: Verify held itinerary against travel spending policy.',
        params: { category: 'travel' },
        assertions: [{ type: 'policy_compliant' }]
      }),
      makeStep(5, {
        siteId: 'desktop',
        tool: 'clipboard_copy',
        description: 'Desktop UIA: Copy verified travel itinerary summary to OS Clipboard.',
        params: { sourceApp: 'travelhub', text: 'TRAVEL|SEA->SFO|2027-01-10|OA-207|$495' },
        assertions: [{ type: 'field_truthy', field: 'clipboardText' }]
      }),
      makeStep(6, {
        siteId: 'desktop',
        tool: 'clipboard_paste',
        description: 'Desktop UIA: Paste itinerary into Notepad Expense Draft (Human Consent Gate #1).',
        params: { targetApp: 'notepad_export' },
        assertions: [{ type: 'field_truthy', field: 'pasted' }]
      }),
      makeStep(7, {
        siteId: 'desktop',
        tool: 'submit_form',
        description: 'Desktop UIA: Submit Enterprise Expense Reimbursement form (Human Consent Gate #2).',
        params: { formName: 'Travel_Expense_2027_Q1' },
        assertions: [{ type: 'desktop_form_submitted' }]
      }),
      makeStep(8, {
        siteId: 'compliance',
        tool: 'record_attestation',
        description: 'Browser DOM: Seal hybrid travel + desktop expense attestation on ComplianceVault.',
        params: { subject: 'hybrid_travel_expense_sync' },
        assertions: [{ type: 'attestation_recorded' }]
      })
    ];
    return { plannerUsed: 'deterministic', warnings: [], steps };
  }

  if (scenarioId === 'conference-travel-booking') {
    const maxPrice = overrides.maxPrice ?? 650;
    const steps = [
      makeStep(0, {
        siteId: 'compliance',
        tool: 'verify_manifest_trust',
        description: 'Discover & validate OAW manifests for TravelHub and ComplianceVault.',
        params: { sites: ['travelhub', 'compliance'] },
        assertions: [{ type: 'manifests_trusted' }]
      }),
      makeStep(1, {
        siteId: 'travelhub',
        tool: 'search_flights',
        description: 'Search SEA -> SFO flights for 2027-01-10 on TravelHub.',
        params: { from: 'SEA', to: 'SFO', date: '2027-01-10' },
        assertions: [{ type: 'min_matches', value: 1 }]
      }),
      makeStep(2, {
        siteId: 'travelhub',
        tool: 'filter_flights',
        description: `Filter non-stop flights priced <= $${maxPrice}.`,
        params: { nonStopOnly: true, maxPrice },
        assertions: [{ type: 'min_matches', value: 1 }, { type: 'price_lte', value: maxPrice }]
      }),
      makeStep(3, {
        siteId: 'travelhub',
        tool: 'hold_itinerary',
        description: 'Place temporary hold on the lowest-cost non-stop itinerary.',
        params: overrides.flightId ? { flightId: overrides.flightId } : {},
        assertions: [{ type: 'flight_held' }]
      }),
      makeStep(4, {
        siteId: 'compliance',
        tool: 'check_budget_policy',
        description: 'Verify held itinerary fare against TravelHub corporate budget cap.',
        params: { category: 'travel' },
        assertions: [{ type: 'policy_compliant' }]
      }),
      makeStep(5, {
        siteId: 'travelhub',
        tool: 'confirm_itinerary',
        description: 'Issue confirmed airline ticket on TravelHub (Human Consent Gate).',
        params: {},
        assertions: [{ type: 'booking_ticketed' }]
      })
    ];
    return { plannerUsed: 'deterministic', warnings: [], steps };
  }

  if (scenarioId === 'policy-violation-guard') {
    const sku = overrides.sku || 'KB-PRO-100';
    const steps = [
      makeStep(0, {
        siteId: 'compliance',
        tool: 'verify_manifest_trust',
        description: 'Verify OAW manifests for ShopFlow and ComplianceVault.',
        params: { sites: ['shopflow', 'compliance'] },
        assertions: [{ type: 'manifests_trusted' }]
      }),
      makeStep(1, {
        siteId: 'shopflow',
        tool: 'inspect_product',
        description: `Inspect product SKU ${sku} on ShopFlow.`,
        params: { sku },
        assertions: [{ type: 'field_truthy', field: 'product' }]
      }),
      makeStep(2, {
        siteId: 'shopflow',
        tool: 'add_to_cart',
        description: `Add ${sku} to ShopFlow cart.`,
        params: { sku, quantity: 1 },
        assertions: [{ type: 'cart_non_empty' }]
      }),
      makeStep(3, {
        siteId: 'compliance',
        tool: 'check_budget_policy',
        description: 'Evaluate cart against enterprise equipment budget policy.',
        params: { category: 'equipment' },
        assertions: [{ type: 'policy_compliant' }]
      }),
      makeStep(4, {
        siteId: 'shopflow',
        tool: 'commit_checkout',
        description: 'Commit payment on ShopFlow after policy clearance (Human Consent Gate).',
        params: {},
        assertions: [{ type: 'order_confirmed' }]
      })
    ];
    return { plannerUsed: 'deterministic', warnings: [], steps };
  }

  if (scenarioId === 'multi-site-price-audit') {
    const steps = [
      makeStep(0, {
        siteId: 'compliance',
        tool: 'verify_manifest_trust',
        description: 'Verify all three federated OAW site manifests (ShopFlow, TravelHub, ComplianceVault).',
        params: { sites: ['shopflow', 'travelhub', 'compliance'] },
        assertions: [{ type: 'manifests_trusted' }]
      }),
      makeStep(1, {
        siteId: 'shopflow',
        tool: 'search_catalog',
        description: 'Audit workstation hardware options under $160 on ShopFlow.',
        params: { query: '', maxPrice: 160 },
        assertions: [{ type: 'min_matches', value: 2 }]
      }),
      makeStep(2, {
        siteId: 'travelhub',
        tool: 'search_flights',
        description: 'Query SEA -> SFO flight inventory on TravelHub.',
        params: { from: 'SEA', to: 'SFO', date: '2027-01-10' },
        assertions: [{ type: 'min_matches', value: 2 }]
      }),
      makeStep(3, {
        siteId: 'travelhub',
        tool: 'filter_flights',
        description: 'Filter direct flights under $650 for benchmark pricing.',
        params: { nonStopOnly: true, maxPrice: 650 },
        assertions: [{ type: 'min_matches', value: 1 }]
      }),
      makeStep(4, {
        siteId: 'compliance',
        tool: 'record_attestation',
        description: 'Record read-only cross-site price audit attestation.',
        params: { refId: 'PRICE-AUDIT-2027', amount: 0, subject: 'multi_site_price_audit' },
        assertions: [{ type: 'attestation_recorded' }]
      })
    ];
    return { plannerUsed: 'deterministic', warnings: [], steps };
  }

  // Custom natural-language goal planner (deterministic intent + constraint extractor)
  const lower = String(goal || '').toLowerCase();
  const budgetMatch = lower.match(/\$(\d{2,4})|(\d{2,4})\s*(?:usd|dollars|元)/);
  const parsedBudget = budgetMatch ? Number(budgetMatch[1] || budgetMatch[2]) : null;
  const isTravel = /flight|travel|sfo|sea|itinerary|airline|机票|航班/.test(lower);
  const isReadOnly = /audit|compare|only search|read-only|inspect only|对比|只查/.test(lower);

  if (isTravel) {
    const cap = overrides.maxPrice ?? parsedBudget ?? 650;
    const steps = [
      makeStep(0, {
        siteId: 'compliance',
        tool: 'verify_manifest_trust',
        description: 'Verify TravelHub & ComplianceVault OAW manifests.',
        params: { sites: ['travelhub', 'compliance'] },
        assertions: [{ type: 'manifests_trusted' }]
      }),
      makeStep(1, {
        siteId: 'travelhub',
        tool: 'search_flights',
        description: 'Search SEA -> SFO flights for 2027-01-10.',
        params: { from: 'SEA', to: 'SFO', date: '2027-01-10' },
        assertions: [{ type: 'min_matches', value: 1 }]
      }),
      makeStep(2, {
        siteId: 'travelhub',
        tool: 'filter_flights',
        description: `Filter flights <= $${cap}.`,
        params: { nonStopOnly: /non-?stop|direct|直飞/.test(lower), maxPrice: cap },
        assertions: [{ type: 'min_matches', value: 1 }, { type: 'price_lte', value: cap }]
      })
    ];
    if (!isReadOnly) {
      steps.push(
        makeStep(3, {
          siteId: 'travelhub',
          tool: 'hold_itinerary',
          description: 'Hold best matching flight.',
          params: {},
          assertions: [{ type: 'flight_held' }]
        }),
        makeStep(4, {
          siteId: 'compliance',
          tool: 'check_budget_policy',
          description: 'Validate travel budget policy.',
          params: { category: 'travel' },
          assertions: [{ type: 'policy_compliant' }]
        }),
        makeStep(5, {
          siteId: 'travelhub',
          tool: 'confirm_itinerary',
          description: 'Confirm flight ticket (Human Consent Gate).',
          params: {},
          assertions: [{ type: 'booking_ticketed' }]
        })
      );
    }
    return { plannerUsed: 'deterministic-nl', warnings: [], steps };
  }

  // Default to ShopFlow procurement flow based on parsed entity
  let query = overrides.query || 'keyboard';
  if (/mouse|鼠标/.test(lower)) query = 'mouse';
  else if (/hub|dock|usb|扩展坞/.test(lower)) query = 'hub';
  else if (/keyboard|键盘/.test(lower)) query = 'keyboard';
  const maxPrice = overrides.maxPrice ?? parsedBudget ?? 180;

  const steps = [
    makeStep(0, {
      siteId: 'compliance',
      tool: 'verify_manifest_trust',
      description: 'Verify ShopFlow & ComplianceVault OAW manifests.',
      params: { sites: ['shopflow', 'compliance'] },
      assertions: [{ type: 'manifests_trusted' }]
    }),
    makeStep(1, {
      siteId: 'shopflow',
      tool: 'search_catalog',
      description: `Search ShopFlow for "${query}" <= $${maxPrice}.`,
      params: { query, maxPrice },
      assertions: [{ type: 'min_matches', value: 1 }, { type: 'price_lte', value: maxPrice }]
    })
  ];

  if (!isReadOnly) {
    steps.push(
      makeStep(2, {
        siteId: 'shopflow',
        tool: 'add_to_cart',
        description: `Add best "${query}" match to ShopFlow cart.`,
        params: {},
        assertions: [{ type: 'cart_non_empty' }]
      }),
      makeStep(3, {
        siteId: 'compliance',
        tool: 'check_budget_policy',
        description: 'Validate equipment budget policy on ComplianceVault.',
        params: { category: 'equipment' },
        assertions: [{ type: 'policy_compliant' }]
      }),
      makeStep(4, {
        siteId: 'shopflow',
        tool: 'commit_checkout',
        description: 'Commit ShopFlow checkout (Human Consent Gate).',
        params: {},
        assertions: [{ type: 'order_confirmed' }]
      }),
      makeStep(5, {
        siteId: 'compliance',
        tool: 'record_attestation',
        description: 'Record receipt attestation in ComplianceVault.',
        params: { subject: `custom_order_${query}` },
        assertions: [{ type: 'attestation_recorded' }]
      })
    );
  }

  return { plannerUsed: 'deterministic-nl', warnings: [], steps };
}

/**
 * Validate and normalize an LLM-generated plan against real site manifests.
 */
export function validateGeneratedSteps(rawSteps) {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
    return { valid: false, error: 'LLM returned empty or non-array steps.' };
  }
  const normalized = [];
  for (let i = 0; i < rawSteps.length; i++) {
    const s = rawSteps[i];
    if (!s || typeof s !== 'object') {
      return { valid: false, error: `Step ${i} is not an object.` };
    }
    const allowed = VALID_SITE_TOOLS[s.siteId];
    if (!allowed || !allowed.has(s.tool)) {
      return { valid: false, error: `Step ${i} references unsupported tool "${s.siteId}.${s.tool}".` };
    }
    normalized.push(
      makeStep(i, {
        siteId: s.siteId,
        tool: s.tool,
        description: String(s.description || `${s.siteId}.${s.tool}`),
        params: s.params && typeof s.params === 'object' ? s.params : {},
        assertions: Array.isArray(s.assertions) ? s.assertions : []
      })
    );
  }
  return { valid: true, steps: normalized };
}

/**
 * Unified Planner Entrypoint: runs deterministic mode or calls a pluggable
 * OpenAI / ModelScope-compatible LLM endpoint with schema validation & safe fallback.
 */
export async function generatePlan({
  scenarioId = null,
  goal = '',
  overrides = {},
  plannerMode = 'deterministic',
  llmConfig = {}
}) {
  if (plannerMode !== 'llm') {
    return buildDeterministicPlan({ scenarioId, goal, overrides });
  }

  const baseUrl = (
    llmConfig.baseUrl ||
    process.env.LLM_BASE_URL ||
    (process.env.MODELSCOPE_API_KEY ? MODELSCOPE_PRESET.baseUrl : '')
  ).replace(/\/+$/, '');
  const apiKey = llmConfig.apiKey || process.env.LLM_API_KEY || process.env.MODELSCOPE_API_KEY || '';
  const model = llmConfig.model || process.env.LLM_MODEL || MODELSCOPE_PRESET.model;

  if (!baseUrl || !apiKey) {
    const fallback = buildDeterministicPlan({ scenarioId, goal, overrides });
    fallback.warnings.push('LLM mode selected without LLM_API_KEY / MODELSCOPE_API_KEY; fell back cleanly to deterministic planner.');
    return fallback;
  }

  const manifests = ['shopflow', 'travelhub', 'compliance'].map((id) => getSiteManifest(id));
  const systemPrompt = [
    'You are the VeriWeb Hybrid Browser + Desktop Open Agentic Web Planner.',
    'Given the available WebMCP site manifests and Desktop UIA tools, output ONLY valid JSON: {"steps":[{siteId, tool, description, params, assertions}]}.',
    'Allowed siteId/tool pairs:',
    JSON.stringify([
      ...manifests.map((m) => ({
        siteId: m.id.replace('veriweb.site.', ''),
        surface: 'browser_dom',
        tools: m.front_agent.capabilities,
        gated: m.front_agent.consent_policy.gated_actions
      })),
      {
        siteId: 'desktop',
        surface: 'desktop_uia',
        tools: Array.from(DESKTOP_TOOLS),
        gated: Array.from(DESKTOP_GATED_TOOLS)
      }
    ])
  ].join('\n');

  try {
    const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: goal || `Execute scenario ${scenarioId}` }
        ]
      }),
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      throw new Error(`LLM HTTP ${response.status}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
    const checked = validateGeneratedSteps(parsed.steps);
    if (!checked.valid) {
      throw new Error(checked.error);
    }
    return {
      plannerUsed: `llm:${model}`,
      warnings: [],
      steps: checked.steps
    };
  } catch (err) {
    const fallback = buildDeterministicPlan({ scenarioId, goal, overrides });
    fallback.warnings.push(`LLM planner failed (${err.message}); automatically fell back to deterministic planner.`);
    return fallback;
  }
}
