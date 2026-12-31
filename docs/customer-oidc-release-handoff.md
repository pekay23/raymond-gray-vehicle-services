# Customer OIDC and catchment release handoff

## Status

The isolated Vehicle Services candidate implements customer sign-in, local sessions, explicit account and vehicle links, signed back-channel logout and durable consent. No client, secret, D1 database, identity link, production grant or policy approval has been created. No deployment or activation has taken place.

## Auth registration request

Review these exact callbacks after the routes are deployed in a disabled release.

| Setting | Proposed value |
| --- | --- |
| Issuer | `https://auth.raymond-gray.org/api/auth` |
| Product | Vehicle Services customer web |
| Client | Dedicated confidential web client per environment, ID and owner to be assigned by Auth |
| Token authentication | `client_secret_basic`, authorization code, PKCE S256 |
| Scope | `openid` |
| Callback | `https://vehicleservices.raymond-gray.org/api/auth/customer/oidc/callback` |
| Post-logout callback | `https://vehicleservices.raymond-gray.org/api/auth/customer/oidc/logout/callback` |
| Back-channel logout | `https://vehicleservices.raymond-gray.org/api/auth/customer/oidc/backchannel-logout` |
| Back-channel session required | Yes, signed ID tokens must contain `sid` |
| Local session | Opaque host-only Secure HttpOnly SameSite=Lax cookie, fixed 60-minute lifetime |
| Logout | Sign out of Vehicle Services revokes the local session. Explicit shared logout is supported by POST `/api/auth/customer/logout?shared=1` with same-origin protection. |
| Secret custody | Approved Cloudflare Worker secret `CUSTOMER_OIDC_CLIENT_SECRET`; registration and rotation owner to be confirmed |

Auth must confirm signed ID token and logout token claims, exact audience, JWKS, PKCE, back-channel delivery/retry, end-session behavior, registration owner, technical contact and review date. The client ID is provided through `CUSTOMER_OIDC_CLIENT_ID`. No email or global roles are used for linking.

## Persistence and provisioning

Obtain approval for an isolated Cloudflare D1 database and retention policy. The release workflow accepts its approved UUID through the `CUSTOMER_D1_DATABASE_ID` repository variable. The upload preparation adds the `CUSTOMER_DB` binding only when that variable is present. Apply `migrations/customer/0001_customer_sessions.sql` to the approved database before enabling sign-in. No database is provisioned by this code.

An authorized operator must explicitly verify the issuer/subject, VMMS customer subject and each vehicle against approved evidence. Create link records inactive, then activate them with reviewed evidence references. VMMS must independently provision and verify the corresponding identity/vehicle links and evidence. There is no public linking or email-matching endpoint. Link and vehicle identity fields are immutable. Status changes require a new evidence reference and are audited. Revoke by changing active status with new evidence; customer status changes invalidate existing sessions. Vehicle access is checked on every request and again by VMMS. Do not delete records to revoke them.

Consent is persisted before sending the signed request. A delivery ID is bound to the account, session, request, decision and disclosure. Conflicting reuse fails closed. VMMS independently records and validates the signed intent and staff verify payer evidence before dispatch. After a session expires or is revoked, an unconfirmed decision requires staff reconciliation. Preserve immutable consent and logout records under the approved retention policy. Schedule cleanup of expired login transactions and sessions. Retain revoked provider-session tombstones for the approved replay and token lifetime window.

Signed back-channel logout verifies issuer, audience, signature, event, session ID, age and absence of nonce. It revokes matching sessions and blocks late callbacks for the revoked provider session. Replayed logout events are idempotent. If provider delivery fails, local expiry bounds access. Test actual provider delivery and incident revocation before release.

## Release gates

1. Deploy the callbacks with `CUSTOMER_AUTH_ENABLED` and `VMMS_CATCHMENT_V2_ENABLED` unset or false. Do not enable acceptance. Review and provision the isolated D1 resource and migration, and register the exact client with Auth.
2. Configure approved Worker bindings and secret custody. Set `CUSTOMER_ORIGIN` to the production origin. Verify hosted login, PKCE, session reuse, logout, back-channel revocation, unlinked denial and cross-customer/vehicle denial with approved test identities.
3. VMMS must approve its scoped actor, dedicated signing key and confirmed v2 contract, and independently verify ownership, replay, disclosure and consent. Configure the approved VMMS origin, key ID and secret. `VMMS_CATCHMENT_V2_CONTRACT_CONFIRMED` and `VMMS_CATCHMENT_V2_ENABLED` remain false until the protected release gate is approved.
4. Management and Finance must approve boundary, operating policy, tariffs, membership and payer terms. Only then enable `CUSTOMER_CATCHMENT_ACCEPTANCE_ENABLED` after hosted disclosure and supplementary approval UAT. Keep v1 unchanged.

## Local verification

Run `bun test tests/customer-auth.test.ts tests/catchment-v2.test.ts`, `npm run lint`, `npx tsc --noEmit --incremental false`, `npm run build`, and both catchment browser scripts. Synthetic OIDC tests exercise signed ID and logout tokens, issuer/audience/nonce/signature/expiry, PKCE and code replay. SQLite tests exercise explicit links, session and consent revocation. Browser tests cover sign-in, linked vehicles, mobile and desktop. The production vinext Worker was exercised under local Workerd with disposable D1 for session reuse, CSRF, unlinked vehicle denial and revocation. Set `CUSTOMER_WORKER_BUNDLE` to the prepared production bundle directory and run `node scripts/test-customer-worker.mjs`. Wrangler dry run passed with and without a synthetic D1 binding. Hosted Auth, VMMS, D1 provisioning and live customer UAT remain unverified.
