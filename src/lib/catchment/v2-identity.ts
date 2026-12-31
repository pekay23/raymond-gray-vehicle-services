// Integration seam. Replace only with a verified session/explicit VMMS link.
// Never derive a subject or vehicle grant from email or browser input.
export type VerifiedCustomerLink = {
  subject: string;
  vehicleReferences: readonly string[];
};
export type IdentityServices = {
  resolve(request: Request): Promise<VerifiedCustomerLink | null>;
  recordConsent(link: VerifiedCustomerLink, input: {
    externalRequestId: string; quoteId: string | null; disclosureDigest: string | null; decision: "accept" | "callback"; deliveryId: string;
  }): Promise<string | null>;
};
