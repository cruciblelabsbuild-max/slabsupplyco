import { annualMembership } from "./membership-plan";
export const enrollmentTermsVersion = annualMembership.termsVersion;
export function hasRecentEnrollmentConsent(value: unknown, now = Date.now()) {
  if (!value || typeof value !== "object") return false;
  const consent = value as Record<string, unknown>;
  return consent.version === annualMembership.termsVersion && typeof consent.at === "number" && Number.isFinite(consent.at) && now >= consent.at && now - consent.at < 30 * 60 * 1000;
}
