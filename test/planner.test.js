import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generatePlan, validateGeneratedSteps } from '../src/runtime/planner.js';

test('Deterministic planner builds valid plans for scenarios and custom NL goals', async () => {
  const proc = await generatePlan({ scenarioId: 'cross-site-procurement' });
  assert.equal(proc.plannerUsed, 'deterministic');
  assert.equal(proc.steps.length, 6);
  assert.equal(proc.steps[4].requiresConsent, true);

  const customMouse = await generatePlan({
    goal: 'Find a quiet ergonomic mouse under $90 on ShopFlow and checkout'
  });
  assert.equal(customMouse.plannerUsed, 'deterministic-nl');
  assert.equal(customMouse.steps[1].params.query, 'mouse');
  assert.equal(customMouse.steps[1].params.maxPrice, 90);

  const customTravel = await generatePlan({
    goal: 'Search direct flights to SFO under $550 and only compare'
  });
  assert.equal(customTravel.steps.length, 3);
  assert.equal(customTravel.steps[2].params.nonStopOnly, true);
  assert.equal(customTravel.steps[2].params.maxPrice, 550);
});

test('Pluggable LLM planner integrates with OpenAI-compatible server and rejects invalid tool calls safely', async () => {
  let mode = 'valid';
  const mockLlm = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (mode === 'valid') {
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  steps: [
                    {
                      siteId: 'compliance',
                      tool: 'verify_manifest_trust',
                      description: 'Verify manifests',
                      params: { sites: ['shopflow', 'compliance'] },
                      assertions: [{ type: 'manifests_trusted' }]
                    },
                    {
                      siteId: 'shopflow',
                      tool: 'search_catalog',
                      description: 'Search hubs',
                      params: { query: 'hub', maxPrice: 150 },
                      assertions: [{ type: 'min_matches', value: 1 }]
                    }
                  ]
                })
              }
            }
          ]
        })
      );
    } else {
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  steps: [{ siteId: 'shopflow', tool: 'drop_database_evil', params: {} }]
                })
              }
            }
          ]
        })
      );
    }
  });

  await new Promise((resolve) => mockLlm.listen(0, '127.0.0.1', resolve));
  const { port } = mockLlm.address();
  const baseUrl = `http://127.0.0.1:${port}/v1`;

  try {
    const validPlan = await generatePlan({
      goal: 'Search USB hubs under $150',
      plannerMode: 'llm',
      llmConfig: { baseUrl, apiKey: 'test-key', model: 'Qwen/Qwen2.5-72B-Instruct' }
    });
    assert.equal(validPlan.plannerUsed, 'llm:Qwen/Qwen2.5-72B-Instruct');
    assert.equal(validPlan.steps.length, 2);
    assert.equal(validPlan.steps[1].tool, 'search_catalog');

    // Invalid tool hallucination must fail validation and safely fall back
    mode = 'invalid';
    const fallbackPlan = await generatePlan({
      goal: 'Search USB hubs under $150',
      plannerMode: 'llm',
      llmConfig: { baseUrl, apiKey: 'test-key', model: 'Qwen/Qwen2.5-72B-Instruct' }
    });
    assert.equal(fallbackPlan.plannerUsed, 'deterministic-nl');
    assert.ok(fallbackPlan.warnings.some((w) => w.includes('unsupported tool')));
  } finally {
    await new Promise((resolve) => mockLlm.close(resolve));
  }

  const badCheck = validateGeneratedSteps([{ siteId: 'unknown', tool: 'noop' }]);
  assert.equal(badCheck.valid, false);
});
