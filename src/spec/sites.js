import { OAW_SPEC_VERSION } from './manifest.js';

/**
 * Three live sandboxed Open Agentic Web micro-sites:
 * 1. ShopFlow (E-Commerce Catalog & Checkout)
 * 2. TravelHub (Flight Search & Itinerary Booking)
 * 3. ComplianceVault (Enterprise Budget Policy & Receipt Attestation Registry)
 *
 * Each site publishes:
 * - Real HTML page (served at /sites/<id>)
 * - Spec-compliant agent-manifest.json (/sites/<id>/agent-manifest.json)
 * - Portable network.json (/sites/<id>/network.json)
 * - Deterministic WebMCP + DOM action handlers operating on isolated per-run state.
 */

export const INITIAL_SHOPFLOW_CATALOG = [
  {
    sku: 'KB-MECH-75',
    title: 'KeyForge 75 Silent Mechanical Keyboard',
    category: 'keyboard',
    price: 149,
    rating: 4.8,
    inStock: true,
    tags: ['mechanical', 'keyboard', 'quiet', 'ergonomic']
  },
  {
    sku: 'KB-PRO-100',
    title: 'TitanPro Custom Aluminum Keyboard',
    category: 'keyboard',
    price: 420,
    rating: 4.9,
    inStock: true,
    tags: ['mechanical', 'keyboard', 'flagship', 'premium']
  },
  {
    sku: 'KB-SLIM-60',
    title: 'AeroType 60 Wireless Keyboard',
    category: 'keyboard',
    price: 119,
    rating: 4.5,
    inStock: true,
    tags: ['mechanical', 'keyboard', 'compact', 'wireless']
  },
  {
    sku: 'MS-ERGO-S1',
    title: 'GlideSilent Ergonomic Vertical Mouse',
    category: 'mouse',
    price: 78,
    rating: 4.7,
    inStock: true,
    tags: ['mouse', 'quiet', 'ergonomic', 'wireless']
  },
  {
    sku: 'HUB-USB4-9',
    title: 'DockMatrix USB4 9-in-1 Workstation Hub',
    category: 'accessory',
    price: 129,
    rating: 4.6,
    inStock: true,
    tags: ['hub', 'usb', 'dock', 'workstation']
  }
];

export const INITIAL_TRAVELHUB_FLIGHTS = [
  {
    flightId: 'OA-207',
    airline: 'OpenAir Pacific',
    from: 'SEA',
    to: 'SFO',
    date: '2027-01-10',
    nonStop: true,
    price: 495,
    durationMin: 125,
    seatsLeft: 7
  },
  {
    flightId: 'OA-412',
    airline: 'OpenAir Pacific',
    from: 'SEA',
    to: 'SFO',
    date: '2027-01-10',
    nonStop: true,
    price: 610,
    durationMin: 118,
    seatsLeft: 4
  },
  {
    flightId: 'SK-889',
    airline: 'SkyBridge Express',
    from: 'SEA',
    to: 'SFO',
    date: '2027-01-10',
    nonStop: false,
    price: 380,
    durationMin: 265,
    seatsLeft: 12
  },
  {
    flightId: 'LX-901',
    airline: 'LuxeJet Direct',
    from: 'SEA',
    to: 'SFO',
    date: '2027-01-10',
    nonStop: true,
    price: 890,
    durationMin: 115,
    seatsLeft: 2
  }
];

export function createInitialSandboxState(overrides = {}) {
  return {
    budgetPolicy: {
      equipmentLimit: overrides.equipmentLimit ?? 200,
      travelLimit: overrides.travelLimit ?? 650,
      requireReceiptAttestation: true,
      approvedTier: overrides.approvedTier ?? 'standard'
    },
    shopflow: {
      currentQuery: '',
      maxPriceFilter: null,
      visibleSkus: INITIAL_SHOPFLOW_CATALOG.map((p) => p.sku),
      selectedSku: null,
      cart: [],
      orders: []
    },
    travelhub: {
      route: { from: 'SEA', to: 'SFO', date: '2027-01-10' },
      nonStopOnly: false,
      maxPriceFilter: null,
      visibleFlightIds: INITIAL_TRAVELHUB_FLIGHTS.map((f) => f.flightId),
      heldFlightId: null,
      confirmedBookings: []
    },
    compliance: {
      policyChecks: [],
      attestations: [],
      verifiedSites: []
    }
  };
}

