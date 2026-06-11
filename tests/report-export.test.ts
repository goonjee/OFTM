import assert from 'node:assert/strict';
import test from 'node:test';

import {buildReportDocument} from '../lib/reports/buildReport.ts';
import {
  exportReportPdfPlaceholder,
  exportReportToCsv,
  exportReportToJson
} from '../lib/reports/exporters.ts';
import {
  ENGINEERING_REVIEW_WARNING,
  reportDefinitions
} from '../lib/reports/reportTypes.ts';
import {buildFoundationReportSet} from '../lib/reports/foundationReports.ts';

const generatedAt = new Date('2026-06-10T12:00:00.000Z');

test('report foundation defines the ten required report types', () => {
  assert.deepEqual(
    reportDefinitions.map((report) => report.id).sort(),
    [
      'audit_log_export',
      'engineering_calculation_report',
      'inventory_report',
      'mud_daily_report',
      'rig_well_setup_summary',
      'survey_export',
      'tally_export',
      'task_reminder_report',
      'well_control_event_report',
      'well_profile_summary'
    ].sort()
  );
});

test('safety-critical reports include review metadata and trace fields', () => {
  const report = buildReportDocument({
    approvalStatus: 'pending_review',
    definitionId: 'engineering_calculation_report',
    generatedAt,
    generatedByUserId: 'user_1',
    inputValues: [
      {
        key: 'mud_weight',
        label: 'Mud weight',
        unit: 'ppg',
        value: 12.4
      }
    ],
    organizationId: 'org_1',
    records: [
      {
        formula_id: 'HYDROSTATIC_PRESSURE',
        formula_name: 'Hydrostatic pressure',
        input_summary: 'mud_weight=12.4 ppg',
        unit: 'psi',
        value: 6448
      }
    ],
    rigId: 'rig_1',
    sourceReferences: [
      {
        source_id: 'FORMULA_REGISTER',
        source_reference: 'IADC WellSharp Formula Sheet — Field Units'
      }
    ],
    wellId: 'well_1'
  });

  assert.equal(report.safetyCritical, true);
  assert.equal(report.warning, ENGINEERING_REVIEW_WARNING);
  assert.equal(report.generated_at, generatedAt.toISOString());
  assert.equal(report.generated_by_user_id, 'user_1');
  assert.equal(report.approval_status, 'pending_review');
  assert.equal(report.source_references.length, 1);
  assert.equal(report.input_values[0].unit, 'ppg');
  assert.equal(report.units.mud_weight, 'ppg');
  assert.equal(report.records[0].warning, ENGINEERING_REVIEW_WARNING);
  assert.equal(report.records[0].approval_status, 'pending_review');
  assert.match(String(report.records[0].source_reference), /IADC WellSharp/);
});

test('safety-critical reports retain trace columns when custom columns are supplied', () => {
  const report = buildReportDocument({
    approvalStatus: 'pending_review',
    columns: [{key: 'value', label: 'Value', unit: 'psi'}],
    definitionId: 'engineering_calculation_report',
    generatedAt,
    generatedByUserId: 'user_1',
    organizationId: 'org_1',
    records: [
      {
        value: 6448
      }
    ],
    sourceReferences: [
      {
        source_id: 'FORMULA_REGISTER',
        source_reference: 'IADC WellSharp Formula Sheet — Field Units'
      }
    ]
  });
  const csv = exportReportToCsv(report);

  assert.deepEqual(
    report.columns.map((column) => column.key),
    ['value', 'source_reference', 'approval_status', 'warning']
  );
  assert.match(csv.content, /Value \(psi\),Source reference,Approval status,Warning/);
  assert.match(csv.content, /IADC WellSharp Formula Sheet/);
  assert.match(csv.content, /For engineering review/);
});

test('exports table reports to CSV with metadata and units', () => {
  const report = buildReportDocument({
    definitionId: 'survey_export',
    generatedAt,
    generatedByUserId: 'user_1',
    organizationId: 'org_1',
    records: [
      {
        azimuth: 91,
        inclination: 2.5,
        md: 500,
        station_number: 1,
        tvd: 499.8
      }
    ],
    rigId: 'rig_1',
    wellId: 'well_1'
  });
  const artifact = exportReportToCsv(report);

  assert.equal(artifact.mimeType, 'text/csv');
  assert.match(artifact.fileName, /survey_export/);
  assert.match(artifact.content, /# report_id,survey_export/);
  assert.match(artifact.content, /For engineering review/);
  assert.match(artifact.content, /MD \(ft\/m\)/);
});

test('exports structured records to JSON', () => {
  const report = buildReportDocument({
    definitionId: 'inventory_report',
    generatedAt,
    generatedByUserId: 'user_1',
    organizationId: 'org_1',
    records: [
      {
        item_name: 'Safety valve',
        quantity_on_hand: 2
      }
    ]
  });
  const artifact = exportReportToJson(report);
  const parsed = JSON.parse(artifact.content);

  assert.equal(artifact.mimeType, 'application/json');
  assert.equal(parsed.report_id, 'inventory_report');
  assert.equal(parsed.safetyCritical, false);
  assert.equal(parsed.records[0].item_name, 'Safety valve');
});

test('PDF export is an explicit placeholder artifact', () => {
  const report = buildReportDocument({
    definitionId: 'well_control_event_report',
    generatedAt,
    generatedByUserId: 'user_1',
    organizationId: 'org_1'
  });
  const artifact = exportReportPdfPlaceholder(report);

  assert.equal(artifact.mimeType, 'text/plain');
  assert.match(artifact.fileName, /\.pdf-placeholder\.txt$/);
  assert.match(artifact.content, /PDF export placeholder/);
  assert.match(artifact.content, /For engineering review/);
  assert.equal(report.input_values[0].key, 'report_scope');
});

test('foundation report set builds all requested reports from local snapshot', () => {
  const reports = buildFoundationReportSet({
    auditLogs: [
      {
        action: 'update',
        actor_id: 'user_1',
        created_at: generatedAt.toISOString(),
        target_table: 'wells'
      }
    ],
    generatedAt,
    generatedByUserId: 'user_1',
    inventoryItems: [
      {
        item_name: 'Mud pump liner',
        quantity_on_hand: 4
      }
    ],
    organizationId: 'org_1',
    reminders: [
      {
        status: 'open',
        title: 'BOP pressure test'
      }
    ],
    rigId: 'rig_1',
    tasks: [
      {
        status: 'open',
        title: 'Inspect standpipe manifold'
      }
    ],
    wellId: 'well_1'
  });

  assert.equal(reports.length, 10);
  assert.equal(
    reports.some((report) => report.report_id === 'audit_log_export'),
    true
  );
  assert.equal(
    reports.find((report) => report.report_id === 'inventory_report')?.records[0]
      .item_name,
    'Mud pump liner'
  );
});
