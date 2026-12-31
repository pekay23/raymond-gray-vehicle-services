import { customerAuthHandler } from "@/lib/customer/handlers";
export async function GET(request: Request) { return customerAuthHandler(request, "logout-callback"); }
