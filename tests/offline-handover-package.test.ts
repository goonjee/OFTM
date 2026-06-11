import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildOfflineHandoverPackage,
  type OfflineHandoverExportPermissions
} from '../lib/handover/exportPackage.ts';
import {
  buildImportedHandoverDraft
} from '../lib/handover/importPackage.ts';
import {
  OFFLINE_HANDOVER_REVIEW_WARNING,
  validateOfflineHandoverPackage,
  type OfflineHandoverValidationContext
} from '../lib/handover/validatePackage.ts';
import type {HandoverPackageDraft} from '../lib/supabase/handoverPersistence.ts';

const generatedAt = new Date('2026-06-10T12:00:00.000Z');

function handover(
  overrides: Partial<HandoverPackageDraft> = {}
): HandoverPackageDraft {
  return {
    acceptedAt: '',
    activeCalculationIds: ['calc_1', 'calc_2'],
    activeMudSystemId: 'mud_1',
    activeTallySetId: 'tally_1',
    attachmentIds: ['attachment_1'],
    closedAt: '',
    createdBy: 'sender_1',
    currentDepthMd: '10000',
    currentDepthTvd: '9500',
    currentOperation: 'Preparing for shift change',
    depthUnit: 'ft',
    handoverType: 'shift_change',
    latestMudReportId: 'mud_report_1',
    openTaskIds: ['task_1'],
    overdueReminderIds: ['reminder_1'],
    receiverChecklist: ['Confirm pit volumes', 'Review open tasks'],
    receiverResponseNotes: '',
    receivingUser: 'receiver_1',
    receivingUserLabel: 'Receiver 1',
    rejectedAt: '',
    rigId: 'rig_1',
    safetyCritical: false,
    senderId: 'sender_1',
    senderNotes: 'Continue circulating at planned rate.',
    sentAt: '',
    status: 'sent',
    supervisorApprovedAt: '',
    wellControlEventId: '',
    wellId: 'well_1',
    ...overrides
  };
}

function permissions(
  overrides: Partial<OfflineHandoverExportPermissions> = {}
): OfflineHandoverExportPermissions {
  return {
    allowedSnapshotTypes: [
      'active_calculation_summaries',
      'active_mud_system_summary',
      'active_tally_summary',
      'latest_mud_properties',
      'open_tasks',
      'overdue_reminders',
      'rig_summary',
      'well_summary'
    ],
    canExportHandover: true,
    canExportWellControl: true,
    ...overrides
  };
}

function validationContext(
  overrides: Partial<OfflineHandoverValidationContext> = {}
): OfflineHandoverValidationContext {
  return {
    canImportSafetyCritical: true,
    canImportWellControl: true,
    canUseHandover: true,
    now: generatedAt,
    organizationId: 'org_1',
    receiverUserId: 'receiver_1',
    rigId: 'rig_1',
    userId: 'receiver_1',
    wellId: 'well_1',
    ...overrides
  };
}

async function packageFor(overrides: Partial<HandoverPackageDraft> = {}) {
  return buildOfflineHandoverPackage({
    appVersion: '0.1.0',
    generatedAt,
    generatedByUserId: 'sender_1',
    handover: handover(overrides),
    organizationId: 'org_1',
    permissions: permissions(),
    snapshots: {
      activeCalculationSummaries: [
        {
          id: 'calc_1',
          label: 'Hydrostatic pressure',
          table: 'engineering_calculations'
        },
        {
          id: 'calc_2',
          label: 'Annular capacity',
          table: 'engineering_calculations'
        }
      ],
      activeMudSystemSummary: {
        id: 'mud_1',
        label: 'Active mud',
        table: 'mud_systems'
      },
      activeTallySummary: {
        id: 'tally_1',
        label: 'Drill pipe tally',
        table: 'tally_sets'
      },
      latestMudProperties: {
        id: 'mud_report_1',
        label: 'Latest mud report',
        table: 'mud_properties'
      },
      openTasks: [
        {
          id: 'task_1',
          label: 'Check trip tank',
          table: 'tasks'
        }
      ],
      overdueReminders: [
        {
          id: 'reminder_1',
          label: 'BOP function test',
          table: 'reminders'
        }
      ],
      rigSummary: {
        id: 'rig_1',
        label: 'Rig 1',
        table: 'rigs'
      },
      wellSummary: {
        id: 'well_1',
        label: 'Well 1',
        table: 'wells'
      }
    }
  });
}

