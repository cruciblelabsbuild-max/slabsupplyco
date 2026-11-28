import { test } from "node:test";
import assert from "node:assert/strict";
import { productionReadiness } from "../lib/production-readiness";
test("development credentials and missing settings never pass a launch check", () => {
  const checks = productionReadiness({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_example", CLERK_SECRET_KEY: "sk_test_example", STRIPE_SECRET_KEY: "sk_test_example", SHIPPO_MODE: "test" });
  assert.ok(checks.every(check => !check.configured));
});
test("live-looking credentials cannot activate billing without isolated live configuration", () => {
  const checks = productionReadiness({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_example", CLERK_SECRET_KEY: "sk_live_example", STRIPE_SECRET_KEY: "sk_live_example" });
  assert.equal(checks.find(c => c.id === "clerk-live")?.configured, true);
  assert.equal(checks.find(c => c.id === "stripe-live-code")?.configured, false);
  assert.equal(checks.find(c => c.id === "stripe-live-config")?.configured, false);
});
test("shipping remains blocked when test documents are enabled alongside live settings", () => {
  const checks = productionReadiness({ SHIPPING_PROVIDER: "shippo", SHIPPO_MODE: "live", SHIPPO_LIVE_TOKEN: "shippo_live_example", SHIPPO_AUTOMATION_ENABLED: "true", SHIPPO_LIVE_ACTIVATION_APPROVED: "true", SHIPPO_PRODUCTION_READY: "true", SHIPPO_TEST_WORKFLOWS_ENABLED: "true" });
  assert.equal(checks.find(c => c.id === "shippo-live")?.configured, false);
});

test("explicit isolated live configuration passes billing configuration checks only",()=>{
 const env={STRIPE_MODE:"live",VERCEL_ENV:"production",STRIPE_LIVE_SECRET_KEY:"rk_live_example",STRIPE_LIVE_ANNUAL_PRICE_ID:"price_live",STRIPE_LIVE_WEBHOOK_SECRET:"whsec_fixture",STRIPE_LIVE_PORTAL_CONFIGURATION_ID:"bpc_fixture",INVENTORY_LIVE_DATABASE_URL:"postgresql://fixture",STRIPE_LIVE_ACTIVATION_APPROVED:"true"};
 assert.equal(productionReadiness(env).find(c=>c.id==="stripe-live-config")?.configured,true);
 assert.equal(productionReadiness({...env,STRIPE_LIVE_ACTIVATION_APPROVED:"false"}).find(c=>c.id==="stripe-live-config")?.configured,false);
});
