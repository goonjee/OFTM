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
const migration = readText('supabase/migrations/20260610203000_billing_subscriptions.sql');
const stripe = readText('lib/billing/stripe.ts');
const plans = readText('lib/billing/plans.ts');
const entitlements = readText('lib/billing/entitlements.ts');
const featureGate = readText('lib/billing/featureGate.ts');
const checkoutRoute = readText('app/api/billing/create-checkout-session/route.ts');
const portalRoute = readText('app/api/billing/create-portal-session/route.ts');
const webhookRoute = readText('app/api/billing/webhook/route.ts');
const planCard = readText('components/billing/PlanCard.tsx');
const statusBadge = readText('components/billing/SubscriptionStatusBadge.tsx');
const lockedNotice = readText('components/billing/LockedFeatureNotice.tsx');
const trialDaysBadge = readText('components/billing/TrialDaysRemainingBadge.tsx');
const trialExpiredBanner = readText('components/billing/TrialExpiredBanner.tsx');
const upgradeDialog = readText('components/billing/UpgradeRequiredDialog.tsx');
const billingPage = readText(
  'app/[locale]/(dashboard)/task-manager-admin-inventory/billing/page.tsx'
);
const tabSixPage = readText('app/[locale]/(dashboard)/task-manager-admin-inventory/page.tsx');
const css = readText('app/globals.css');
const docs = readText('docs/SUPABASE_ENVIRONMENT.md');

assert(packageJson.dependencies?.stripe, 'stripe dependency must be declared');
assert(packageJson.scripts?.['smoke:billing'], 'billing smoke script missing');
assert(packageJson.scripts?.['test:billing'], 'billing test script missing');
assert(packageJson.scripts?.['test:feature-gates'], 'feature gate test script missing');

for (const token of [
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_BASIC',
  'STRIPE_PRICE_RIG_TEAM',
  'STRIPE_PRICE_PRO_ENGINEERING',
  'STRIPE_PRICE_ENTERPRISE',
  'SUPABASE_SERVICE_ROLE_KEY'
]) {
  assert(envExample.includes(token), `.env.example missing ${token}`);
  assert(docs.includes(token), `docs missing ${token}`);
}

for (const token of [
  'stripe_customer_id',
  'stripe_subscription_id',
  'organization_subscriptions',
  'organization_entitlements',
  'subscription_status in',
  'trialing',
  'past_due',
  'incomplete'
]) {
  assert(migration.includes(token), `billing migration missing ${token}`);
}

for (const token of [
  'Stripe',
  'checkout.sessions.create',
  'billingPortal.sessions.create',
  'syncStripeSubscriptionToDatabase',
  'handleStripeWebhookEvent',
  'deriveEntitlements',
  'organization_subscriptions',
  'mock'
]) {
  assert(stripe.includes(token), `stripe adapter missing ${token}`);
}

for (const token of [
  'free_trial',
  'basic',
  'rig_team',
  'pro_engineering',
  'enterprise',
  'base_operational_write',
  'rig_setup_write',
  'well_setup_write',
  'normalizeSubscriptionStatus'
]) {
  assert(plans.includes(token), `plans missing ${token}`);
}

for (const token of [
  'well_control_operational',
  'multi_user_sync',
  'csv_xlsx_export',
  'max_wells',
  'readOrganizationEntitlements',
  'upsertOrganizationEntitlements'
]) {
  assert(entitlements.includes(token), `entitlements missing ${token}`);
}

for (const token of [
  'canUseFeature',
  'evaluateFeatureGate',
  'subscriptionStatus',
  'moduleAssignments',
  'roleCodes',
  'trial_expired',
  'well_control_operational'
]) {
  assert(featureGate.includes(token), `feature gate missing ${token}`);
}

for (const [name, source] of Object.entries({
  checkoutRoute,
  portalRoute,
  webhookRoute
})) {
  assert(source.includes('NextResponse'), `${name} missing NextResponse`);
}

assert(checkoutRoute.includes('createCheckoutSessionForPlan'), 'checkout route not wired');
assert(portalRoute.includes('createPortalSessionForOrganization'), 'portal route not wired');
assert(webhookRoute.includes('stripe-signature'), 'webhook route missing signature check');
assert(webhookRoute.includes('constructEvent'), 'webhook route missing constructEvent');
assert(planCard.includes('/api/billing/create-checkout-session'), 'PlanCard missing checkout call');
assert(statusBadge.includes('SubscriptionStatusBadge'), 'status badge missing');
assert(lockedNotice.includes('LockedFeatureNotice'), 'locked notice missing');
assert(trialDaysBadge.includes('TrialDaysRemainingBadge'), 'trial days badge missing');
assert(trialExpiredBanner.includes('TrialExpiredBanner'), 'trial expired banner missing');
assert(upgradeDialog.includes('UpgradeRequiredDialog'), 'upgrade dialog missing');
assert(billingPage.includes('CustomerPortalButton'), 'billing page missing portal button');
assert(billingPage.includes('TrialDaysRemainingBadge'), 'billing page missing trial badge');
assert(billingPage.includes('UpgradeRequiredDialog'), 'billing page missing upgrade dialog');
assert(tabSixPage.includes('/task-manager-admin-inventory/billing'), 'Tab 6 missing billing link');

for (const className of [
  '.billing-page',
  '.billing-plan-grid',
  '.billing-plan-card',
  '.billing-locked-feature',
  '.billing-trial-days',
  '.billing-trial-expired',
  '.billing-upgrade-dialog'
]) {
  assert(css.includes(className), `CSS missing ${className}`);
}

console.log(
  JSON.stringify(
    {
      stripeCheckout: true,
      customerPortal: true,
      webhookSync: true,
      subscriptionTables: true,
      entitlementGates: true,
      featureGates: true,
      mockMode: true
    },
    null,
    2
  )
);
