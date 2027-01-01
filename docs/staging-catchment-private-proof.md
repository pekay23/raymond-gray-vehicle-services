# Private synthetic catchment proof

The separate `catchment-proof-worker.ts` exports `SyntheticCatchmentProof.run` as a named RPC entrypoint. Its default HTTP handler returns 404. The review-only Wrangler config disables workers.dev and previews and declares no routes or triggers. It contains no provisioned bindings. No hosted deployment is authorized by this file. The existing staging Worker and its bindings remain untouched. The older staging binding proposal is historical and must not be deployed.

## Scope for owner review

- Proposed Worker `raymond-gray-vehicle-services-catchment-proof`, private named entrypoint only. An explicitly approved private caller must bind the named entrypoint. Identify that caller and its change/rollback before approval. There is no public or scheduled trigger.
- Proposed isolated D1 `raymond-gray-vehicle-services-catchment-proof`, bound as `STAGING_CUSTOMER_DB`. Apply `migrations/customer/0001_customer_sessions.sql` and both `migrations/staging` files only to that database. Seed one synthetic linked customer, vehicle and session using the existing session-hash semantics, one ready proof row and one immutable budget window of at most 900 seconds. No production or shared customer data.
- Bind `STAGING_VMMS` privately to `raymond-gray-vmms-employee-stage`. Set the exact approved staging origin for the internal request, key ID `rg-catchment-pilot-v2`, a dedicated protected `STAGING_CATCHMENT_HMAC_SECRET` matching VMMS, and a protected synthetic session token. Provision secrets through approved secret custody only. Enable the proof only for the approved window.
- Synthetic customer `rg-catchment-pilot-customer-20261231`, vehicle `rg-catchment-pilot-vehicle-20261231`, request `c02b4b5b-8b6f-4a31-8c09-1c81a9000004`. The database atomically claims the run once and reserves each signed call before transport, with a maximum of 20 including failures. VMMS must independently enforce its matching scope, key, window and budget.
- RPC results and persisted results contain action/status only. A complete state means execution ended, including on failure. Review each status. The invoice probe intentionally uses the request UUID as an unavailable invoice ID and may be denied. The harness stops on a non-2xx response. Confirm expected results with VMMS before approval.

## Account capacity and preflight

Historical read-only inventory reported Workers Paid Standard, Dec 12–Jan 12 usage of 120,450 requests and 14,235,168 CPU ms against 10 million requests and 30 million CPU ms included, and zero D1 databases. This is a historical snapshot, not a current billing guarantee. No D1 usage analytics were available in that inventory.

Before provisioning, the account owner must verify the current billing period, current Workers request/CPU usage, included D1 database/storage/read/write limits and current account usage, projected pilot and caller usage, service-binding availability and any overage or minimum charge. Confirm no subscription, Hyperdrive or paid upgrade is required. Record account-specific evidence and obtain approval for the exact Worker, database, caller binding, secrets, migrations and cleanup. Stop if capacity or costs cannot be verified. No credentials or resource IDs are supplied here.

## Rollback and cleanup

Disable invocation by removing the approved caller binding and disabling the proof. Revoke the dedicated key with VMMS and remove proof secrets. Retain only approved redacted evidence, then delete the newly approved proof Worker and isolated D1 under the agreed cleanup authorization. Verify the existing staging and production Workers remain unchanged and confirm resource removal. Never reset the budget or retry a claimed run without a separately approved new scope.

## Verification boundary

CI tests synthetic identity, signing, budget and one-shot denial behavior, lint, TypeScript, application builds and a Wrangler dry-run. It does not establish hosted binding behavior, current billing capacity, VMMS authorization, actual RPC invocation or a successful hosted end-to-end run. No resources have been created or deployed by this candidate.
