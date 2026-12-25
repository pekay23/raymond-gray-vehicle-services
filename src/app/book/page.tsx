import type { Metadata } from "next";
import { BookingForm } from "./BookingForm";

export const metadata: Metadata = {
  title: "Request vehicle service",
  description: "Request vehicle servicing, repairs, roadside assistance, recovery, diagnostics or an EV and hybrid insurance assessment.",
};

export default async function BookingPage({ searchParams }: { searchParams: Promise<{ journey?: string }> }) {
  const { journey } = await searchParams;
  return <BookingForm initialJourney={journey} onlineAvailable={process.env.VEHICLE_SERVICES_DIRECT_ENABLED === "true"} />;
}
