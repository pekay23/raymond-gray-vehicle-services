import { NextResponse } from "next/server";
import { signedClientIpHeaders } from "@/lib/signed-client-ip";

const headers = { "Cache-Control": "no-store" };
function reply(body: object, status: number) {
  return NextResponse.json(body, { status, headers });
}

export async function POST(request: Request) {
  if (process.env.BOOKING_CONTRACT_V2_ENABLED !== "true") {
    return reply({ error: "Online tracking is unavailable." }, 503);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ||
      Number(request.headers.get("content-length") || 0) > 1024) {
    return reply({ error: "Access could not be verified." }, 400);
  }
  try {
    const text = await request.text();
    if (text.length > 1024) return reply({ error: "Access could not be verified." }, 400);
    const body = JSON.parse(text) as { bookingReference?: unknown; trackingToken?: unknown };
    if (!body || typeof body.bookingReference !== "string" || !/^RGV-\d{5,12}$/.test(body.bookingReference) ||
        typeof body.trackingToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(body.trackingToken)) {
      return reply({ error: "Access could not be verified." }, 400);
    }
    const origin = new URL(process.env.NEXT_PUBLIC_PARENT_API_URL || "https://www.raymond-gray.org");
    if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
      return reply({ error: "Online tracking is unavailable." }, 502);
    }
    const rawBody = new TextEncoder().encode(JSON.stringify({ bookingReference: body.bookingReference, trackingToken: body.trackingToken }));
    const signedIp = signedClientIpHeaders("/api/vehicle-bookings/track", rawBody, request);
    if (!signedIp) return reply({ error: "Online tracking is unavailable." }, 502);
    const response = await fetch(new URL("/api/vehicle-bookings/track", origin), {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", ...signedIp },
      body: new TextDecoder().decode(rawBody),
    });
    if (response.status === 400 || response.status === 403 || response.status === 404) {
      return reply({ error: "Access could not be verified." }, 403);
    }
    if (response.status === 429) return reply({ error: "Too many attempts. Please try again later." }, 429);
    if (!response.ok) return reply({ error: "Online tracking is unavailable." }, 502);
    const data = await response.json() as { bookingReference?: string; serviceRequestStatus?: string | null };
    if (data.bookingReference !== body.bookingReference) return reply({ error: "Online tracking is unavailable." }, 502);
    const status = data.serviceRequestStatus;
    return reply({ bookingReference: data.bookingReference,
      serviceRequestStatus: status === "open" || status === "converted" || status === "closed" ? status : null }, 200);
  } catch {
    return reply({ error: "Online tracking is unavailable." }, 502);
  }
}
