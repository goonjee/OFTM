import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isActiveHandoverStatus,
  requiresSupervisorApproval,
  transitionHandover
} from '../lib/handover/workflow.ts';

test('standard handover can be sent, accepted, and closed', () => {
  const draft = transitionHandover(
    {safetyCritical: false, status: 'draft', wellControlEventId: null},
    'create'
  );
  const sent = transitionHandover(
    {safetyCritical: false, status: draft, wellControlEventId: null},
    'send'
  );
  const accepted = transitionHandover(
    {safetyCritical: false, status: sent, wellControlEventId: null},
    'accept'
  );
  const closed = transitionHandover(
    {safetyCritical: false, status: accepted, wellControlEventId: null},
    'close'
  );

  assert.equal(draft, 'draft');
  assert.equal(sent, 'sent');
  assert.equal(accepted, 'accepted');
  assert.equal(closed, 'closed');
});

test('create action is valid only while the package is still draft', () => {
  assert.throws(
    () =>
      transitionHandover(
        {safetyCritical: false, status: 'sent', wellControlEventId: null},
        'create'
      ),
    /Invalid handover transition/
  );
});


test('receiver can reject a sent handover', () => {
  const rejected = transitionHandover(
    {safetyCritical: false, status: 'sent', wellControlEventId: null},
    'reject'
  );

  assert.equal(rejected, 'rejected');
});

test('safety-critical handover requires supervisor approval before close', () => {
  assert.equal(
    requiresSupervisorApproval({
      safetyCritical: true,
      wellControlEventId: null
    }),
    true
  );
  assert.throws(
    () =>
      transitionHandover(
        {safetyCritical: true, status: 'accepted', wellControlEventId: null},
        'close'
      ),
    /Invalid handover transition/
  );

  const approved = transitionHandover(
    {safetyCritical: true, status: 'accepted', wellControlEventId: null},
    'approve'
  );
  const closed = transitionHandover(
    {safetyCritical: true, status: approved, wellControlEventId: null},
    'close'
  );

  assert.equal(approved, 'supervisor_approved');
  assert.equal(closed, 'closed');
});

test('well-control handover requires supervisor approval even when not manually flagged', () => {
  assert.equal(
    requiresSupervisorApproval({
      safetyCritical: false,
      wellControlEventId: 'well_control_events_1'
    }),
    true
  );
  assert.throws(
    () =>
      transitionHandover(
        {
          safetyCritical: false,
          status: 'accepted',
          wellControlEventId: 'well_control_events_1'
        },
        'close'
      ),
    /Invalid handover transition/
  );
});

test('active handover badge status excludes only rejected and closed packages', () => {
  assert.equal(isActiveHandoverStatus('draft'), true);
  assert.equal(isActiveHandoverStatus('sent'), true);
  assert.equal(isActiveHandoverStatus('accepted'), true);
  assert.equal(isActiveHandoverStatus('supervisor_approved'), true);
  assert.equal(isActiveHandoverStatus('rejected'), false);
  assert.equal(isActiveHandoverStatus('closed'), false);
});
