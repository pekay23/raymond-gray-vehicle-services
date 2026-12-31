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

## Deployment preparation and blocker

Read-only inventory of active staging version `80f97b0c-a369-46d5-bea1-551949dc9978` found existing ASSETS, IMAGES, STAGING_ACCESS_TOKEN, VEHICLE_BOOKINGS_STAGE (Durable Object), VMMS_VEHICLE_SERVICES_API (service), intake HMAC/key secrets, smoke secrets and booking limits/flags. The checked-in staging config does not reproduce that complete deployment. Do not deploy it over the active Worker. The local staging-worker.ts is the proposed adapter entrypoint, not a verified reproduction of that active version.

Before any upload, recover and review the exact active source, generated Worker module exports (including VehicleBookingDO), full binding metadata and original deployment configuration. Preserve every existing binding and secret with an approved deployment mechanism. A version view does not recover secret values or establish source equivalence. The read-only preflight script intentionally blocks deployment until this review is complete.

Proposed additions only are STAGING_CUSTOMER_DB (approved isolated D1), STAGING_VMMS (private service binding to raymond-gray-vmms-employee-stage), STAGING_CATCHMENT_ORIGIN, STAGING_CATCHMENT_KEY_ID=rg-catchment-pilot-v2, STAGING_CATCHMENT_HMAC_SECRET (dedicated secret), and the bounded enable flag. Keep STAGING_ACCESS_TOKEN protection. Apply both customer and staging budget migrations to the approved isolated DB; insert a single reviewed <=900-second window and synthetic link/session records. VMMS independently enforces its own budget and scope.

CI must verify exact candidate heads, focused synthetic contract and budget tests, lint, TypeScript, Next and staging Worker builds, dry-run module exports and full binding preservation. The existing production deploy workflow is not a staging entrypoint. No staging upload workflow is enabled. Billing, resource isolation, protected secret provisioning, exact source recovery and owner review remain mandatory before a separately approved deployment.
