# Direct Vehicle Services → VMMS: local review only

Exact baseline Vehicle Services 67633fd1f708cc9998452ee0552fdf087e881532; VMMS reference-generation contract 2d5c2439 and subsequently agreed optional flat reportedContactEmail. Nothing has been deployed. No live binding, flag, namespace, credentials, routes or pricing changed.

- VMMS is sole reference and operational record owner. Client creates a cryptographically random 256-bit private tracking code, derives stable booking UUID, preserves the immutable form and code in sessionStorage before first call. It never sends/synthesizes bookingReference. Receipt only shows VMMS-returned RGVS-12 and private code; receipt metadata stays in the same browser session, user should save code privately. No WhatsApp URL or message contains private code/booking ID. No email sends.
- One SQLite DO per booking; atomic reserve stores exact payload + delivery UUID + hash of private code; concurrent exact deliveries reuse UUID/payload, VMMS provides idempotency. Rate limit separate hashed source buckets and per-booking tracking/attempts. No globally shared lookup or public reference-only authorization. VMMS tracking requires both stored ID and matching returned reference.
- Local defaults for review: 30 days payload/entitlement, another 30-day non-payload tombstone, max 8 delivery attempts, 10 tracking/minute/booking, 12 requests/minute/source. Limits configurable within validated safe bounds; expiry test uses synthetic 1-day shifted clock in local fixture. No automated delivery scheduler yet; customer retry is bounded and exact; approve final retention, reconciliation policy and abuse limits before real staging. Consider purging PII sooner after confirmed while retaining payload digest in future revision. No automatic reassignment and no payment/price publication.
- Worker wrapper must bind private named VMMS entrypoint and DO namespace through isolated stage only after review. Next API routes fail closed: no Platform fallback. Direct UI flag remains disabled in all existing config. Local fixture alone mounts direct handler. Production wrapper/origin/access controls and current Cloudflare config unchanged.
- Staging requires a new SQLite Durable Object namespace and migration + dedicated VMMS named binding, scoped service credentials, rate/retention approval and real authenticated protected stage smoke (synthetic only). No public VMMS API or shared edge token.

Local tests:
`node tests/fixtures/run-direct-local.mjs` (requires pinned installed Miniflare 5 and bun; bundles to owned temp, mock VMMS service, actual Workerd SQLite DO)
`bun test tests/direct-vehicle-service.test.mjs`
`bunx --no-install tsc --noEmit --incremental false`
Browser: `VEHICLE_SERVICES_DIRECT_ENABLED=true node node_modules/next/dist/bin/next dev --webpack --port 3018 --hostname 127.0.0.1`; run `node tests/fixtures/run-direct-browser.mjs` with installed Playwright/Chrome (optional PLAYWRIGHT_MODULE and CHROME_PATH). Only loopback requests and fixture responses; no real parent API, geocoding, contact or email.

Test-only clock advance and mocked VMMS are exported only in fixture; never deploy fixture. No general production release implied.
