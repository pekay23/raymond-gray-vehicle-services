import { createHash, createHmac } from "node:crypto";

export function signedClientIpHeaders(path: string, rawBody: Uint8Array, request: Request): Record<string, string> | null {
  const secret = process.env.VEHICLE_SERVICES_FORWARD_HMAC_SECRET;
  if (!secret || secret.length < 32) return null;
  const clientIp = request.headers.get("cf-connecting-ip")?.trim();
  if (!clientIp || clientIp.length > 128) return null;
  const timestamp = new Date().toISOString();
  const digest = createHash("sha256").update(rawBody).digest("hex");
  const signature = createHmac("sha256", secret)
    .update(["POST", path, timestamp, clientIp, digest].join("\n"))
    .digest("hex");
  return {
    "x-vehicle-client-ip": clientIp,
    "x-vehicle-forward-timestamp": timestamp,
    "x-vehicle-forward-signature": signature,
  };
}
