/**
 * Action Verifier: validates DOM grounding selectors and structured
 * pre/post-condition assertions after every WebMCP step execution.
 */

export function verifyStepExecution(step, execResult, preState) {
  const checks = [];

  // 1. Execution status check
  checks.push({
    rule: 'tool_execution_ok',
    passed: Boolean(execResult.ok),
    detail: execResult.ok ? `Executed ${step.siteId}.${step.tool} cleanly.` : execResult.error || 'Execution failed.'
  });

  // 2. DOM Grounding selector check
  const hasGrounding = typeof execResult.domSelector === 'string' && execResult.domSelector.trim().length > 0;
  checks.push({
    rule: 'dom_grounding_valid',
    passed: hasGrounding,
    detail: hasGrounding ? `Grounded to DOM selector "${execResult.domSelector}".` : 'Missing DOM grounding selector.'
  });

  // 3. Domain-specific post-condition assertions
  const assertions = step.assertions || [];
  for (const assertion of assertions) {
    const outcome = evaluateAssertion(assertion, execResult, preState);
    checks.push(outcome);
  }

  const allPassed = checks.every((c) => c.passed);
  return {
    passed: allPassed,
    checks
  };
}

function evaluateAssertion(assertion, execResult, preState) {
  const { type, value, field } = assertion;
  const extracted = execResult.extracted || {};
  const nextState = execResult.nextState || {};

  switch (type) {
    case 'min_matches': {
      const count = extracted.matchCount ?? extracted.count ?? 0;
      const ok = count >= value;
      return {
        rule: `min_matches>=${value}`,
        passed: ok,
        detail: ok ? `Found ${count} matching candidate(s) (min ${value}).` : `Expected >= ${value} matches, got ${count}.`
      };
    }
    case 'price_lte': {
      const price =
        extracted.product?.price ??
        extracted.recommendedPrice ??
        extracted.bestFlight?.price ??
        extracted.flight?.price ??
        extracted.total ??
        extracted.amount;
      const ok = typeof price === 'number' && price <= value;
      return {
        rule: `price<=$${value}`,
        passed: ok,
        detail: ok ? `Observed price $${price} <= $${value}.` : `Observed price $${price ?? 'N/A'} exceeds $${value}.`
      };
    }
    case 'cart_non_empty': {
      const len = nextState.shopflow?.cart?.length ?? 0;
      const ok = len > 0;
      return {
        rule: 'cart_non_empty',
        passed: ok,
        detail: ok ? `Cart holds ${len} item(s).` : 'Cart is empty after add_to_cart.'
      };
    }
    case 'order_confirmed': {
      const prevCount = preState?.shopflow?.orders?.length ?? 0;
      const nextCount = nextState.shopflow?.orders?.length ?? 0;
      const ok = nextCount > prevCount && Boolean(extracted.orderId);
      return {
        rule: 'order_confirmed',
        passed: ok,
        detail: ok ? `Confirmed order ${extracted.orderId}.` : 'Order was not recorded in ShopFlow state.'
      };
    }
    case 'flight_held': {
      const ok = Boolean(nextState.travelhub?.heldFlightId);
      return {
        rule: 'flight_held',
        passed: ok,
        detail: ok ? `Held flight ${nextState.travelhub.heldFlightId}.` : 'No held flight recorded.'
      };
    }
    case 'booking_ticketed': {
      const prevCount = preState?.travelhub?.confirmedBookings?.length ?? 0;
      const nextCount = nextState.travelhub?.confirmedBookings?.length ?? 0;
      const ok = nextCount > prevCount && Boolean(extracted.pnr);
      return {
        rule: 'booking_ticketed',
        passed: ok,
        detail: ok ? `Ticketed itinerary ${extracted.pnr}.` : 'Itinerary ticket not issued.'
      };
    }
    case 'policy_compliant': {
      const ok = extracted.compliant === true;
      return {
        rule: 'policy_compliant',
        passed: ok,
        detail: extracted.reason || (ok ? 'Policy compliant.' : 'Policy check failed.')
      };
    }
    case 'manifests_trusted': {
      const ok = extracted.allTrusted === true;
      return {
        rule: 'manifests_trusted',
        passed: ok,
        detail: ok ? `Verified ${(extracted.results || []).length} Open Agentic Web manifests.` : 'Manifest trust verification failed.'
      };
    }
    case 'attestation_recorded': {
      const prevCount = preState?.compliance?.attestations?.length ?? 0;
      const nextCount = nextState.compliance?.attestations?.length ?? 0;
      const ok = nextCount > prevCount && Boolean(extracted.attestationId);
      return {
        rule: 'attestation_recorded',
        passed: ok,
        detail: ok ? `Attestation ${extracted.attestationId} sealed.` : 'Attestation missing.'
      };
    }
    case 'field_truthy': {
      const ok = Boolean(extracted[field]);
      return {
        rule: `field_truthy:${field}`,
        passed: ok,
        detail: ok ? `Extracted "${field}" present.` : `Expected truthy field "${field}".`
      };
    }
    case 'desktop_reconciled': {
      const ok = extracted.reconciled === true && Boolean(extracted.sku);
      return {
        rule: 'desktop_reconciled',
        passed: ok,
        detail: ok ? `Reconciled Desktop UIA sheet row for ${extracted.sku} ($${extracted.totalAmount}).` : 'Desktop spreadsheet reconciliation failed.'
      };
    }
    case 'desktop_file_written': {
      const ok = extracted.status === 'written' && Boolean(extracted.path);
      return {
        rule: 'desktop_file_written',
        passed: ok,
        detail: ok ? `Exported ${extracted.path} (${extracted.bytes} bytes).` : 'Desktop file write failed.'
      };
    }
    case 'desktop_form_submitted': {
      const ok = extracted.status === 'submitted' && Boolean(extracted.submissionId);
      return {
        rule: 'desktop_form_submitted',
        passed: ok,
        detail: ok ? `Submitted Desktop UIA form ${extracted.submissionId}.` : 'Desktop form submission failed.'
      };
    }
    default:
      return {
        rule: `custom:${type}`,
        passed: true,
        detail: 'No-op assertion.'
      };
  }
}
