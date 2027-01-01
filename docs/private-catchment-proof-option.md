# Private catchment proof option

The existing staging Worker must remain unchanged. Its protected deployed multipart snapshot has not been reproduced exactly from Git. A wrapper passed unauthenticated local delegation only. Existing DO state, assets, secrets, cron and authenticated behavior have not been proved preserved.

Proposed separate Worker name: raymond-gray-vehicle-services-catchment-proof. No workers.dev exposure, preview URLs, custom domain or public routes. Use a bounded private invocation mechanism approved by the owner. Do not add or replace triggers on the existing Worker.

Proposed isolated D1 name: raymond-gray-vehicle-services-catchment-proof. Verify account-specific included D1 capacity and cost before creation. Bind STAGING_CUSTOMER_DB only to this database. Apply the customer schema and staging budget migration. Seed only the fixed synthetic identity, request and a single 15-minute window with a 20-call maximum. Store a redacted one-shot result in this database.

Bind STAGING_VMMS to raymond-gray-vmms-employee-stage only. Provision a dedicated protected STAGING_CATCHMENT_HMAC_SECRET matching the VMMS scoped verifier, with key ID rg-catchment-pilot-v2. No production secrets, Hyperdrive or additional paid subscriptions. Disable all proof access after the window and remove the temporary Worker, bindings and database under an approved cleanup plan. VMMS independently enforces identity, time and call budget.

Current CI candidate 2b4eae9e9b2671e1f5753e1af1e52dff2943d7df passed run 53004406635. A separate Worker entrypoint, private invocation and result persistence still need implementation and exact-head CI before any deployment. The active staging version 80f97b0c remains untouched.

## Code-only candidate

The separate catchment-proof-worker.ts exports a named SyntheticCatchmentProof RPC entrypoint. Its default HTTP handler always returns 404. There are no routes, schedules, workers.dev or preview URLs. A separately approved private caller must bind the named entrypoint. A durable D1 claim prevents a second run, and the existing atomic budget limits signed calls to 20 within 15 minutes. Only status codes are persisted. Failure leaves the run non-retryable.

The review config contains no provisioned resources or secrets. Before a separately approved deployment, verify account-specific Workers and D1 included capacity, existing usage and billing period, service binding availability and no paid upgrades. Supply only the approved isolated D1 binding, private VMMS service binding, protected HMAC and synthetic session token. Apply the three local migrations and seed only the fixed synthetic records and one ready window. Confirm VMMS grants, its independent budget and exact key. After the window disable the proof, revoke the caller binding and secret, then retire the synthetic records and delete only the newly approved resources. Keep the existing staging and production Workers unchanged.

The invoice probe uses the fixed request UUID as an intentionally unavailable synthetic invoice ID; its expected denial must be reviewed against the VMMS fixture. The harness stops on the first non-success. No hosted execution is authorized by this config.
