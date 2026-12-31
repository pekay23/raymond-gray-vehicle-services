import { customerAuthHandler } from "@/lib/customer/handlers";
export async function POST(request: Request) { return customerAuthHandler(request, "backchannel"); }
