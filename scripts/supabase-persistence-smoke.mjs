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

const packageJson = readJson('package.json');
const envExample = readText('.env.example');
const docs = readText('docs/SUPABASE_ENVIRONMENT.md');
const client = readText('lib/supabase/client.ts');
const auth = readText('lib/supabase/auth.ts');
const persistence = readText('lib/supabase/persistence.ts');
const rigAdapter = readText('lib/supabase/rigWellSetupPersistence.ts');
const tallyAdapter = readText('lib/supabase/talliesPersistence.ts');
const rigComponent = readText('components/rig-setup/RigWellSetupForms.tsx');
const talliesComponent = readText('components/tallies/TalliesWorkspace.tsx');

assert(
  packageJson.dependencies?.['@supabase/supabase-js'],
  '@supabase/supabase-js dependency must be declared'
);
assert(
  packageJson.scripts?.['smoke:supabase-persistence'],
  'Supabase persistence smoke script must be declared'
);

for (const token of [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY'
]) {
  assert(envExample.includes(token), `.env.example missing ${token}`);
  assert(docs.includes(token), `Supabase docs missing ${token}`);
}

for (const token of [
  'createClient',
  'persistSession',
  'detectSessionInUrl',
  'getSupabaseBrowserClient'
]) {
  assert(client.includes(token), `Supabase client missing ${token}`);
}

for (const token of [
  'loadAuthProfile',
  "from('profiles')",
  'client.auth.getUser'
]) {
  assert(auth.includes(token), `Auth helper missing ${token}`);
}

for (const token of [
  'mockContext',
  'localStorage',
  'writeAuditLog',
  "from('audit_logs')",
  'replaceScopedRecords',
  'upsertRecord',
  'organizations',
  'rigs',
  'wells',
  'well_sections',
  'mud_pumps',
  'tanks',
  'bop_components',
  'solids_control_equipment',
  'survey_stations',
  'tally_sets',
  'tally_items',
  'mud_properties',
  'tasks',
  'inventory_items',
  'reports',
  'export_jobs'
]) {
  assert(persistence.includes(token), `Persistence layer missing ${token}`);
}

for (const token of [
  'loadRigWellSetupSnapshot',
  'saveRigProfile',
  'saveWellSetup',
  'saveMudPumps',
  'saveTanks',
  'saveBopComponents',
  'saveSurveyStations'
]) {
  assert(rigAdapter.includes(token), `Rig adapter missing ${token}`);
  assert(rigComponent.includes(token), `Rig component missing ${token}`);
}

for (const token of [
  'loadTalliesSnapshot',
  'saveTallyRows',
  'tally_sets',
  'tally_items'
]) {
  assert(tallyAdapter.includes(token), `Tallies adapter missing ${token}`);
}

for (const token of [
  'loadTalliesSnapshot',
  'saveTallyRows',
  'Mock persistence',
  'Supabase connected',
  'Save tally table'
]) {
  assert(talliesComponent.includes(token), `Tallies component missing ${token}`);
}

console.log(
  JSON.stringify(
    {
      supabaseClient: true,
      authAwareProfileLoading: true,
      mockModeFallback: true,
      auditLogHelper: true,
      rigWellSetupPersistence: true,
      talliesPersistence: true
    },
    null,
    2
  )
);
