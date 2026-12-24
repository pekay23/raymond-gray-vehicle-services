import { NextResponse } from "next/server";

// The public V2 intake must not forward new fields to the legacy platform
// schema. That endpoint does not yet persist clientRequestId or provide a
// verified replay/lookup contract. Keep requests local until both sides agree.
export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 64 * 1024) {
    return NextResponse.json({ outcome: "invalid", error: "Request body is too large." }, { status: 413 });
  }
  return NextResponse.json(
    {
      outcome: "unavailable",
      error: "Online booking is being prepared. Contact the vehicle team for an enquiry.",
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
