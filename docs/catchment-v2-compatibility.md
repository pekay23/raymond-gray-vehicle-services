# Vehicle Services and VMMS catchment v2

## Release status

The isolated Vehicle Services candidate starts at `4fbf4fae4d2bcef9e73bd0b5b41026d9ceccb662` and incorporates the contract review at `8f50690` and disclosure review at `f6e78fa`. The comparison target is VMMS `b6bfce8`. The original working tree, VMMS and Platform were not edited. Existing v1 routes and pages remain unchanged.

Direct submission is disabled. Both environment gates default to false, and the production customer identity resolver returns no link. Acceptance has an additional closed release gate. Setting environment variables alone cannot enable these features. No deployment, push or hosted calls were performed.

## Compatibility matrix

| Area | Vehicle Services implementation | VMMS dependency |
| --- | --- | --- |
| Entry and locations | Separate local assistance and private tracking pages. Search, device location, map correction, manual address and coordinates carry capture metadata. | VMMS determines eligibility, route, tariff and availability. Uncertain locations go to review. |
| Boundary | Display the approved zone projection, revision, measurement method and boundary handling. No browser eligibility calculation. | Supply an effective approved zone. Road boundaries without a polygon cannot be drawn precisely. |
| Journeys | Roadside, home, workplace, mobile service, mobile repair and recovery use the six proposed kinds. Recovery requires destination agreement. Explain inbound exception and excluded outward and outside-to-outside towing. | Verify local entitlement, destination, safety and availability independently. |
| Identity | Server injects the subject only after verified session and explicit vehicle link. Browser-supplied subjects are rejected. Production resolver remains closed. | Register a Vehicle Services OIDC client and establish a server-side session and explicit issuer/subject-to-VMMS link. VMMS verifies active evidence and revocation. No email matching. |
| Signing | HMAC covers method, exact path, timestamp, delivery UUID and SHA-256 body digest. Compare VMMS reference vector. Secret stays server-side. | Confirm hosted origins, key ID, rotation, clock tolerance and secret distribution. |
| Delivery and revisions | Retry retains UUID and bytes. A revision keeps the external ID and increments revision with a new delivery UUID. Unconfirmed IDs survive reload in session storage for private reconciliation. | Atomic immutable delivery replay and conflicting-byte rejection. Revision invalidates old quote bindings. Confirm retention and recovery after lost responses. |
| Tracking | Signed subject-bound lookup, no-store responses and external ID checks. No public lookup. | Enforce ownership and revocation before replay or read. |
| Quotes | Render server-supplied item lines, totals, tariff, validity, billable legs, credit, payer and safety. No browser pricing. | The revised projection supplies payer, membership status, covered and excluded services, and a quote-bound disclosure digest. VMMS verifies payer binding and current safety state. |
| Decisions | Callback and acceptance UI support consent and stable delivery IDs. Acceptance sends the displayed disclosure digest. VMMS checks the current quote, payer, safety and expiry on first delivery. Exact retries bypass mutable client prechecks. Callback may omit a quote. The production acceptance gate is closed. | Persist signed consent in the atomic delivery ledger and independently verify payer evidence before operational approval. Agree full disclosure and supplementary approval semantics. Callback requires an existing quote. |
| Invoice | Private issued invoice summary by supplied invoice ID and request ID. | Enforce ownership, payer and finance grant. The contract returns a digest and summary, without a PDF or invoice discovery endpoint. |
| Failures | Generic access errors, review conflicts, retry-later and unknown-outcome states. | Confirm hosted error semantics and whether conflicts can write. Retry the stored delivery after an unknown outcome; VMMS checks current access before replaying the immutable receipt. |

## Activation and management decisions

1. Register the dedicated customer client and implement the supported opaque server-side session and explicit account/vehicle linking. The Auth OIDC client contract describes the required boundary. Staff sessions and provider tokens cannot substitute for customer sessions.
2. Confirm the exact hosted v2 routes and schemas, scoped service actor grants, key rotation, delivery retention, lost-response reconciliation and audit handling. VMMS routes are proposed and unregistered in the tested candidate.
3. Obtain management and Finance approval for boundary, policy, tariff, payer and membership terms. Confirm the revised disclosure digest, safety review, supplementary approvals and callback workflow. Agree invoice document access if required.
4. Run hosted acceptance for identity isolation, revocation, signing, replay, private tracking, pricing, quote revisions and consent. Obtain release approval before enabling any gate.

A disabled release is safe with respect to this feature's direct submissions in the tested local configuration. Preserve both disabled gates and the closed identity and acceptance seams during integration. The new pages explain the pause and contact route. Normal release review and hosted acceptance remain outstanding.

## Verification

- Vehicle Services synthetic contract tests compare the four core schemas, capture and detailed-result schemas, zone and invoice schemas, and the VMMS signature vector. They cover forged subjects, unlinked vehicles, origin, replay, quote checks and invoice ID binding.
- Local Chrome at desktop and mobile sizes exercises the actual Next entry points with submission disabled, synthetic geocoding, pin correction and manual entry. A separate test-only Vite harness exercises enabled components with synthetic responses, lost-response retry, revision, quote acceptance, callback and invoice.
- The cross-project test runs VMMS Fastify against the actual Vehicle Services gateway using synthetic PostgreSQL 18.7 data. It covers scoped identity, payer separation, disclosure, replay, revocation, revision and review. The unmodified local Worker bundle also runs under Workerd for migration rollback, restricted ACL, health/session, ledger drift, disabled and enabled signed v2. A temporary extension of the VMMS ledger proof exercises the actual Vehicle Services gateway through enabled Workerd for submission, tracking, callback, revision, replay and ownership denial. Full quote acceptance is tested through Fastify. No hosted Worker was contacted.
- TypeScript and Next production build pass. ESLint passes without warnings.

Run `bun test tests/catchment-v2.test.ts`, `npx tsc --noEmit --incremental false`, `npm run lint`, `npm run build`, `npm run test:catchment-browser` and `npm run test:catchment-enabled-browser`. The synthetic enabled browser test covers payer and exclusions, expiry, lost-decision reload and retry, callback without a quote, and invoice.

For cross-project reproduction, run `python3 scripts/test-catchment-cross-project.py` with `VMMS_PROOF_ROOT` pointing to an isolated installed VMMS candidate at `32cdc40`, `PG_BIN` pointing to PostgreSQL binaries, `VMMS_CATCHMENT_WORKER_BUNDLE` pointing to the locally dry-run bundled candidate, and `VMMS_MINIFLARE_PACKAGE` pointing to the installed Miniflare package.json. The script creates and removes a loopback-only disposable database. Its Workerd gateway extension runs a temporary copy of the VMMS proof and leaves the VMMS tree unchanged. The Worker bundle is produced using Wrangler `deploy --dry-run` only.
