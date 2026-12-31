import type { Metadata } from "next";
import { v2Ready } from "@/lib/catchment/v2-gateway";
import { CatchmentJourney } from "./CatchmentJourney";

export const metadata: Metadata = { title: "Local vehicle assistance" };
export default async function CatchmentPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service } = await searchParams;
  return <CatchmentJourney initialService={service} available={v2Ready()} />;
}
