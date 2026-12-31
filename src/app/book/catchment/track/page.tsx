import type { Metadata } from "next";
import { customerRuntime } from "@/lib/customer/runtime";
import { v2Ready } from "@/lib/catchment/v2-gateway";
import { CustomerCatchment } from "@/components/customer/CustomerCatchment";

export const metadata: Metadata = { title: "Private catchment tracking" };
export default async function TrackingPage({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  return <CustomerCatchment mode="tracking" initialReference={(await searchParams).request} available={v2Ready()} acceptanceReady={customerRuntime().CUSTOMER_CATCHMENT_ACCEPTANCE_ENABLED === "true"} />;
}
