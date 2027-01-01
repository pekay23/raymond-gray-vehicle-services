# Private proof rehearsal

Vehicle code head 911bed765f673ec58160132c88e2cf837e8cf2e7 passed CI 53078662213. Documentation-only local commit 44edd39 follows it. VMMS catchment head 849ceaeef4c30fb051eb69bcaa13a2a462b17f79 was exported to a disposable directory. No hosted settings were changed.

Local browser tests passed at desktop and mobile widths for gated navigation and synthetic enabled journeys. The 18 Vehicle identity, contract and proof tests passed. VMMS restricted PostgreSQL and Workerd proof passed its checksummed ledger, ACL, signed request, replay/conflict, path/subject denial, unapproved zone and revocation checks. The local Workerd run used the newer Vehicle Miniflare/workerd binary because the available VMMS dependency binary could not support the compatibility date. The disposable fixture import was adjusted only in the temporary export.

The combined cross-project script did not pass against the private employee-stage entrypoint. It expects a different gateway and fixture. An older general candidate bundle also failed the ledger guard. Neither result establishes the proposed private service cycle. The private VMMS proof and Vehicle gateway tests remain separate evidence.

Before approval, add a local two-service binding rehearsal against the exact private VMMS entrypoint and restricted fixture, with real synthetic Vehicle session/link/consent storage. Exercise named RPC, expected denial matrix, replay, revoked links, and removal of the caller binding. Do not use a production bundle or weaken ledger guards. Record exact heads and runtime versions.

Proposed approval scope remains the isolated proof Worker and D1, dedicated key, fixed synthetic records, maximum 15 minutes/20 signed calls, and temporary VS_CATCHMENT_PROOF binding to SyntheticCatchmentProof on the private VMMS employee-stage Worker. Preserve all existing bindings. VMMS must approve its own temporary version and fixture. Remove caller binding and disable gates after one invocation, revoke key, retire fixture, retain redacted evidence and remove only approved new resources. Recheck capacity and obtain explicit approval before any hosted action. The service cycle remains unverified.

## Direct private rehearsal result

The actual Vehicle staging adapter and customer session store were exercised against the exact VMMS private Workerd receiver and restricted PostgreSQL fixture at VMMS 849ceae. Synthetic linked session, signed revision and replay, tracking, callback consent, unlinked vehicle denial, zone and invoice denial, and revoked session denial passed. VMMS fixture retirement and disposable database shutdown completed. The local transport bridged to the private Workerd worker from Node, so the hosted named RPC/service-binding cycle and binding removal remain unverified. No actual operational approval was exercised.

The assertion fragment is in tests/fixtures/private-vmms-rehearsal.fragment.txt. The injection script accepts only a disposable temporary VMMS export and never edits an active checkout. The rehearsal used the newer Vehicle Workerd binary for compatibility. No hosted changes occurred.

## Named RPC and service binding cycle

The local Workerd cycle passed using the actual Vehicle proof bundle and private VMMS bundle from 849ceae, with a local wrapper exposing only the named caller. The VMMS → VS named RPC → VMMS service binding returned zone 409, submission/tracking/callback 200 and invoice 403. Five signed calls were recorded. The second invocation was denied by the one-shot claim. Removing the caller binding in a replacement local configuration returned binding-removed. The disposable PostgreSQL fixture was retired and the runtime stopped.

The rehearsal implementation is `scripts/private-catchment-cycle.mjs`. It requires the disposable VMMS PostgreSQL fixture and private Worker bundle. Build the Vehicle bundle with Wrangler `deploy --dry-run --config wrangler.catchment-proof.review.json --outdir /tmp/rg-vs-proof-bundle`. Set RG_VS_PROOF_BUNDLE to override the bundle path. Invoke the exported cycle from the disposable VMMS fixture after seeding, passing its restricted loopback connection string and private bundle path. The caller wrapper is a local test shim. Hosted caller deployment, binding preservation and approval remain unverified. Existing CI checks the code and dry-run, and does not run this cross-project cycle.
