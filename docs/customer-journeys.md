# Customer journeys and booking integration

The home page links to six request categories and a verified update page. Fleet services and vehicle advice remain available as enquiries. Roadside and recovery requests have prominent safety guidance. No dispatch or appointment is promised.

## Current integration state

The platform accepts a UUID `clientRequestId` and returns `success`, `persisted`, `bookingReference`, `jobId`, `bookingStatus`, `vmmsTransferStatus` and a private `trackingToken` when configured. Reusing an ID with changed details returns 409. The platform and VMMS agents report local database verification of replay and signed delivery. Production provisioning and deployed cross-service verification remain pending.

The website returns 503 from `/api/booking` while `BOOKING_CONTRACT_V2_ENABLED` is unset or false. When enabled, the proxy forwards the agreed V2 form to the platform and only accepts a persisted response. The browser retains the draft in session storage. The client submission contains `journey`, `fullName`, `whatsappNumber`, `email`, `vehicleMake`, `vehicleModel`, `vehicleYear`, `regNumber`, `vin`, `mileage`, `powertrain`, `servicePackage`, `attendance`, `location`, `mobility`, `safetyConcerns`, `incidentType`, `requestedRecovery`, `recoveryDestination`, `payerType`, `payerName`, `claimReference`, `preferredDate`, `preferredTime`, `description`, `diagnosticEquipmentRequested`, `consent`, `honeypot`, `clientRequestId` and `formLoadedAt`. No online upload is provided.

The gated tracking form submits the reference and private tracking token to `/api/booking/track`. The platform verifies the token and queries VMMS. Only the service request status is shown. A converted or closed request does not establish technical completion. Enable the flag only after the platform and VMMS deployments, service identity, grants, secrets and cross-service checks are confirmed.

## Pricing

The December 16 initial rates are GHS 250 for routine servicing attendance, GHS 400 for repair callout including the first hour, GHS 650 for roadside assistance including the first hour, GHS 300 per additional authorised man-hour and GHS 600 per authorised diagnostic equipment visit. The platform has not supplied an active pricing endpoint. The form therefore states that a quotation is needed. No GHS 500 rate is shown.

## Customer wording

A request is reviewed before attendance, price or work is confirmed. The received state requires a persisted marker and reference. An uncertain response retains the same request ID for retry. WhatsApp opens an enquiry and retains the form. Tracking directs customers to the team for identity verification. No insurer decision, payment or job status is inferred.

## Verification

Local browser checks covered all seven landing points, six category selections at 375 px, form fields, no horizontal page overflow, the unavailable API gate, mocked lost responses, retry after reload, and a blocked WhatsApp window. Screenshots are in `reports/customer-journeys`. A real booking, platform spam enforcement, authenticated tracking, active pricing and VMMS transfer require the platform implementation and integration tests against a disposable environment. No customer messages were sent.

## Review against the five December documents

- Operating Remuneration Charges and Billing Model and Software Build Add On 7 Dec cover operational jobs, cost records, authorisation, payroll and billing. Those functions belong to the platform and VMMS. The public site collects enquiry details and does not calculate payroll or invoice customers.
- The 16 Dec Developer Addendum replaces the original GHS 500 combined callout with separate tariffs. The site does not publish an active rate without a platform price response. Owner and staff sign-in links lead to their respective VMMS entry points.
- The Operational Financial Management prompt covers internal cost centres, financial controls and reporting. These remain in the operational systems.
- The EV Assessment Developer Brief requires qualified review and separate insurer decisions. The public assessment journey captures an enquiry and claim reference when available. Technical reports, approval and insurer decisions require the operational workflow.

The public site cannot establish whether the platform has saved or transferred a request until the agreed API is implemented. The verified update page currently directs customers to the vehicle team. Production pricing and secure evidence upload remain unavailable on this site.
