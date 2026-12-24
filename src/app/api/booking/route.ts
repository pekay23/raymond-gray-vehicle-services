import { NextResponse } from "next/server";
import { signedClientIpHeaders } from "@/lib/signed-client-ip";

const MAX_BODY_BYTES = 64 * 1024;
const headers = { "Cache-Control": "no-store" };

function reply(body: object, status: number) {
  return NextResponse.json(body, { status, headers });
}

// Keep the public form closed until the platform has deployed and verified
// its persistent request ID and delivery contract.
export async function POST(request: Request) {
  if (process.env.BOOKING_CONTRACT_V2_ENABLED !== "true") {
    return reply({ outcome: "unavailable", error: "Online booking is being prepared. Contact the vehicle team for an enquiry." }, 503);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return reply({ outcome: "invalid", error: "Expected JSON booking details." }, 400);
  }
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
    return reply({ outcome: "invalid", error: "Request body is too large." }, 413);
  }

  // Bound the stream as well as the advertised length.
  const reader = request.body?.getReader();
  if (!reader) return reply({ outcome: "invalid", error: "Booking details are required." }, 400);
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel();
        return reply({ outcome: "invalid", error: "Request body is too large." }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== "object" || !("clientRequestId" in body)) {
      return reply({ outcome: "invalid", error: "A request ID is required." }, 400);
    }

    const origin = process.env.NEXT_PUBLIC_PARENT_API_URL || "https://www.raymond-gray.org";
    const upstream = new URL(origin);
    if (upstream.protocol !== "https:" || upstream.username || upstream.password || upstream.pathname !== "/" || upstream.search || upstream.hash) {
      return reply({ outcome: "unknown" }, 502);
    }
    const signedIp = signedClientIpHeaders("/api/vehicle-bookings", bytes, request);
    if (!signedIp) return reply({ outcome: "unknown" }, 502);
    const response = await fetch(new URL("/api/vehicle-bookings", upstream), {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...signedIp,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (response.status === 400) return reply({ outcome: "invalid", error: "Please review the booking details." }, 400);
    if (response.status === 409) return reply({ outcome: "conflict", error: "This request needs review." }, 409);
    if (response.status === 429) return reply({ outcome: "retry", error: "Please retry later with the same request." }, 429);
    if (!response.ok) return reply({ outcome: "unknown" }, 502);
    const data = await response.json() as { success?: boolean; persisted?: boolean; bookingReference?: string; jobId?: string; bookingStatus?: string; vmmsTransferStatus?: string; trackingToken?: string | null };
    if (data.success !== true || data.persisted !== true || typeof data.bookingReference !== "string" || !data.bookingReference) {
      return reply({ outcome: "unknown" }, 502);
    }
    return reply({ success: true, persisted: true, bookingReference: data.bookingReference, jobId: data.jobId,
      bookingStatus: data.bookingStatus, vmmsTransferStatus: data.vmmsTransferStatus,
      trackingToken: typeof data.trackingToken === "string" && /^[A-Za-z0-9_-]{43}$/.test(data.trackingToken) ? data.trackingToken : null }, 200);
  } catch {
    // A timeout can occur after the platform commits. Preserve the request ID
    // in the browser so the same request can be replayed.
    return reply({ outcome: "unknown" }, 502);
  }
}
