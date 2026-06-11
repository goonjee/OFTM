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

const formComponent = readText('components/rig-setup/RigWellSetupForms.tsx');
const diagramComponent = readText('components/diagrams/RigWellSchematicDiagram.tsx');
const rigSetupSources = `${formComponent}\n${diagramComponent}`;
const rigPage = readText('app/[locale]/(dashboard)/rig-well-setup/page.tsx');
const indexPage = readText('app/[locale]/(dashboard)/page.tsx');
const layout = readText('app/[locale]/layout.tsx');
const css = readText('app/globals.css');
const packageJson = JSON.parse(readText('package.json'));

for (const dependency of ['react-hook-form', 'zod', '@xyflow/react']) {
  assert(
    packageJson.dependencies?.[dependency],
    `${dependency} must be listed as a dependency`
  );
}

assert(formComponent.includes("from 'react-hook-form'"), 'React Hook Form import missing');
assert(formComponent.includes("from 'zod'"), 'Zod import missing');
assert(formComponent.includes('makeZodResolver'), 'Zod resolver wiring missing');

for (const moduleTitle of [
  'Rig Profile',
  'Mud Pump Setup',
  'Tank / Pit / Storage Setup',
  'Solids Control Equipment',
  'BOP Stack Setup',
  'Well Setup',
  'Casing / Open-Hole Section Profile',
  'Unit System and Admin Lock',
  'Survey Import / Trajectory Source Placeholder'
]) {
  assert(formComponent.includes(moduleTitle), `${moduleTitle} missing`);
}

for (const token of [
  'Add row',
  'Update row',
  'Remove',
  'Admin locked',
  'Local only',
  'Source / trace placeholder',
  'unitLabels',
  'oilfield',
  'si',
  'm³',
  'bbl',
  'Horizontal cylinder',
  'Frustum tank',
  'Trapezoidal pit',
  'Volume measurement method',
  'Manual volume',
  'Dip from dimensions',
  'Ullage from dimensions',
  'Ullage x volume per unit',
  'Volume per inch/centimeter',
  'Strap chart - dip',
  'Grating air gap',
  'TODO_SOURCE_REQUIRED: dimension-based volume is not implemented',
  'Pump type / liners',
  'Quadruplex (4 liners)',
  'Pump efficiency',
  'Efficiency-adjusted output per stroke',
  'calculateTheoreticalPumpOutputPerStroke',
  'pumpStrokeLength',
  'RigWellSchematicDiagram',
  'initialBopComponents',
  'Blind/shear rams',
  'ImportWizard',
  'validateSurveyRows',
  'TODO_SOURCE_REQUIRED: trajectory calculations',
  'Export normalized survey CSV',
  'psi',
  'kPa'
]) {
  assert(formComponent.includes(token), `Expected token missing: ${token}`);
}

for (const variableKey of [
  'water_depth',
  'air_gap',
  'pump_type',
  'pump_liner_count',
  'pump_liner_size',
  'pump_stroke_length',
  'pump_efficiency_percent',
  'pump_output',
  'tank_measurement_method',
  'tank_grating_air_gap',
  'tank_dip_or_ullage',
  'tank_volume',
  'tank_diameter',
  'strap_chart_file',
  'sidpp',
  'sicp',
  'measured_depth_md',
  'true_vertical_depth_tvd',
  'bop_component_position',
  'bop_pressure_rating',
  'bop_layout_json',
  'survey_station_source',
  'trajectory_calculation_review',
  'hole_diameter',
  'casing_id',
  'unit_system_id',
  'lock_status'
]) {
  assert(formComponent.includes(variableKey), `${variableKey} trace missing`);
}

for (const token of [
  "from '@xyflow/react'",
  'ReactFlow',
  'applyNodeChanges',
  'nodesDraggable',
  'Save layout to local JSON',
  'Saved layout JSON',
  'Schematic diagram only',
  'not certified',
  'Rig mast / derrick',
  'Rig floor / rotary table',
  'Wellhead',
  'Annular preventer',
  'Pipe rams',
  'Blind/shear rams',
  'Choke line',
  'Kill line',
  'Choke manifold',
  'Mud return line',
  'Standpipe / rotary hose',
  'componentSortValue'
]) {
  assert(rigSetupSources.includes(token), `Diagram missing ${token}`);
}

assert(
  layout.includes("@xyflow/react/dist/style.css"),
  'React Flow stylesheet should be imported by locale layout'
);

for (const className of [
  '.rig-flow-shell',
  '.rig-flow-canvas',
  '.react-flow__node.rig-flow-node',
  '.rig-flow-actions',
  '.bop-table'
]) {
  assert(css.includes(className), `CSS missing ${className}`);
}

assert(
  rigPage.includes('<RigWellSetupForms />'),
  'Rig & Well Setup page should render local forms'
);
assert(
  indexPage.includes('<RigWellSetupForms />'),
  'Dashboard index should render local forms'
);

console.log(
  JSON.stringify(
    {
      rigSetupForms: true,
      modulesChecked: 9,
      usesReactHookForm: true,
      usesZod: true,
      localRows: true,
      adminLocks: true,
      sourceTracePlaceholders: true,
      surveyImport: true,
      reactFlowDiagram: true
    },
    null,
    2
  )
);
