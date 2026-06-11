import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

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

const component = readText('components/mud-system/MudSystemWorkspace.tsx');
const diagram = readText('components/diagrams/MudSystemFlowDiagram.tsx');
const helper = readText('lib/mud-system/volumes.ts');
const page = readText('app/[locale]/(dashboard)/mud-system/page.tsx');
const css = readText('app/globals.css');
const packageJson = readJson('package.json');

assert(
  page.includes('<MudSystemWorkspace />'),
  'Mud System page must render MudSystemWorkspace'
);

for (const moduleTitle of [
  'Mud System Diagram',
  'Tank/Pit Volume Tracking',
  'Mud Type Grouping',
  'Mud Properties',
  'Mud Volumetric Calculators',
  'Mud Mixing / Weight-Up / Dilution placeholders',
  'Brine / Salt Table placeholders',
  'Mud Daily Report placeholder'
]) {
  assert(component.includes(moduleTitle), `Missing module: ${moduleTitle}`);
}

for (const token of [
  'calculateTankVolumeBbl',
  'calculateMudGroupVolumes',
  'rectangularTankVolume',
  'verticalCylindricalTankVolume',
  'horizontalCylindricalTankVolume',
  'active_mud',
  'reserve_mud',
  'kill_mud',
  'slug_mud',
  'brine',
  'water',
  'diesel_base_oil',
  'waste',
  'TODO_SOURCE_REQUIRED'
]) {
  assert(
    component.includes(token) || helper.includes(token) || diagram.includes(token),
    `Mud System missing ${token}`
  );
}

for (const token of [
  "from '@xyflow/react'",
  'ReactFlow',
  'NodeResizer',
  'Handle',
  'addEdge',
  'applyEdgeChanges',
  'nodesDraggable',
  'nodesConnectable',
  'MudSystemFlowDiagram',
  'Save layout to local JSON',
  'Saved mud system layout JSON',
  'Refresh tank volume labels',
  'referenceId',
  'referenceKind',
  'volumeLabel',
  'Mud tanks',
  'Ground pits',
  'Water tanks',
  'Diesel/base oil tanks',
  'Brine tanks',
  'Trip tank',
  'Slug pit',
  'Mixing hopper',
  'Shale shakers',
  'Centrifuge',
  'Desander',
  'Desilter',
  'Mud cleaner',
  'Degasser',
  'Mud pumps',
  'Return flowline',
  'Suction line'
]) {
  assert(
    component.includes(token) || diagram.includes(token),
    `Mud System diagram missing ${token}`
  );
}

for (const propertyLabel of [
  'Mud weight',
  'Funnel viscosity',
  'PV',
  'YP',
  'Gels',
  'pH',
  'Chlorides',
  'Calcium',
  'Sand',
  'Solids',
  'Oil/water ratio',
  'API fluid loss',
  'HTHP fluid loss',
  'Filter cake',
  'Electrical stability'
]) {
  assert(component.includes(propertyLabel), `Missing property: ${propertyLabel}`);
}

for (const className of [
  '.mud-system-grid',
  '.mud-flow-shell',
  '.mud-flow-palette',
  '.mud-flow-canvas',
  '.mud-flow-node-inner',
  '.mud-tank-table',
  '.mud-group-summary',
  '.mud-properties-grid',
  '.mud-daily-report'
]) {
  assert(css.includes(className), `CSS missing ${className}`);
}

assert(
  packageJson.scripts?.['test:mud-system'],
  'package.json missing test:mud-system'
);
assert(
  packageJson.dependencies?.['@xyflow/react'],
  '@xyflow/react dependency must be declared'
);
assert(
  packageJson.scripts?.['smoke:mud-system'],
  'package.json missing smoke:mud-system'
);

console.log(
  JSON.stringify(
    {
      mudSystemWorkspace: true,
      modulesChecked: 8,
      localTankState: true,
      groupVolumes: true,
      mudProperties: true,
      sourceRequiredPlaceholders: true
    },
    null,
    2
  )
);
