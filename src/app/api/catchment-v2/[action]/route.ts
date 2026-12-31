import { handleV2 } from "@/lib/catchment/v2-gateway";
export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  return handleV2(request, (await context.params).action);
}
