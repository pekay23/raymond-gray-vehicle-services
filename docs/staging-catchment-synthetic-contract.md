# Conditional synthetic staging proof

Local adapter only. No hosted binding, migration, deployment or billing change is authorized by this document. Keep the adapter disabled until zero-cost capacity and owner approval are verified.

## Restricted contract

- Worker: raymond-gray-vehicle-services-staging, behind existing STAGING_ACCESS_TOKEN authorization.
- Set STAGING_CATCHMENT_SYNTHETIC_ENABLED=true only during an approved proof window.
- STAGING_CATCHMENT_ORIGIN must be the exact HTTPS staging workers.dev origin.
- STAGING_CUSTOMER_DB must be an explicitly isolated synthetic D1 binding with migrations/customer/0001_customer_sessions.sql applied. No production or shared customer database.
- Provision only a synthetic session for VMMS subject rg-catchment-pilot-customer-20261231 and vehicle rg-catchment-pilot-vehicle-20261231. External request UUID is c02b4b5b-8b6f-4a31-8c09-1c81a9000004.
- STAGING_VMMS is a private service binding to raymond-gray-vmms-employee-stage. Requests use https://raymond-gray-vmms-employee-stage.workers.dev and the five existing signed v2 paths for requests, tracking, approvals, zone and invoice. No public network fallback.
- STAGING_CATCHMENT_KEY_ID must equal rg-catchment-pilot-v2. STAGING_CATCHMENT_HMAC_SECRET is a dedicated staging-only secret shared with the VMMS scoped verifier. Never reuse production keys.
- Apply migrations/staging/0001_synthetic_budget.sql only to the isolated staging D1. Insert exactly one owner-reviewed catchment-synthetic-v2 window with Unix-second start/end no more than 900 seconds apart and used=0. Migration alone activates nothing. Atomic reservations cap outbound signed calls at 20, including failed attempts and retries. Triggers prohibit resets, window changes and deletion. VMMS must independently enforce its own <=20 budget.
- VMMS must independently enforce the synthetic subject, vehicle, request UUID, scoped actor grants and bounded proof window. Confirm the exact service binding name, key window, database isolation and grants with its owner.

All other staging APIs and writes remain denied. The adapter uses the existing local session and durable consent store, checks the synthetic identity and request ID, and delegates signature and business checks to VMMS. Zone has no request ID. The normal production worker does not import this adapter.

## Verification

The focused synthetic test verifies 20 reservations, denial of call 21 and reset prevention. It also covers missing/disabled bindings, origin rejection, identity denial, request ID denial, signed service destination and the successful scoped request. TypeScript and lint pass. Hosted service bindings, D1 capacity, billing, migrations, Auth registration and VMMS grants remain unverified. Do not deploy or enable until the owners approve the isolated resources and proof window.
