import { z } from "zod";

const uuid = z.uuid();
const location = z.object({
  address: z.string().trim().min(1).max(500),
  point: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict().nullable(),
  correctedByCustomer: z.boolean(),
  capture: z.object({ source: z.enum(["search","device","manual"]), capturedAt: z.iso.datetime({offset:true}), accuracyMetres: z.number().nonnegative().max(100000).nullable() }).strict(),
}).strict();
export const browserSubmission = z.object({
  externalRequestId: uuid, deliveryId: uuid, revision: z.number().int().positive(),
  vehicleReference: z.string().trim().min(1).max(160),
  service: z.enum(["roadside", "home", "workplace", "mobile-service", "mobile-repair", "recovery"]),
  pickup: location, destination: location.nullable(),
  condition: z.string().trim().min(1).max(4000), destinationAgreement: z.boolean(),
}).strict().refine(d => d.service !== "recovery" || (!!d.destination && d.destinationAgreement), "Confirm the recovery destination.");
export const browserTracking = z.object({ externalRequestId: uuid, deliveryId: uuid }).strict();
export const browserApproval = z.object({
  externalRequestId: uuid, deliveryId: uuid, quoteId: uuid.nullable(), disclosureDigest: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  decision: z.enum(["accept", "callback"]), consent: z.literal(true),
}).strict().refine(d => d.decision === "accept" ? !!d.quoteId && !!d.disclosureDigest : !!d.quoteId === !!d.disclosureDigest);
export const browserInvoice = z.object({ externalRequestId: uuid, invoiceId: uuid }).strict();
export const browserZone = z.object({}).strict();
export type BrowserSubmission = z.infer<typeof browserSubmission>;
export type BrowserTracking = z.infer<typeof browserTracking>;
export type BrowserApproval = z.infer<typeof browserApproval>;
