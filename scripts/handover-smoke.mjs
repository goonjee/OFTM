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

const workflow = readText('lib/handover/workflow.ts');
const exportPackage = readText('lib/handover/exportPackage.ts');
const importPackage = readText('lib/handover/importPackage.ts');
const validatePackage = readText('lib/handover/validatePackage.ts');
const workflowTest = readText('tests/handover-workflow.test.ts');
const offlinePackageTest = readText('tests/offline-handover-package.test.ts');
const component = readText('components/task-admin/TaskAdminInventoryWorkspace.tsx');
const exportButton = readText('components/handover/ExportHandoverPackageButton.tsx');
const importDialog = readText('components/handover/ImportHandoverPackageDialog.tsx');
const adapter = readText('lib/supabase/handoverPersistence.ts');
const persistence = readText('lib/supabase/persistence.ts');
const featureGate = readText('lib/billing/featureGate.ts');
const entitlements = readText('lib/billing/entitlements.ts');
const plans = readText('lib/billing/plans.ts');
const badge = readText('components/handover/ActiveHandoverBadge.tsx');
const layout = readText('app/[locale]/(dashboard)/layout.tsx');
const css = readText('app/globals.css');
const migration = readText('supabase/migrations/20260610234000_handover_packages.sql');
const featureMigration = readText('supabase/migrations/20260610234500_handover_feature_gate.sql');
const packageJson = readJson('package.json');
const englishKeys = flattenKeys(readJson('messages/en.json')).sort();

for (const status of [
  'draft',
  'sent',
  'accepted',
  'rejected',
  'supervisor_approved',
  'closed'
]) {
  assert(workflow.includes(`'${status}'`), `Workflow missing status ${status}`);
  assert(migration.includes(`'${status}'`), `Migration missing status ${status}`);
  assert(
    englishKeys.includes(`taskAdminInventory.handover.status.${status}`),
    `Messages missing task handover status ${status}`
  );
  assert(
    englishKeys.includes(`handover.status.${status}`),
    `Badge messages missing status ${status}`
  );
}

for (const action of ['create', 'send', 'accept', 'reject', 'approve', 'close']) {
  assert(workflow.includes(`'${action}'`), `Workflow missing action ${action}`);
  assert(workflowTest.includes(`'${action}'`), `Workflow tests missing action ${action}`);
  assert(adapter.includes(`action,`), 'Handover adapter must pass audit action');
  assert(
    englishKeys.includes(`taskAdminInventory.handover.actions.${action}`),
    `Messages missing action ${action}`
  );
}

for (const referenceColumn of [
  'active_tally_set_id',
  'active_mud_system_id',
  'latest_mud_report_id',
  'referenced_task_ids',
  'referenced_reminder_ids',
  'referenced_calculation_ids',
  'well_control_event_id',
  'referenced_attachment_ids'
]) {
  assert(
    migration.includes(referenceColumn),
    `Handover migration missing reference column ${referenceColumn}`
  );
  assert(
    adapter.includes(referenceColumn),
    `Handover adapter missing reference column ${referenceColumn}`
  );
}

for (const timestampColumn of ['sent_at', 'accepted_at', 'rejected_at', 'closed_at']) {
  assert(
    migration.includes(timestampColumn),
    `Handover migration missing lifecycle timestamp ${timestampColumn}`
  );
  assert(
    adapter.includes(timestampColumn),
    `Handover adapter missing lifecycle timestamp ${timestampColumn}`
  );
}

for (const token of [
  'ADM09',
  "featureKey: 'handover'",
  'ExportHandoverPackageButton',
  'ImportHandoverPackageDialog',
  'loadHandoverSuggestions',
  'saveHandoverPackage',
  'pendingHandovers',
  'activeHandovers',
  'handoverSupervisorRequired',
  'receiverChecklist',
  'activeCalculationIds',
  'wellControlEventId'
]) {
  assert(component.includes(token), `Task/Admin handover UI missing ${token}`);
}

for (const token of [
  'handover_packages',
  'canUseFeature',
  'writeAuditLog',
  'source_trace',
  'referenced_records_only',
  'ortm.activeHandoverBadge'
]) {
  assert(adapter.includes(token), `Handover adapter missing ${token}`);
}

