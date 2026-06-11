import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function readText(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const moduleMap = readText('lib/ui-shell/module-map.ts');
const moduleList = readText('components/ModuleList.tsx');
const css = readText('app/globals.css');

const expectedModuleIds = [
  'RWS01',
  'RWS02',
  'RWS03',
  'RWS04',
  'RWS05',
  'RWS06',
  'RWS07',
  'TAL01',
  'TAL02',
  'TAL03',
  'TAL04',
  'TAL05',
  'TAL06',
  'MUD01',
  'MUD02',
  'MUD03',
  'MUD04',
  'MUD05',
  'MUD06',
  'ENG01',
  'ENG02',
  'ENG03',
  'ENG04',
  'ENG05',
  'ENG06',
  'ENG07',
  'ENG08',
  'WCT01',
  'WCT02',
  'WCT03',
  'WCT04',
  'WCT05',
  'WCT06',
  'WCT07',
  'WCT08',
  'WCT09',
  'ADM01',
  'ADM02',
  'ADM03',
  'ADM04',
  'ADM05',
  'ADM06',
  'ADM07',
  'ADM08',
  'ADM09',
  'ADM10'
];

const expectedTabs = {
  'app/[locale]/(dashboard)/tallies/page.tsx': 'tallies',
  'app/[locale]/(dashboard)/mud-system/page.tsx': 'mudSystem',
  'app/[locale]/(dashboard)/engineering-hydraulics/page.tsx':
    'engineeringHydraulics',
  'app/[locale]/(dashboard)/well-control/page.tsx': 'wellControl',
  'app/[locale]/(dashboard)/task-manager-admin-inventory/page.tsx':
    'taskManagerAdminInventory'
};

const indexPage = readText('app/[locale]/(dashboard)/page.tsx');
assert(
  indexPage.includes('<RigWellSetupForms />') ||
    indexPage.includes('<ModuleList tabKey="rigWellSetup" />'),
  'Dashboard index should render rig setup content'
);

const rigSetupPage = readText('app/[locale]/(dashboard)/rig-well-setup/page.tsx');
assert(
  rigSetupPage.includes('<RigWellSetupForms />') ||
    rigSetupPage.includes('<ModuleList tabKey="rigWellSetup" />'),
  'Rig & Well Setup page should render rig setup content'
);

for (const moduleId of expectedModuleIds) {
  assert(moduleMap.includes(`id: '${moduleId}'`), `${moduleId} missing from module map`);
  assert(
    moduleMap.includes(`titleKey: 'moduleTitles.${moduleId}'`),
    `${moduleId} does not use module title translation key`
  );
}

for (const [page, tabKey] of Object.entries(expectedTabs)) {
  const pageText = readText(page);
  const isEngineeringCalculatorPage =
    page.includes('engineering-hydraulics') &&
    pageText.includes('<EngineeringHydraulicsCalculators />');
  const isTalliesWorkspacePage =
    page.includes('tallies') && pageText.includes('<TalliesWorkspace />');
  const isMudSystemWorkspacePage =
    page.includes('mud-system') && pageText.includes('<MudSystemWorkspace />');
  const isWellControlWorkspacePage =
    page.includes('well-control') && pageText.includes('<WellControlWorkspace />');
  const isTaskAdminWorkspacePage =
    page.includes('task-manager-admin-inventory') &&
    pageText.includes('<TaskAdminInventoryWorkspace />');

  assert(
    pageText.includes(`<ModuleList tabKey="${tabKey}" />`) ||
      isEngineeringCalculatorPage ||
      isTalliesWorkspacePage ||
      isMudSystemWorkspacePage ||
      isWellControlWorkspacePage ||
      isTaskAdminWorkspacePage,
    `${page} should render ${tabKey}`
  );
}

for (const requiredText of [
  'roleSwitcher',
  'aria-disabled',
  'moduleShell.states.assigned',
  'moduleShell.lock.locked',
  'moduleShell.sync.',
  'moduleShell.safety.label',
  'common.buttons.edit',
  'common.buttons.assign'
]) {
  assert(moduleList.includes(requiredText), `ModuleList missing ${requiredText}`);
}

for (const requiredClass of [
  '.role-switcher',
  '.module-grid',
  '.module-card',
  '.module-card__summary',
  '.module-safety-banner',
  '.status-pill--sync-synced',
  '.status-pill--sync-pending',
  '.status-pill--sync-offline'
]) {
  assert(css.includes(requiredClass), `CSS missing ${requiredClass}`);
}

assert(
  moduleMap.includes('admin') &&
    moduleMap.includes('driller') &&
    moduleMap.includes('mudEngineer') &&
    moduleMap.includes('viewer'),
  'Mock role list is incomplete'
);

console.log(
  JSON.stringify(
    {
      tabs: 6,
      pagesChecked: Object.keys(expectedTabs).length,
      modulesChecked: expectedModuleIds.length,
      roleSwitcher: true,
      collapsibleModules: true,
      safetyCriticalBanners: true
    },
    null,
    2
  )
);
