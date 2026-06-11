import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const locales = ['en', 'ar', 'hi', 'ur', 'id', 'es', 'fr', 'ru'];

function readText(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function readJson(relativePath) {
  return JSON.parse(readText(relativePath));
}

function flattenKeys(value, prefix = '') {
  return Object.entries(value).flatMap(([key, child]) => {
    const nextPrefix = prefix ? `${prefix}.${key}` : key;

    if (child && typeof child === 'object' && !Array.isArray(child)) {
      return flattenKeys(child, nextPrefix);
    }

    return [nextPrefix];
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const reportTypes = readText('lib/reports/reportTypes.ts');
const buildReport = readText('lib/reports/buildReport.ts');
const exporters = readText('lib/reports/exporters.ts');
const foundationReports = readText('lib/reports/foundationReports.ts');
const reportPanel = readText('components/reports/ReportExportPanel.tsx');
const taskAdmin = readText('components/task-admin/TaskAdminInventoryWorkspace.tsx');
const css = readText('app/globals.css');
const packageJson = readJson('package.json');
const englishKeys = flattenKeys(readJson('messages/en.json')).sort();
const reportTest = readText('tests/report-export.test.ts');

for (const reportId of [
  'rig_well_setup_summary',
  'well_profile_summary',
  'survey_export',
  'tally_export',
  'mud_daily_report',
  'engineering_calculation_report',
  'well_control_event_report',
  'inventory_report',
  'task_reminder_report',
  'audit_log_export'
]) {
  assert(reportTypes.includes(`'${reportId}'`), `Report type missing ${reportId}`);
  assert(
    foundationReports.includes(`'${reportId}'`),
    `Foundation report set missing ${reportId}`
  );
}

for (const token of [
  'ENGINEERING_REVIEW_WARNING',
  'source_references',
  'input_values',
  'approval_status',
  'generated_by_user_id',
  'units'
]) {
  assert(reportTypes.includes(token), `Report types missing ${token}`);
  assert(buildReport.includes(token), `Report builder missing ${token}`);
}

for (const token of [
  'exportReportToCsv',
  'exportReportToJson',
  'exportReportPdfPlaceholder',
  'pdf-placeholder.txt'
]) {
  assert(exporters.includes(token), `Report exporters missing ${token}`);
}

for (const token of [
  'ReportExportPanel',
  'exportReport',
  'pdf_placeholder',
  'downloadArtifact'
]) {
  assert(reportPanel.includes(token), `Report panel missing ${token}`);
}

for (const token of [
  'ADM04',
  "featureKey: 'reports'",
  'buildFoundationReportSet',
  'ReportExportPanel',
  'disabledReports'
]) {
  assert(taskAdmin.includes(token), `Task/Admin report wiring missing ${token}`);
}

for (const className of [
  '.report-export-panel',
  '.report-export-panel__header',
  '.report-export-panel__meta'
]) {
  assert(css.includes(className), `CSS missing ${className}`);
}

for (const messageKey of [
  'taskAdminInventory.modules.reports',
  'taskAdminInventory.reports.title',
  'taskAdminInventory.reports.actions.csv',
  'taskAdminInventory.reports.actions.json',
  'taskAdminInventory.reports.actions.pdfPlaceholder',
  'taskAdminInventory.reports.exported.pdf_placeholder'
]) {
  assert(englishKeys.includes(messageKey), `English messages missing ${messageKey}`);
}

for (const testName of [
  'report foundation defines the ten required report types',
  'safety-critical reports include review metadata and trace fields',
  'exports table reports to CSV with metadata and units',
  'exports structured records to JSON',
  'PDF export is an explicit placeholder artifact'
]) {
  assert(reportTest.includes(testName), `Report test missing ${testName}`);
}

for (const locale of locales) {
  const localeKeys = flattenKeys(readJson(`messages/${locale}.json`)).sort();

  assert(
    JSON.stringify(localeKeys) === JSON.stringify(englishKeys),
    `${locale} message keys do not match English`
  );
}

assert(packageJson.scripts?.['smoke:reports'], 'package.json must expose smoke:reports');
assert(packageJson.scripts?.['test:reports'], 'package.json must expose test:reports');

console.log(
  JSON.stringify(
    {
      reportExportFoundation: true,
      reportTypes: 10,
      csvExport: true,
      jsonExport: true,
      pdfPlaceholder: true,
      safetyCriticalTrace: true
    },
    null,
    2
  )
);
