import { customerAuthHandler } from "@/lib/customer/handlers";
type Context = { params: Promise<{ action: string }> };
export async function GET(request: Request, context: Context) {
  return customerAuthHandler(request, (await context.params).action);
}
export async function POST(request: Request, context: Context) {
  return customerAuthHandler(request, (await context.params).action);
}
