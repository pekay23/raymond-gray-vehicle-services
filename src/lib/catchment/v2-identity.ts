// Integration seam. Replace only with a verified session/explicit VMMS link.
// Never derive a subject or vehicle grant from email or browser input.
export type VerifiedCustomerLink = {
  subject: string;
  vehicleReferences: readonly string[];
};
export type IdentityServices = {
  resolve(request: Request): Promise<VerifiedCustomerLink | null>;
  recordConsent(link: VerifiedCustomerLink, input: {
    externalRequestId: string; quoteId: string; decision: "accept" | "callback"; deliveryId: string;
  }): Promise<string | null>;
};
export const customerIdentity: IdentityServices = {
  async resolve() { return null; },
  // VMMS persists the signed consent intent in its atomic delivery ledger.
  // The stable delivery UUID makes a retry use the same consent reference.
  async recordConsent(_link, input) { return "vehicle-services:" + input.deliveryId; },
};
// No supported Vehicle Services customer session or local account mapping exists
// yet. Staff sessions and provider tokens are not customer sessions.
export const customerIdentityReady = false;

// The proposed projection lacks explicit exclusions and does not establish
// the payer mapping. Enable only after the hosted disclosure contract is verified.
export const customerQuoteAcceptanceReady = false;