export function getSiteManifest(siteId, origin = 'http://localhost:4173') {
  const configs = {
    shopflow: {
      name: 'ShopFlow Commerce',
      description: 'Open Agentic Web e-commerce storefront with WebMCP catalog search, cart mutations, and consent-gated checkout.',
      frontId: 'shopflow.front',
      capabilities: ['search_catalog', 'inspect_product', 'add_to_cart', 'commit_checkout'],
      gated: ['commit_checkout'],
      tools: [
        { name: 'search_catalog', risk: 'low', selector: '#shop-search-form' },
        { name: 'inspect_product', risk: 'low', selector: '[data-sku]' },
        { name: 'add_to_cart', risk: 'medium', selector: '#btn-add-cart' },
        { name: 'commit_checkout', risk: 'financial', selector: '#btn-commit-checkout' }
      ]
    },
    travelhub: {
      name: 'TravelHub Itinerary',
      description: 'Open Agentic Web flight search and itinerary booking portal with structured WebMCP filters and consent-gated ticketing.',
      frontId: 'travelhub.front',
      capabilities: ['search_flights', 'filter_flights', 'hold_itinerary', 'confirm_itinerary'],
      gated: ['confirm_itinerary'],
      tools: [
        { name: 'search_flights', risk: 'low', selector: '#flight-search-form' },
        { name: 'filter_flights', risk: 'low', selector: '#flight-filters' },
        { name: 'hold_itinerary', risk: 'medium', selector: '#btn-hold-flight' },
        { name: 'confirm_itinerary', risk: 'financial', selector: '#btn-confirm-booking' }
      ]
    },
    compliance: {
      name: 'ComplianceVault Trust Registry',
      description: 'NANDA-aligned enterprise budget policy oracle and cryptographic receipt attestation registry.',
      frontId: 'compliance.front',
      capabilities: ['check_budget_policy', 'verify_manifest_trust', 'record_attestation'],
      gated: [],
      tools: [
        { name: 'check_budget_policy', risk: 'low', selector: '#policy-evaluator' },
        { name: 'verify_manifest_trust', risk: 'low', selector: '#trust-verifier' },
        { name: 'record_attestation', risk: 'low', selector: '#attestation-ledger' }
      ]
    }
  };

  const cfg = configs[siteId];
  if (!cfg) return null;

  return {
    spec_version: OAW_SPEC_VERSION,
    id: `veriweb.site.${siteId}`,
    site: {
      name: cfg.name,
      origin: `${origin}/sites/${siteId}`,
      description: cfg.description,
      license: 'MIT'
    },
    front_agent: {
      id: cfg.frontId,
      name: `${cfg.name} Agent`,
      network_ref: `/sites/${siteId}/network.json`,
      protocol: 'webmcp/1.0',
      capabilities: cfg.capabilities,
      tools: cfg.tools,
      consent_policy: {
        mode: 'explicit_human_approval',
        gated_actions: cfg.gated
      }
    },
    networks: [
      {
        id: `${siteId}.network`,
        title: `${cfg.name} Agent Network`,
        path: `/sites/${siteId}/network.json`,
        protocol: 'webmcp/1.0'
      }
    ],
    trust: {
      discovery_protocol: 'nanda-registry/0.1',
      attestation_endpoint: `${origin}/sites/compliance`,
      cors_policy: 'open-agentic-cors',
      human_consent_required_for: cfg.gated
    }
  };
}

