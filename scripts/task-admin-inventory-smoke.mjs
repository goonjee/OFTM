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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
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

const page = readText('app/[locale]/(dashboard)/task-manager-admin-inventory/page.tsx');
const component = readText('components/task-admin/TaskAdminInventoryWorkspace.tsx');
const persistence = readText('lib/supabase/taskAdminPersistence.ts');
const genericPersistence = readText('lib/supabase/persistence.ts');
const css = readText('app/globals.css');
const packageJson = readJson('package.json');
const englishMessages = readJson('messages/en.json');
const englishKeys = flattenKeys(englishMessages).sort();

assert(
  page.includes('<TaskAdminInventoryWorkspace />'),
  'Task/Admin/Inventory route must render the workspace component'
);

for (const token of [
  'evaluateFeatureGate',
  'deriveEntitlements',
  'inventory_write',
  'tasks_write',
  'max_users',
  'multi_user_sync',
  'InventoryItemDraft',
  'ReminderDraft',
  'CrewTaskDraft',
  'ModuleAssignmentDraft',
  'saveInventoryItem',
  'saveReminder',
  'saveCrewTask',
  'saveModuleAssignment',
  'saveHandoverPackage',
  'loadHandoverSuggestions',
  'requiresSupervisorApproval',
  'ReportExportPanel',
  'buildFoundationReportSet',
  'pendingApprovalTasks',
  'overdueTasks',
  'auditLogs',
  'lockedModules'
]) {
  assert(component.includes(token), `Workspace missing ${token}`);
}

for (const inventoryField of [
  'itemName',
  'category',
  'partNumber',
  'serialNumber',
  'sizeSpecification',
  'unitOfMeasure',
  'quantityOnHand',
  'minimumStock',
  'location',
  'condition',
  'expiryDate',
  'lastInspection',
  'nextInspection',
  'supplier',
  'notes'
]) {
  assert(component.includes(inventoryField), `Inventory field missing ${inventoryField}`);
}

for (const reminderType of [
  'bopPressureTest',
  'bopFunctionTest',
  'pitDrill',
  'tripDrill',
  'wellControlDrill',
  'fireDrill',
  'h2sDrill',
  'mudPumpInspection',
  'pressureGaugeCalibration',
  'safetyValveCheck'
]) {
  assert(component.includes(reminderType), `Reminder type missing ${reminderType}`);
}

for (const table of [
  'inventory_items',
  'reminders',
  'tasks',
  'module_assignments',
  'approvals',
  'audit_logs'
]) {
  assert(persistence.includes(table), `Task admin persistence missing ${table}`);
  assert(genericPersistence.includes(`'${table}'`), `Generic persistence missing ${table}`);
}

for (const messageKey of [
  'taskAdminInventory.modules.inventory',
  'taskAdminInventory.modules.reminders',
  'taskAdminInventory.modules.tasks',
  'taskAdminInventory.modules.handover',
  'taskAdminInventory.modules.reports',
  'taskAdminInventory.modules.users',
  'taskAdminInventory.modules.dashboard',
  'taskAdminInventory.handover.actions.send',
  'taskAdminInventory.handover.receiver.pending',
  'taskAdminInventory.reports.actions.csv',
  'taskAdminInventory.dashboard.pendingApprovals',
  'taskAdminInventory.dashboard.overdueTasks',
  'taskAdminInventory.dashboard.recentChanges',
  'taskAdminInventory.dashboard.lockedModules',
  'taskAdminInventory.dashboard.syncStatus'
]) {
  assert(englishKeys.includes(messageKey), `English messages missing ${messageKey}`);
}

for (const requiredClass of [
  '.task-admin-page',
  '.task-admin-module',
  '.task-admin-form-grid',
  '.task-admin-reminder-grid',
  '.task-admin-user-grid',
  '.task-admin-dashboard-grid',
  '.task-admin-dashboard-lists',
  '.handover-reference-grid',
  '.handover-pending-panel',
  '.report-export-panel'
]) {
  assert(css.includes(requiredClass), `CSS missing ${requiredClass}`);
}

for (const locale of locales) {
  const localeKeys = flattenKeys(readJson(`messages/${locale}.json`)).sort();

  assert(
    JSON.stringify(localeKeys) === JSON.stringify(englishKeys),
    `${locale} message keys do not match English`
  );
}

assert(
  packageJson.scripts?.['smoke:task-admin-inventory'],
  'package.json must expose smoke:task-admin-inventory'
);

console.log(
  JSON.stringify(
    {
      taskAdminInventoryWorkspace: true,
      modulesChecked: 7,
      permissionsEngine: true,
      supabasePersistenceTables: 6,
      remindersChecked: 10
    },
    null,
    2
  )
);
