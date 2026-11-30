# Complimentary membership access

Permanent access can be granted in the server-side `ssc_complimentary_memberships` table in the relevant billing environment. This table has no public write endpoint. Each record retains its grant date, reason and optional revocation date; revoke rather than delete a grant.

Access requires a Clerk-authenticated user with a verified primary email matching an active grant. New grants bind `clerk_user_id` to that exact account and support password or social sign-in. Legacy grants with no account ID still require a matching attached Google account. Deleting and recreating an account does not transfer an account-bound grant. Client metadata, URL parameters and unverified emails cannot grant access. This does not grant administrator permissions.

The shared membership resolver returns active membership before requesting Stripe subscription status. No Stripe subscription, coupon, payment or referral commission is created by this grant. Membership checkout already rejects active members, and card checkout uses the existing member-only payment flow. Existing Stripe subscriptions, if any, are not canceled or altered by a grant.

Annual benefits use the grant anniversary for their existing per-year eligibility checks. The internal `complimentary:<Clerk user ID>` benefit identifier is not a Stripe subscription ID. The profile shows complimentary access without renewal or cancellation controls. Other members retain their existing Stripe billing behavior.
