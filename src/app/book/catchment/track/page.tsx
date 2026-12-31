import type { Metadata } from "next";
import { customerQuoteAcceptanceReady } from "@/lib/catchment/v2-identity";
import { v2Ready } from "@/lib/catchment/v2-gateway";
import { CatchmentTracking } from "./CatchmentTracking";

export const metadata: Metadata = { title: "Private catchment tracking" };
export default async function TrackingPage({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  return <CatchmentTracking initialReference={(await searchParams).request} available={v2Ready()} acceptanceReady={customerQuoteAcceptanceReady} />;
}
