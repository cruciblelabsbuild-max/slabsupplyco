type Environment = Record<string, string | undefined>;
export type ReadinessCheck = { id: string; configured: boolean; requirement: string };

// Configuration evidence only: never call providers, mutate records, or print secrets.
// A configured value is not proof of domain verification, delivery, or recovery.
export function productionReadiness(env: Environment): ReadinessCheck[] {
  const present = (...names: string[]) => names.every(name => Boolean(env[name]?.trim()));
  const yes = (...names: string[]) => names.every(name => env[name] === "true");
  return [
    { id: "clerk-live", configured: !!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_live_") && !!env.CLERK_SECRET_KEY?.startsWith("sk_live_"), requirement: "Clerk production instance, verified domain and Google OAuth configuration" },
    { id: "stripe-live-code", configured: false, requirement: "Migrate test-only membership, customer ownership, checkout, order, webhook and email guards together; live billing is not implemented" },
    { id: "stripe-live-config", configured: !!env.STRIPE_SECRET_KEY?.startsWith("sk_live_") && present("STRIPE_ANNUAL_PRICE_ID", "STRIPE_WEBHOOK_SECRET") && /^https:\/\/billing\.stripe\.com\/p\/login\/(?!test_)[A-Za-z0-9]+$/.test(env.STRIPE_CUSTOMER_PORTAL_URL || ""), requirement: "Separate live Stripe price, first-year coupon, webhook and customer portal; do not install live keys before code migration" },
    { id: "canonical-origin", configured: env.APP_URL === "https://www.slabsupply.co", requirement: "Canonical customer origin https://www.slabsupply.co" },
    { id: "inventory-database", configured: present("INVENTORY_DATABASE_URL") || present("INVENTORY_POSTGRES_URL") || present("INVENTORY_URL"), requirement: "Dedicated customer database; separately verify isolation, backups and restore" },
    { id: "public-forms-database", configured: present("CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_D1_DATABASE_ID", "CLOUDFLARE_D1_API_TOKEN"), requirement: "Persistent public contact/analytics database" },
    { id: "worker-auth", configured: (env.CRON_SECRET?.length || 0) >= 32, requirement: "Strong scheduled-worker authentication secret" },
    { id: "email-config", configured: present("RESEND_API_KEY", "RESEND_WEBHOOK_SECRET") && (env.EMAIL_UNSUBSCRIBE_SECRET?.length || 0) >= 32 && yes("EMAIL_SENDING_ENABLED"), requirement: "Email delivery, signed webhooks and stable unsubscribe signing" },
    { id: "promotional-address", configured: present("EMAIL_BUSINESS_MAILING_ADDRESS"), requirement: "Verified business mailing address for customer promotional emails" },
    { id: "shippo-live", configured: env.SHIPPING_PROVIDER === "shippo" && env.SHIPPO_MODE === "live" && !!env.SHIPPO_LIVE_TOKEN?.startsWith("shippo_live_") && yes("SHIPPO_AUTOMATION_ENABLED", "SHIPPO_LIVE_ACTIVATION_APPROVED", "SHIPPO_PRODUCTION_READY") && env.SHIPPO_TEST_WORKFLOWS_ENABLED !== "true", requirement: "Separately approved live shipping activation; test labels must be disabled" },
    { id: "shipping-verification", configured: yes("SHIPPO_BUSINESS_ADDRESS_VERIFIED", "SHIPPO_PACKAGING_VERIFIED", "SHIPPO_COLLECTIBLES_COVERAGE_VERIFIED") && present("SHIPPO_COMPANY_ADDRESS", "SHIPPO_BUSINESS_EMAIL", "SHIPPO_BUSINESS_PHONE", "SHIPPO_PACKING_PROFILES", "SHIPPO_COVERAGE_REFERENCE", "SHIPPO_WEBHOOK_TOKEN"), requirement: "Confirmed real receiving address, measured packaging and verified collectible coverage" },
  ];
}