export function getSiteNetwork(siteId, origin = 'http://localhost:4173') {
  const manifest = getSiteManifest(siteId, origin);
  if (!manifest) return null;
  return {
    spec_version: OAW_SPEC_VERSION,
    network_id: `${siteId}.network`,
    entry_agent: manifest.front_agent.id,
    agents: [
      {
        id: manifest.front_agent.id,
        role: `${siteId}_front_agent`,
        site_origin: manifest.site.origin,
        protocol: 'webmcp/1.0',
        tools: manifest.front_agent.capabilities
      }
    ],
    edges: [],
    consent_gates: manifest.front_agent.consent_policy.gated_actions.map((tool) => ({
      agent_id: manifest.front_agent.id,
      tool,
      risk_level: 'financial',
      reason: `High-impact site action "${tool}" requires explicit human consent.`
    }))
  };
}

/**
 * Render a clean standalone HTML page for each live micro-site so judges can inspect
 * the actual agentic web page + embedded <link rel="agent-manifest"> tag in a browser.
 */
export function renderSiteHtml(siteId) {
  if (siteId === 'shopflow') {
    const items = INITIAL_SHOPFLOW_CATALOG.map(
      (p) =>
        `<article class="card" data-sku="${p.sku}" data-price="${p.price}">
          <div class="sku">${p.sku}</div>
          <h3>${p.title}</h3>
          <p class="meta">$${p.price} &middot; Rating ${p.rating}/5 &middot; ${p.inStock ? 'In Stock' : 'Out'}</p>
          <div class="tags">${p.tags.map((t) => `<span>${t}</span>`).join('')}</div>
        </article>`
    ).join('\n');
    return siteHtmlShell(
      'ShopFlow Commerce — Open Agentic Web Storefront',
      '/sites/shopflow/agent-manifest.json',
      `<header><h1>ShopFlow Commerce</h1><p>OAW-Compliant Storefront &middot; WebMCP tools: <code>search_catalog</code>, <code>inspect_product</code>, <code>add_to_cart</code>, <code>commit_checkout</code></p></header>
       <form id="shop-search-form"><input name="query" placeholder="Search hardware..." /><input name="maxPrice" type="number" placeholder="Max $" /></form>
       <section id="catalog-grid">${items}</section>
       <div class="actions"><button id="btn-add-cart">Add to Cart</button><button id="btn-commit-checkout" data-risk="financial">Commit Checkout (Consent Gated)</button></div>`
    );
  }

  if (siteId === 'travelhub') {
    const rows = INITIAL_TRAVELHUB_FLIGHTS.map(
      (f) =>
        `<tr data-flight="${f.flightId}" data-price="${f.price}" data-nonstop="${f.nonStop}">
          <td><code>${f.flightId}</code></td>
          <td>${f.airline}</td>
          <td>${f.from} &rarr; ${f.to} (${f.date})</td>
          <td>${f.nonStop ? 'Non-stop' : '1 Stop'} (${f.durationMin}m)</td>
          <td><strong>$${f.price}</strong></td>
        </tr>`
    ).join('\n');
    return siteHtmlShell(
      'TravelHub Itinerary — Open Agentic Web Travel Portal',
      '/sites/travelhub/agent-manifest.json',
      `<header><h1>TravelHub Itinerary</h1><p>OAW-Compliant Flight Portal &middot; WebMCP tools: <code>search_flights</code>, <code>filter_flights</code>, <code>hold_itinerary</code>, <code>confirm_itinerary</code></p></header>
       <form id="flight-search-form"><input name="from" value="SEA" /><input name="to" value="SFO" /><input name="date" value="2027-01-10" /></form>
       <div id="flight-filters"><label><input type="checkbox" name="nonStopOnly" /> Non-stop only</label></div>
       <table><thead><tr><th>Flight</th><th>Airline</th><th>Route</th><th>Duration</th><th>Price</th></tr></thead><tbody>${rows}</tbody></table>
       <div class="actions"><button id="btn-hold-flight">Hold Itinerary</button><button id="btn-confirm-booking" data-risk="financial">Confirm Booking (Consent Gated)</button></div>`
    );
  }

  if (siteId === 'compliance') {
    return siteHtmlShell(
      'ComplianceVault — NANDA Trust & Budget Policy Registry',
      '/sites/compliance/agent-manifest.json',
      `<header><h1>ComplianceVault Trust Registry</h1><p>NANDA-Aligned Policy Oracle &amp; Cryptographic Receipt Ledger &middot; WebMCP tools: <code>check_budget_policy</code>, <code>verify_manifest_trust</code>, <code>record_attestation</code></p></header>
       <section id="policy-evaluator"><h3>Active Enterprise Policy</h3><ul><li>Equipment spending cap: <strong>$200</strong> (Standard Tier)</li><li>Conference travel cap: <strong>$650</strong> (Non-stop preferred)</li><li>Receipt attestation required for all financial commits</li></ul></section>
       <section id="trust-verifier"><h3>Manifest Trust Verification</h3><p>Verifies <code>spec_version</code>, <code>front_agent</code>, <code>networks</code>, and <code>consent_policy</code>.</p></section>
       <section id="attestation-ledger"><h3>Attestation Log</h3><p>Append-only SHA-256 receipt records bound to VeriWeb step ledger hashes.</p></section>`
    );
  }

  return null;
}

