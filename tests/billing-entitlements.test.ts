import assert from 'node:assert/strict';
import test from 'node:test';

import {
  deriveEntitlements,
  hasEntitlement,
  isPaidOperationalStatus
} from '../lib/billing/entitlements.ts';
import {normalizeSubscriptionStatus} from '../lib/billing/plans.ts';

test('active paid plans enable paid operational entitlements', () => {
  const entitlements = deriveEntitlements('rig_team', 'active');

  assert.equal(hasEntitlement(entitlements, 'multi_user_sync'), true);
  assert.equal(hasEntitlement(entitlements, 'reports'), true);
  assert.equal(hasEntitlement(entitlements, 'well_control_operational'), true);
});

test('past_due paid plans disable paid feature gates server-side', () => {
  const entitlements = deriveEntitlements('pro_engineering', 'past_due');

  assert.equal(hasEntitlement(entitlements, 'multi_user_sync'), false);
  assert.equal(hasEntitlement(entitlements, 'reports'), false);
  assert.equal(hasEntitlement(entitlements, 'advanced_engineering'), false);
});

test('free trial does not allow operational well control', () => {
  const entitlements = deriveEntitlements('free_trial', 'trialing');

  assert.equal(hasEntitlement(entitlements, 'max_users'), true);
  assert.equal(hasEntitlement(entitlements, 'well_control_operational'), false);
});

test('paid trialing plan still blocks operational well control', () => {
  const entitlements = deriveEntitlements('rig_team', 'trialing');

  assert.equal(hasEntitlement(entitlements, 'multi_user_sync'), true);
  assert.equal(hasEntitlement(entitlements, 'well_control_operational'), false);
});

test('normalizes unsupported Stripe statuses to supported app statuses', () => {
  assert.equal(normalizeSubscriptionStatus('active'), 'active');
  assert.equal(normalizeSubscriptionStatus('paused'), 'incomplete');
  assert.equal(normalizeSubscriptionStatus('incomplete_expired'), 'incomplete');
  assert.equal(normalizeSubscriptionStatus('unknown'), 'canceled');
});

test('paid operational status is narrow', () => {
  assert.equal(isPaidOperationalStatus('active'), true);
  assert.equal(isPaidOperationalStatus('trialing'), true);
  assert.equal(isPaidOperationalStatus('unpaid'), false);
  assert.equal(isPaidOperationalStatus('canceled'), false);
});
