import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VeriWebEngine } from './runtime/engine.js';
import { verifyLedger } from './runtime/ledger.js';
import {
  buildRootManifest,
  buildRootNetwork,
  validateAgentManifest,
  validateAgentNetwork
} from './spec/manifest.js';
import { getSiteManifest, getSiteNetwork, renderSiteHtml } from './spec/sites.js';
import { runBenchmarkSuite } from './bench/benchmark.js';
import { probeLiveUrl } from './runtime/live_adapter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) {
      throw new Error('Request payload too large (>2MB).');
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  });
  res.end(html);
}

/**
 * Create a VeriWeb HTTP Server instance (exported for clean testing on ephemeral ports).
 */
export function createVeriWebServer(options = {}) {
  const defaultOrigin = options.origin || `http://localhost:${options.port || 4173}`;
  const engine = options.engine || new VeriWebEngine({ origin: defaultOrigin });

  // Seed one initial ready demo run if requested (default true for server UX, false in unit tests if desired)
  let seeded = false;
  async function ensureSeedRun() {
    if (seeded || options.seedDemo === false) return;
    seeded = true;
    if (engine.runs.size === 0) {
      await engine.createRun({ scenarioId: 'cross-site-procurement' });
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type'
        });
        res.end();
        return;
      }

      const host = req.headers.host || 'localhost:4173';
      const origin = `http://${host}`;
      engine.origin = origin;
      const url = new URL(req.url || '/', origin);
      const pathname = url.pathname;

      // 1. Open Agentic Web Spec Well-Known & Network Routes
      if (req.method === 'GET' && (pathname === '/.well-known/agent-manifest.json' || pathname === '/agent-manifest.json')) {
        return sendJson(res, 200, buildRootManifest(origin));
      }
      if (req.method === 'GET' && pathname === '/networks/veriweb.network.json') {
        return sendJson(res, 200, buildRootNetwork(origin));
      }

      // 2. Three Live Sandboxed Agentic Micro-Sites
      const siteMatch = pathname.match(/^\/sites\/(shopflow|travelhub|compliance)(?:\/(agent-manifest\.json|network\.json))?\/?$/);
      if (req.method === 'GET' && siteMatch) {
        const [, siteId, artifact] = siteMatch;
        if (!artifact) {
          const html = renderSiteHtml(siteId);
          return html ? sendHtml(res, 200, html) : sendJson(res, 404, { error: 'Site not found' });
        }
        if (artifact === 'agent-manifest.json') {
          return sendJson(res, 200, getSiteManifest(siteId, origin));
        }
        if (artifact === 'network.json') {
          return sendJson(res, 200, getSiteNetwork(siteId, origin));
        }
      }

      // 3. REST API
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          service: 'veriweb-agentic-runtime',
          specVersion: 'oaw-mvp/0.2',
          hybridContract: engine.getHybridContract(),
          runs: engine.runs.size,
          planner: engine.getPlannerConfigPublic()
        });
      }

      if (pathname === '/api/hybrid/contract' && req.method === 'GET') {
        return sendJson(res, 200, engine.getHybridContract());
      }

      if (pathname === '/api/scenarios' && req.method === 'GET') {
        return sendJson(res, 200, { scenarios: engine.listScenarios() });
      }

      if (pathname === '/api/policies' && req.method === 'GET') {
        const policies = await engine.listPolicyPacks();
        return sendJson(res, 200, { policies });
      }

      if (pathname === '/api/planner/config') {
        if (req.method === 'GET') {
          return sendJson(res, 200, engine.getPlannerConfigPublic());
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          return sendJson(res, 200, engine.setPlannerConfig(body));
        }
      }

      if (pathname === '/api/manifest/validate' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const type = body.type || 'manifest';
        const doc = body.document !== undefined ? body.document : body;
        const result = type === 'network' ? validateAgentNetwork(doc) : validateAgentManifest(doc);
        return sendJson(res, 200, { type, ...result });
      }

      if (pathname === '/api/benchmark' && (req.method === 'GET' || req.method === 'POST')) {
        const report = await runBenchmarkSuite();
        return sendJson(res, 200, report);
      }

      if (pathname === '/api/live/probe' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const serverPort = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
        const allowedLocalPorts = Array.isArray(body.allowedLocalPorts)
          ? body.allowedLocalPorts
          : [serverPort];
        const probe = await probeLiveUrl(body.targetUrl || body.url || '', {
          allowLocalhost: body.allowLocalhost !== false,
          allowedLocalPorts,
          allowedDomains: Array.isArray(body.allowedDomains) ? body.allowedDomains : []
        });
        return sendJson(res, 200, probe);
      }

      if (pathname === '/api/live/audit' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const serverPort = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
        const allowedLocalPorts = Array.isArray(body.allowedLocalPorts)
          ? body.allowedLocalPorts
          : [serverPort];
        const result = await engine.createLiveAuditRun({
          targetUrl: body.targetUrl || body.url || '',
          allowLocalhost: body.allowLocalhost !== false,
          allowedLocalPorts,
          allowedDomains: Array.isArray(body.allowedDomains) ? body.allowedDomains : [],
          autoRun: body.autoRun !== false
        });
        return sendJson(res, 201, result);
      }

      if (pathname === '/api/runs' && req.method === 'GET') {
        await ensureSeedRun();
        return sendJson(res, 200, { runs: engine.listRuns() });
      }

      if (pathname === '/api/runs' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const run = await engine.createRun({
          scenarioId: body.scenarioId || null,
          goal: body.goal || '',
          plannerMode: body.plannerMode || 'deterministic',
          policyPack: body.policyPack || null,
          policyOverrides: body.policyOverrides || {},
          planOverrides: body.planOverrides || {}
        });
        return sendJson(res, 201, { run });
      }

      if (pathname === '/api/runs/import' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const imported = engine.importBundle(body.bundle || body);
        return sendJson(res, 201, imported);
      }

      const runRoute = pathname.match(/^\/api\/runs\/([^/]+)(?:\/(step|run-all|pause|consent|fork|replay|verify|export|certificate))?$/);
      if (runRoute) {
        const [, runId, action] = runRoute;

        if (!action && req.method === 'GET') {
          const run = engine.getRun(runId);
          return sendJson(res, 200, { run, integrity: verifyLedger(run.ledger) });
        }

        if (action === 'step' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const result = engine.stepRun(runId, { autoApproveConsent: Boolean(body.autoApproveConsent) });
          return sendJson(res, 200, result);
        }

        if (action === 'run-all' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const result = engine.runAll(runId, { autoApproveConsent: Boolean(body.autoApproveConsent) });
          return sendJson(res, 200, result);
        }

        if (action === 'pause' && req.method === 'POST') {
          const run = engine.pauseRun(runId);
          return sendJson(res, 200, { run });
        }

        if (action === 'consent' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const result = engine.resolveConsent(runId, {
            decision: body.decision || 'approved',
            note: body.note || '',
            continueAfter: Boolean(body.continueAfter)
          });
          return sendJson(res, 200, result);
        }

        if (action === 'fork' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const forked = engine.forkRun(runId, {
            fromStepIndex: body.fromStepIndex,
            policyOverrides: body.policyOverrides || {},
            stepParamOverrides: body.stepParamOverrides || {},
            newGoal: body.newGoal || null
          });
          return sendJson(res, 201, { run: forked });
        }

        if (action === 'replay' && req.method === 'POST') {
          const report = engine.replayRun(runId);
          return sendJson(res, 200, report);
        }

        if (action === 'verify' && req.method === 'GET') {
          const run = engine.getRun(runId);
          return sendJson(res, 200, verifyLedger(run.ledger));
        }

        if (action === 'export' && req.method === 'GET') {
          const bundle = engine.exportBundle(runId);
          return sendJson(res, 200, bundle);
        }

        if (action === 'certificate' && req.method === 'GET') {
          const format = url.searchParams.get('format') || 'json';
          const lang = url.searchParams.get('lang') === 'zh' ? 'zh' : 'en';
          const { certificate, html } = engine.exportCertificate(runId, { lang });
          if (format === 'html') {
            return sendHtml(res, 200, html);
          }
          return sendJson(res, 200, { certificate, html });
        }
      }

      // 4. Serve Pitch Deck & docs assets (pitch_slides.html, architecture.svg)
      if (req.method === 'GET' && (pathname === '/pitch_slides.html' || pathname === '/docs/pitch_slides.html')) {
        const deckPath = path.resolve(__dirname, '../docs/pitch_slides.html');
        const deckHtml = await fs.readFile(deckPath, 'utf8');
        return sendHtml(res, 200, deckHtml);
      }
      if (req.method === 'GET' && (pathname === '/architecture.svg' || pathname === '/docs/architecture.svg')) {
        const archPath = path.resolve(__dirname, '../docs/architecture.svg');
        const archSvg = await fs.readFile(archPath);
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
        res.end(archSvg);
        return;
      }

      // 5. Static Workbench UI Assets
      const safePath = pathname === '/' ? '/index.html' : pathname;
      const resolved = path.resolve(PUBLIC_DIR, '.' + safePath);
      if (resolved.startsWith(PUBLIC_DIR)) {
        try {
          const stat = await fs.stat(resolved);
          if (stat.isFile()) {
            const ext = path.extname(resolved);
            const content = await fs.readFile(resolved);
            res.writeHead(200, {
              'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
              'Cache-Control': 'no-store'
            });
            res.end(content);
            return;
          }
        } catch {
          // Fall through to 404
        }
      }

      sendJson(res, 404, { error: `Route not found: ${req.method} ${pathname}` });
    } catch (err) {
      const status = /not found/i.test(err.message) ? 404 : 400;
      sendJson(res, status, { error: err.message });
    }
  });

  return { server, engine };
}

const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/server.js');
if (isMain) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '127.0.0.1';
  const { server } = createVeriWebServer({ port, origin: `http://${host}:${port}` });
  server.listen(port, host, () => {
    console.log(`VeriWeb Open Agentic Web Runtime listening on http://${host}:${port}`);
    console.log(`  Workbench UI:      http://${host}:${port}/`);
    console.log(`  OAW Manifest:      http://${host}:${port}/.well-known/agent-manifest.json`);
    console.log(`  Agent Network:     http://${host}:${port}/networks/veriweb.network.json`);
    console.log(`  Federated Sites:   /sites/shopflow, /sites/travelhub, /sites/compliance`);
  });
}