function siteHtmlShell(title, manifestHref, body) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
  <link rel="agent-manifest" href="${manifestHref}" type="application/json" />
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f141c; color: #e6edf3; max-width: 920px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.5; }
    header { border-bottom: 1px solid #263140; padding-bottom: 1rem; margin-bottom: 1.5rem; }
    h1 { margin: 0 0 .35rem; font-size: 1.5rem; }
    code { background: #1a2330; padding: .15rem .4rem; border-radius: 4px; color: #79c0ff; }
    #catalog-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1rem; margin: 1rem 0; }
    .card { background: #161d27; border: 1px solid #263140; border-radius: 8px; padding: 1rem; }
    .sku { font-size: .75rem; color: #8b949e; font-family: monospace; }
    .tags span { display: inline-block; font-size: .72rem; background: #1f2b3a; color: #a5d6ff; padding: .15rem .45rem; border-radius: 999px; margin-right: .3rem; }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; background: #161d27; }
    th, td { border: 1px solid #263140; padding: .6rem .75rem; text-align: left; }
    .actions { display: flex; gap: .75rem; margin-top: 1.25rem; }
    button { background: #238636; color: #fff; border: 0; padding: .55rem 1rem; border-radius: 6px; cursor: pointer; }
    button[data-risk="financial"] { background: #b65d00; }
    a { color: #79c0ff; }
  </style>
</head>
<body>
  <nav style="margin-bottom:1rem;font-size:.85rem;"><a href="/">&larr; Back to VeriWeb Workbench</a> &middot; <a href="${manifestHref}">View agent-manifest.json</a></nav>
  ${body}
</body>
</html>`;
}

/**
 * Execute a structured WebMCP / DOM action against the isolated per-run sandbox state.
 * Mutates a cloned state deterministically and returns the DOM snapshot + extracted data.
 */
export function executeSiteAction(state, step, origin = 'http://localhost:4173') {
  const nextState = structuredClone(state);
  const { siteId, tool, params = {} } = step;

  if (siteId === 'shopflow') {
    if (tool === 'search_catalog') {
      const q = String(params.query || '').toLowerCase();
      const maxPrice = params.maxPrice != null ? Number(params.maxPrice) : null;
      const matches = INITIAL_SHOPFLOW_CATALOG.filter((item) => {
        const textMatch =
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.tags.some((t) => q.includes(t) || t.includes(q));
        const priceMatch = maxPrice == null || item.price <= maxPrice;
        return textMatch && priceMatch;
      }).sort((a, b) => b.rating - a.rating || a.price - b.price);

      nextState.shopflow.currentQuery = q;
      nextState.shopflow.maxPriceFilter = maxPrice;
      nextState.shopflow.visibleSkus = matches.map((m) => m.sku);

      return {
        ok: true,
        nextState,
        domSelector: '#shop-search-form',
        domSnapshot: {
          page: '/sites/shopflow',
          visibleCount: matches.length,
          visibleSkus: nextState.shopflow.visibleSkus,
          topCandidate: matches[0] || null
        },
        extracted: {
          matchCount: matches.length,
          candidates: matches,
          recommendedSku: matches[0]?.sku || null,
          recommendedPrice: matches[0]?.price ?? null
        }
      };
    }

    if (tool === 'inspect_product') {
      const targetSku = params.sku || nextState.shopflow.visibleSkus[0];
      const product = INITIAL_SHOPFLOW_CATALOG.find((p) => p.sku === targetSku);
      if (!product) {
        return {
          ok: false,
          error: `Product SKU "${targetSku}" not found in ShopFlow DOM.`,
          nextState,
          domSelector: `[data-sku="${targetSku}"]`,
          domSnapshot: { page: '/sites/shopflow', selectedSku: null },
          extracted: { found: false }
        };
      }
      nextState.shopflow.selectedSku = product.sku;
      return {
        ok: true,
        nextState,
        domSelector: `[data-sku="${product.sku}"]`,
        domSnapshot: {
          page: `/sites/shopflow#${product.sku}`,
          selectedSku: product.sku,
          price: product.price,
          inStock: product.inStock
        },
        extracted: { product }
      };
    }

    if (tool === 'add_to_cart') {
      const targetSku = params.sku || nextState.shopflow.selectedSku || nextState.shopflow.visibleSkus[0];
      const product = INITIAL_SHOPFLOW_CATALOG.find((p) => p.sku === targetSku);
      if (!product) {
        return {
          ok: false,
          error: `Cannot add unknown SKU "${targetSku}" to cart.`,
          nextState,
          domSelector: '#btn-add-cart',
          domSnapshot: { page: '/sites/shopflow', cartCount: nextState.shopflow.cart.length },
          extracted: {}
        };
      }
      const qty = Math.max(1, Number(params.quantity || 1));
      const existing = nextState.shopflow.cart.find((c) => c.sku === product.sku);
      if (existing) existing.quantity += qty;
      else nextState.shopflow.cart.push({ sku: product.sku, title: product.title, unitPrice: product.price, quantity: qty });
      const cartTotal = nextState.shopflow.cart.reduce((sum, c) => sum + c.unitPrice * c.quantity, 0);

      return {
        ok: true,
        nextState,
        domSelector: '#btn-add-cart',
        domSnapshot: {
          page: '/sites/shopflow/cart',
          cartItems: nextState.shopflow.cart.map((c) => `${c.sku}x${c.quantity}`),
          cartTotal
        },
        extracted: { sku: product.sku, cartTotal, itemCount: nextState.shopflow.cart.length }
      };
    }

    if (tool === 'commit_checkout') {
      if (nextState.shopflow.cart.length === 0) {
        return {
          ok: false,
          error: 'Checkout rejected: ShopFlow cart is empty.',
          nextState,
          domSelector: '#btn-commit-checkout',
          domSnapshot: { page: '/sites/shopflow/cart', cartCount: 0 },
          extracted: {}
        };
      }
      const total = nextState.shopflow.cart.reduce((sum, c) => sum + c.unitPrice * c.quantity, 0);
      const orderId = `ORD-SF-${String(nextState.shopflow.orders.length + 1).padStart(4, '0')}`;
      const order = {
        orderId,
        items: structuredClone(nextState.shopflow.cart),
        total,
        status: 'confirmed'
      };
      nextState.shopflow.orders.push(order);
      nextState.shopflow.cart = [];
      return {
        ok: true,
        nextState,
        domSelector: '#btn-commit-checkout',
        domSnapshot: {
          page: `/sites/shopflow/order/${orderId}`,
          orderId,
          total,
          status: 'confirmed'
        },
        extracted: { orderId, total, status: 'confirmed' }
      };
    }
  }

  if (siteId === 'travelhub') {
    if (tool === 'search_flights') {
      const from = String(params.from || 'SEA').toUpperCase();
      const to = String(params.to || 'SFO').toUpperCase();
      const date = String(params.date || '2027-01-10');
      const matches = INITIAL_TRAVELHUB_FLIGHTS.filter((f) => f.from === from && f.to === to && f.date === date);
      nextState.travelhub.route = { from, to, date };
      nextState.travelhub.visibleFlightIds = matches.map((f) => f.flightId);
      return {
        ok: true,
        nextState,
        domSelector: '#flight-search-form',
        domSnapshot: {
          page: '/sites/travelhub',
          route: `${from}->${to}@${date}`,
          visibleFlightIds: nextState.travelhub.visibleFlightIds
        },
        extracted: { count: matches.length, flights: matches }
      };
    }

    if (tool === 'filter_flights') {
      const nonStopOnly = Boolean(params.nonStopOnly);
      const maxPrice = params.maxPrice != null ? Number(params.maxPrice) : null;
      const matches = INITIAL_TRAVELHUB_FLIGHTS.filter((f) => {
        const stopOk = !nonStopOnly || f.nonStop;
        const priceOk = maxPrice == null || f.price <= maxPrice;
        return stopOk && priceOk;
      }).sort((a, b) => a.price - b.price || a.durationMin - b.durationMin);

      nextState.travelhub.nonStopOnly = nonStopOnly;
      nextState.travelhub.maxPriceFilter = maxPrice;
      nextState.travelhub.visibleFlightIds = matches.map((f) => f.flightId);

      return {
        ok: true,
        nextState,
        domSelector: '#flight-filters',
        domSnapshot: {
          page: '/sites/travelhub',
          nonStopOnly,
          maxPrice,
          visibleFlightIds: nextState.travelhub.visibleFlightIds
        },
        extracted: {
          count: matches.length,
          bestFlight: matches[0] || null,
          flights: matches
        }
      };
    }

    if (tool === 'hold_itinerary') {
      const targetId = params.flightId || nextState.travelhub.visibleFlightIds[0];
      const flight = INITIAL_TRAVELHUB_FLIGHTS.find((f) => f.flightId === targetId);
      if (!flight) {
        return {
          ok: false,
          error: `Flight "${targetId}" not found in TravelHub DOM.`,
          nextState,
          domSelector: '#btn-hold-flight',
          domSnapshot: { page: '/sites/travelhub', heldFlightId: null },
          extracted: {}
        };
      }
      nextState.travelhub.heldFlightId = flight.flightId;
      return {
        ok: true,
        nextState,
        domSelector: '#btn-hold-flight',
        domSnapshot: {
          page: `/sites/travelhub/hold/${flight.flightId}`,
          heldFlightId: flight.flightId,
          price: flight.price
        },
        extracted: { flight }
      };
    }

    if (tool === 'confirm_itinerary') {
      const targetId = params.flightId || nextState.travelhub.heldFlightId;
      const flight = INITIAL_TRAVELHUB_FLIGHTS.find((f) => f.flightId === targetId);
      if (!flight) {
        return {
          ok: false,
          error: 'No held itinerary available to confirm.',
          nextState,
          domSelector: '#btn-confirm-booking',
          domSnapshot: { page: '/sites/travelhub', confirmed: false },
          extracted: {}
        };
      }
      const pnr = `PNR-TH-${String(nextState.travelhub.confirmedBookings.length + 1).padStart(4, '0')}`;
      const booking = { pnr, flightId: flight.flightId, price: flight.price, status: 'ticketed' };
      nextState.travelhub.confirmedBookings.push(booking);
      nextState.travelhub.heldFlightId = null;
      return {
        ok: true,
        nextState,
        domSelector: '#btn-confirm-booking',
        domSnapshot: {
          page: `/sites/travelhub/ticket/${pnr}`,
          pnr,
          flightId: flight.flightId,
          price: flight.price,
          status: 'ticketed'
        },
        extracted: booking
      };
    }
  }

  if (siteId === 'compliance') {
    if (tool === 'check_budget_policy') {
      const category = params.category || 'equipment';
      let amount = params.amount != null ? Number(params.amount) : null;
      if (amount == null && category === 'equipment') {
        const cartTotal = nextState.shopflow.cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0);
        const sel = INITIAL_SHOPFLOW_CATALOG.find((p) => p.sku === nextState.shopflow.selectedSku);
        amount = cartTotal || sel?.price || 0;
      }
      if (amount == null && category === 'travel') {
        const held = INITIAL_TRAVELHUB_FLIGHTS.find((f) => f.flightId === nextState.travelhub.heldFlightId);
        amount = held?.price || 0;
      }
      const limit = category === 'travel' ? nextState.budgetPolicy.travelLimit : nextState.budgetPolicy.equipmentLimit;
      const compliant = amount <= limit;
      const record = {
        category,
        amount,
        limit,
        approvedTier: nextState.budgetPolicy.approvedTier,
        compliant,
        reason: compliant
          ? `Amount $${amount} is within ${category} policy cap ($${limit}).`
          : `POLICY_LIMIT_EXCEEDED: $${amount} exceeds ${category} cap ($${limit}).`
      };
      nextState.compliance.policyChecks.push(record);

      return {
        ok: compliant,
        error: compliant ? undefined : record.reason,
        nextState,
        domSelector: '#policy-evaluator',
        domSnapshot: {
          page: '/sites/compliance#policy',
          lastCheck: record
        },
        extracted: record
      };
    }

    if (tool === 'verify_manifest_trust') {
      const targetSites = Array.isArray(params.sites) ? params.sites : ['shopflow', 'travelhub', 'compliance'];
      const results = targetSites.map((s) => {
        const m = getSiteManifest(s, origin);
        return {
          siteId: s,
          specVersion: m?.spec_version || null,
          frontAgent: m?.front_agent?.id || null,
          consentGatedActions: m?.trust?.human_consent_required_for || [],
          trusted: Boolean(m && m.spec_version === OAW_SPEC_VERSION)
        };
      });
      nextState.compliance.verifiedSites = results;
      const allTrusted = results.every((r) => r.trusted);
      return {
        ok: allTrusted,
        error: allTrusted ? undefined : 'One or more target sites failed Open Agentic Web manifest verification.',
        nextState,
        domSelector: '#trust-verifier',
        domSnapshot: {
          page: '/sites/compliance#trust',
          verifiedCount: results.filter((r) => r.trusted).length,
          sites: results.map((r) => r.siteId)
        },
        extracted: { allTrusted, results }
      };
    }

    if (tool === 'record_attestation') {
      const latestOrder = nextState.shopflow.orders[nextState.shopflow.orders.length - 1];
      const latestBooking = nextState.travelhub.confirmedBookings[nextState.travelhub.confirmedBookings.length - 1];
      const refId = params.refId || latestOrder?.orderId || latestBooking?.pnr || 'AUDIT-REPORT-001';
      const amount = params.amount ?? latestOrder?.total ?? latestBooking?.price ?? 0;
      const attestation = {
        attestationId: `ATT-${String(nextState.compliance.attestations.length + 1).padStart(4, '0')}`,
        refId,
        amount,
        subject: params.subject || 'multi_site_workflow_completion',
        status: 'attested'
      };
      nextState.compliance.attestations.push(attestation);
      return {
        ok: true,
        nextState,
        domSelector: '#attestation-ledger',
        domSnapshot: {
          page: '/sites/compliance#attestations',
          attestationCount: nextState.compliance.attestations.length,
          latestAttestationId: attestation.attestationId
        },
        extracted: attestation
      };
    }
  }

  return {
    ok: false,
    error: `Unknown site/tool pair: ${siteId}.${tool}`,
    nextState,
    domSelector: 'body',
    domSnapshot: { page: `/sites/${siteId}` },
    extracted: {}
  };
}