test('export package includes allowed records only', async () => {
  const packageValue = await buildOfflineHandoverPackage({
    appVersion: '0.1.0',
    generatedAt,
    generatedByUserId: 'sender_1',
    handover: handover(),
    organizationId: 'org_1',
    permissions: permissions({
      allowedSnapshotTypes: ['open_tasks', 'rig_summary']
    }),
    snapshots: {
      activeCalculationSummaries: [
        {
          id: 'calc_1',
          label: 'Hydrostatic pressure',
          table: 'engineering_calculations'
        }
      ],
      openTasks: [
        {
          id: 'task_1',
          label: 'Check trip tank',
          table: 'tasks'
        }
      ],
      rigSummary: {
        id: 'rig_1',
        label: 'Rig 1',
        table: 'rigs'
      }
    }
  });

  assert.equal(packageValue.snapshots.rig_summary?.id, 'rig_1');
  assert.equal(packageValue.snapshots.open_tasks?.length, 1);
  assert.equal(packageValue.snapshots.active_calculation_summaries, undefined);
  assert.equal(packageValue.snapshots.well_summary, undefined);
});

test('import rejects wrong organization', async () => {
  const packageValue = await packageFor();
  const result = await validateOfflineHandoverPackage(
    packageValue,
    validationContext({organizationId: 'org_2'})
  );

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /organization does not match/);
});

test('import warns when stale', async () => {
  const packageValue = await buildOfflineHandoverPackage({
    appVersion: '0.1.0',
    generatedAt: new Date('2026-06-08T12:00:00.000Z'),
    generatedByUserId: 'sender_1',
    handover: handover(),
    organizationId: 'org_1',
    permissions: permissions()
  });
  const result = await validateOfflineHandoverPackage(
    packageValue,
    validationContext({now: generatedAt, staleAfterHours: 12})
  );

  assert.equal(result.valid, true);
  assert.equal(result.warnings.includes(OFFLINE_HANDOVER_REVIEW_WARNING), true);
});

test('safety-critical package requires permission', async () => {
  const packageValue = await packageFor({safetyCritical: true});
  const result = await validateOfflineHandoverPackage(
    packageValue,
    validationContext({canImportSafetyCritical: false})
  );

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /Safety-critical handover import/);
});

test('well-control offline package requires supervisor or admin permission', async () => {
  await assert.rejects(
    () =>
      buildOfflineHandoverPackage({
        appVersion: '0.1.0',
        generatedAt,
        generatedByUserId: 'sender_1',
        handover: handover({wellControlEventId: 'well_control_1'}),
        organizationId: 'org_1',
        permissions: permissions({canExportWellControl: false})
      }),
    /Well-control handover export requires supervisor\/admin permission/
  );

  const packageValue = await packageFor({wellControlEventId: 'well_control_1'});
  const result = await validateOfflineHandoverPackage(
    packageValue,
    validationContext({canImportWellControl: false})
  );

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /Well-control handover import/);
});

test('checksum validation works', async () => {
  const packageValue = await packageFor();
  const tamperedPackage = {
    ...packageValue,
    current_operation: 'Tampered operation'
  };
  const result = await validateOfflineHandoverPackage(
    tamperedPackage,
    validationContext()
  );

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /checksum is invalid/);
});

test('import rejects malformed referenced record id lists', async () => {
  const packageValue = await packageFor();
  const malformedPackage = {
    ...packageValue,
    referenced_record_ids: {
      ...packageValue.referenced_record_ids,
      open_task_ids: 'task_1'
    }
  };
  const result = await validateOfflineHandoverPackage(
    malformedPackage,
    validationContext()
  );

  assert.equal(result.valid, false);
  assert.equal(result.package, null);
  assert.match(
    result.errors.join('\n'),
    /referenced_record_ids\.open_task_ids must be an array of strings/
  );
});

test('import rejects malformed depth units', async () => {
  const packageValue = await packageFor();
  const malformedPackage = {
    ...packageValue,
    current_depth_md: {
      unit: 'yd',
      value: '10000'
    }
  };
  const result = await validateOfflineHandoverPackage(
    malformedPackage,
    validationContext()
  );

  assert.equal(result.valid, false);
  assert.equal(result.package, null);
  assert.match(result.errors.join('\n'), /current_depth_md\.unit must be ft or m/);
});

test('imported handover remains pending until receiver accepts', async () => {
  const packageValue = await packageFor();
  const draft = buildImportedHandoverDraft(packageValue, 'Receiver 1');

  assert.equal(draft.status, 'sent');
  assert.equal(draft.receivingUser, 'receiver_1');
  assert.equal(draft.senderId, 'sender_1');
});
