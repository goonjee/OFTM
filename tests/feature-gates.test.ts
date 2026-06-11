import test from 'node:test';
import assert from 'node:assert/strict';

import {deriveEntitlements} from '../lib/billing/entitlements.ts';
import {
  evaluateFeatureGate,
  type FeatureGateSnapshot
} from '../lib/billing/featureGate.ts';

const now = new Date('2026-06-10T12:00:00.000Z');

function snapshot(
  overrides: Partial<FeatureGateSnapshot> = {}
): FeatureGateSnapshot {
  const planCode = overrides.planCode ?? 'free_trial';
  const subscriptionStatus = overrides.subscriptionStatus ?? 'trialing';

  return {
    entitlements:
      overrides.entitlements ??
      deriveEntitlements(planCode, subscriptionStatus),
    featureKey: overrides.featureKey ?? 'rig_setup_write',
    moduleAssignments: overrides.moduleAssignments ?? [],
    now,
    organizationId: overrides.organizationId ?? 'org_1',
    planCode,
    roleCodes: overrides.roleCodes ?? ['owner'],
    subscriptionStatus,
    trialEndsAt: overrides.trialEndsAt ?? '2026-06-17T00:00:00.000Z',
    userId: overrides.userId ?? 'user_1'
  };
}

test('free trial allows configured operational features before expiry', () => {
  const result = evaluateFeatureGate(
    snapshot({
      featureKey: 'rig_setup_write',
      roleCodes: ['rig_admin']
    })
  );

  assert.equal(result.allowed, true);
  assert.equal(result.reasonCode, 'allowed');
  assert.equal(result.daysRemaining, 7);
});

test('expired trial blocks writes and leaves data read-only', () => {
  const result = evaluateFeatureGate(
    snapshot({
      featureKey: 'tally_write',
      roleCodes: ['driller'],
      trialEndsAt: '2026-06-09T00:00:00.000Z'
    })
  );

  assert.equal(result.allowed, false);
  assert.equal(result.readOnly, true);
  assert.equal(result.reasonCode, 'trial_expired');
  assert.equal(result.requiresUpgrade, true);
});

test('paid active plan allows entitled feature for permitted role and assignment', () => {
  const result = evaluateFeatureGate(
    snapshot({
      featureKey: 'reports',
      moduleAssignments: [
        {
          assignedTo: 'user_1',
          moduleCode: 'ADM07',
          status: 'active'
        }
      ],
      planCode: 'rig_team',
      roleCodes: ['drilling_supervisor'],
      subscriptionStatus: 'active',
      trialEndsAt: null
    })
  );

  assert.equal(result.allowed, true);
  assert.equal(result.matchedModuleAssignment, true);
  assert.equal(result.matchedRole, 'drilling_supervisor');
});

test('handover requires paid entitlement role permission and ADM09 assignment', () => {
  const unassigned = evaluateFeatureGate(
    snapshot({
      featureKey: 'handover',
      moduleAssignments: [],
      planCode: 'rig_team',
      roleCodes: ['toolpusher'],
      subscriptionStatus: 'active',
      trialEndsAt: null
    })
  );

  assert.equal(unassigned.allowed, false);
  assert.equal(unassigned.reasonCode, 'module_unassigned');

  const wrongRole = evaluateFeatureGate(
    snapshot({
      featureKey: 'handover',
      moduleAssignments: [
        {
          assignedTo: 'user_1',
          moduleCode: 'ADM09',
          status: 'active'
        }
      ],
      planCode: 'rig_team',
      roleCodes: ['viewer_auditor'],
      subscriptionStatus: 'active',
      trialEndsAt: null
    })
  );

  assert.equal(wrongRole.allowed, false);
  assert.equal(wrongRole.reasonCode, 'missing_role');

  const assigned = evaluateFeatureGate(
    snapshot({
      featureKey: 'handover',
      moduleAssignments: [
        {
          assignedTo: 'user_1',
          moduleCode: 'ADM09',
          status: 'active'
        }
      ],
      planCode: 'rig_team',
      roleCodes: ['toolpusher'],
      subscriptionStatus: 'active',
      trialEndsAt: null
    })
  );

  assert.equal(assigned.allowed, true);
  assert.equal(assigned.matchedModuleAssignment, true);
  assert.equal(assigned.matchedRole, 'toolpusher');
});

test('admin cannot bypass unpaid subscription', () => {
  const result = evaluateFeatureGate(
    snapshot({
      featureKey: 'rig_setup_write',
      planCode: 'rig_team',
      roleCodes: ['owner'],
      subscriptionStatus: 'unpaid',
      trialEndsAt: null
    })
  );

  assert.equal(result.allowed, false);
  assert.equal(result.readOnly, true);
  assert.equal(result.reasonCode, 'subscription_inactive');
});

test('well-control operational use requires paid entitlement and role', () => {
  const freeTrial = evaluateFeatureGate(
    snapshot({
      featureKey: 'well_control_operational',
      roleCodes: ['well_control_engineer']
    })
  );

  assert.equal(freeTrial.allowed, false);
  assert.equal(freeTrial.reasonCode, 'missing_entitlement');
  assert.equal(freeTrial.missingEntitlement, 'well_control_operational');

  const paidWrongRole = evaluateFeatureGate(
    snapshot({
      featureKey: 'well_control_operational',
      planCode: 'rig_team',
      roleCodes: ['mud_engineer'],
      subscriptionStatus: 'active',
      trialEndsAt: null
    })
  );

  assert.equal(paidWrongRole.allowed, false);
  assert.equal(paidWrongRole.reasonCode, 'missing_role');

  const paidAllowed = evaluateFeatureGate(
    snapshot({
      featureKey: 'well_control_operational',
      moduleAssignments: [
        {
          assignedTo: 'user_1',
          moduleCode: 'WCT03',
          status: 'active'
        }
      ],
      planCode: 'rig_team',
      roleCodes: ['well_control_engineer'],
      subscriptionStatus: 'active',
      trialEndsAt: null
    })
  );

  assert.equal(paidAllowed.allowed, true);
});
