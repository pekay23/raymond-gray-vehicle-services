import { createHash, createHmac } from "node:crypto";

// Proposed header names require VMMS agreement. Canonical bytes match its
// bookingSignature method, path, timestamp, delivery UUID and body digest.
export function signDelivery(path: string, body: string, deliveryId: string, keyId: string, secret: string, timestamp = new Date().toISOString()) {
  const digest = createHash("sha256").update(body, "utf8").digest("hex");
  const signature = createHmac("sha256", secret).update(["POST", path, timestamp, deliveryId, digest].join("\n")).digest("hex");
  return {
    "Content-Type": "application/json",
    "x-vehicle-services-key-id": keyId,
    "x-vehicle-services-timestamp": timestamp,
    "x-vehicle-services-delivery-id": deliveryId,
    "x-vehicle-services-body-sha256": digest,
    "x-vehicle-services-signature": signature,
  };
}
