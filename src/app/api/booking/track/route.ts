// Fail closed outside the reviewed Worker facade. No Platform or public VMMS fallback.
export async function POST() {
  return Response.json({ outcome: "unavailable", error: "Online booking is unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
