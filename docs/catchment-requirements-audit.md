# Customer catchment requirements audit

Scope: implementation plan and developer addendum in Downloads, compared with Vehicle Services candidate 911bed765f673ec58160132c88e2cf837e8cf2e7 and VMMS catchment candidate 849ceaeef4c30fb051eb69bcaa13a2a462b17f79 (matrix also reviewed against dec3dd589ad056c7e6f0807c4b1c5a8709ea16c8). This audit is engineering evidence and does not approve activation.

| Requirement | Evidence | Remaining gate |
| --- | --- | --- |
| Redesign and responsive journeys | Customer catchment and tracking pages, navigation, map search/correction and manual entry. Desktop and mobile browser scripts pass. | Hosted visual and accessibility acceptance |
| Customer identity | OIDC PKCE, signed token validation, opaque sessions, explicit links, revocation and consent tests. | Auth registration, actual callback/back-channel and approved identity linking |
| Direct booking and privacy | Signed VMMS v2 gateway, owner checks, no-store, stable delivery/revision handling. No Platform forwarding. | Hosted contract and scoped actor/key verification |
| Accra/Tema and geographic review | Approved zone projection, capture metadata, manual review, inbound/outward explanations. | Management-approved reference, method, boundary and effective policy |
| Local, home, workplace, roadside and recovery | Service selection and destination agreement, server eligibility and separate entitlement. | Verified account/package rules and dispatch/safety review |
| Inbound exception | UI describes verified local eligibility and destination review. | VMMS verifies address, safety and availability; no automatic dispatch |
| Quote and mileage | Server itemisation, legs, validity, payer, membership exclusions and disclosure digest. | Finance-approved tariffs, routing and approved manual estimates, taxes and premiums |
| Approval, callback, revisions | Synthetic enabled browser checks pass for retry, revision, quote, acceptance, callback and invoice. Durable consent is bound to session and disclosure. | Hosted supplementary approval and payer verification; acceptance gate remains closed |
| Invoice and private tracking | Subject-bound lookup and invoice summary, no public lookup. | Independent finance access and issued invoice; no invoice discovery or PDF in v2 |
| Operations and partners | VMMS owns operational jobs, safety, pricing and grants. | Independent VMMS dispatch/finance acceptance; regional partner activation excluded |

## Verification

Exact candidate CI [53078662213](https://github.com/pekay23/raymond-gray-vehicle-services/actions/runs/53078662213) passed 18 synthetic tests, lint, TypeScript, builds and Worker dry-run. Both browser scripts were rerun locally at this head at 1280×800 and 390×844. They cover the real local page with disabled submission and a synthetic enabled harness. They do not prove hosted integration. Remote main was 1122b4d1c361f9e7c5bc40e65f28e034e3b4a22b at review. No production release of this candidate was verified.

## Private hosted proof plan

After exact owner approval, provision only the isolated proof resources and dedicated secret, seed the fixed synthetic identity and bounded window, and preserve all existing VMMS bindings. The proposed existing private VMMS caller would temporarily bind VS SyntheticCatchmentProof as VS_CATCHMENT_PROOF. Verify the VMMS → VS → VMMS service cycle before relying on it. No public route, preview or extra grant. Invoke once and compare both upstream and gateway status against the private proof matrix. Zone 409 and invoice 403 are denial probes. Submission, tracking and callback must each return 200. These results cannot establish quote acceptance or policy correctness without separately authorized synthetic policy fixtures.

Disable gates, remove the temporary binding by restoring the approved prior VMMS version, revoke the dedicated key and retire the VMMS fixture. Retain redacted evidence and audit, then remove only approved isolated proof resources. Verify original bindings and production remain unchanged. No hosted mutation, paid resource or deploy is authorized by this audit.
