import nextEnv from "@next/env";
import { productionReadiness } from "../lib/production-readiness";

nextEnv.loadEnvConfig(process.cwd());
const checks = productionReadiness(process.env);
console.log("Customer launch configuration — local environment only; provider verification still required.");
for (const check of checks) console.log(`${check.configured ? "CONFIGURED" : "BLOCKED"} ${check.id}: ${check.requirement}`);
console.log("No credentials, customer records or provider settings were changed. See docs/production-readiness.md for the launch runbook.");
process.exitCode = checks.every(check => check.configured) ? 0 : 1;