for (const token of [
  'OFFLINE_HANDOVER_REVIEW_WARNING',
  'computeOfflineHandoverChecksum',
  'validateOfflineHandoverPackage',
  'package_version',
  'referenced_record_ids'
]) {
  assert(validatePackage.includes(token), `Offline validator missing ${token}`);
}

for (const token of [
  'buildOfflineHandoverPackage',
  '.rig-handover.json',
  'allowedSnapshotTypes',
  'canExportWellControl'
]) {
  assert(exportPackage.includes(token), `Offline exporter missing ${token}`);
}

for (const token of [
  'importOfflineHandoverPackage',
  'queueImportedOfflineHandover',
  'handoverDraftForCloudSync',
  "status: 'sent'"
]) {
  assert(importPackage.includes(token), `Offline importer missing ${token}`);
}

for (const token of [
  'downloadFile',
  'offlineHandoverFileName',
  'serializeOfflineHandoverPackage'
]) {
  assert(exportButton.includes(token), `Offline export button missing ${token}`);
}

for (const token of [
  "window.addEventListener('online'",
  'saveHandoverPackage',
  'parseOfflineHandoverPackageJson',
  '.rig-handover.zip'
]) {
  assert(importDialog.includes(token), `Offline import dialog missing ${token}`);
}

for (const testName of [
  'export package includes allowed records only',
  'import rejects wrong organization',
  'import warns when stale',
  'safety-critical package requires permission',
  'well-control offline package requires supervisor or admin permission',
  'checksum validation works'
]) {
  assert(offlinePackageTest.includes(testName), `Offline handover test missing ${testName}`);
}

assert(
  persistence.includes("'handover_packages'"),
  'Generic persistence must support handover_packages'
);
assert(plans.includes("| 'handover'"), 'Billing feature key must include handover');
assert(
  entitlements.includes("featureKey: 'handover'"),
  'Plan entitlements must include handover'
);
assert(
  featureGate.includes("handover: {") &&
    featureGate.includes("moduleCodes: ['ADM09']") &&
    featureGate.includes('requireModuleAssignment: true'),
  'Feature gate must require ADM09 assignment for handover'
);
assert(
  featureMigration.includes("feature_key <> 'handover'"),
  'SQL feature gate must require explicit handover assignment'
);
assert(
  migration.includes('alter table public.handover_packages enable row level security') &&
    migration.includes("public.can_write_feature_record(organization_id, locked_by, 'handover')"),
  'Handover package table must enforce handover feature gate through RLS'
);
assert(
  badge.includes('ortm.activeHandoverBadge') &&
    layout.includes('<ActiveHandoverBadge />'),
  'Dashboard shell must render the active handover badge'
);

for (const requiredClass of [
  '.active-handover-badge',
  '.handover-reference-grid',
  '.handover-pending-panel',
  '.offline-handover-panel',
  '.offline-handover-card'
]) {
  assert(css.includes(requiredClass), `CSS missing ${requiredClass}`);
}

for (const messageKey of [
  'taskAdminInventory.modules.handover',
  'taskAdminInventory.handover.fields.currentOperation',
  'taskAdminInventory.handover.referenceGroups.openTasks',
  'taskAdminInventory.handover.receiver.pending',
  'taskAdminInventory.handover.validation.operationRequired',
  'taskAdminInventory.handover.offline.exportButton',
  'taskAdminInventory.handover.offline.importTitle',
  'taskAdminInventory.handover.offline.warning',
  'handover.badge.active'
]) {
  assert(englishKeys.includes(messageKey), `English messages missing ${messageKey}`);
}

for (const locale of locales) {
  const localeKeys = flattenKeys(readJson(`messages/${locale}.json`)).sort();

  assert(
    JSON.stringify(localeKeys) === JSON.stringify(englishKeys),
    `${locale} message keys do not match English`
  );
}

assert(packageJson.scripts?.['smoke:handover'], 'package.json must expose smoke:handover');
assert(
  packageJson.scripts?.['test:offline-handover'],
  'package.json must expose test:offline-handover'
);

console.log(
  JSON.stringify(
    {
      handoverModule: true,
      workflowTransitions: 6,
      referencedRecordsOnly: true,
      auditActions: ['create', 'send', 'accept', 'reject', 'approve', 'close'],
      featureGate: 'handover'
    },
    null,
    2
  )
);
