import type { Metadata } from "next";
import Link from "next/link";
import { TrackingForm } from "./TrackingForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Track an existing job",
  description: "How to request a verified update on a Raymond Gray vehicle booking or job.",
};

export default function TrackPage() {
  const onlineAvailable = process.env.VEHICLE_SERVICES_DIRECT_ENABLED === "true";
  return (
    <main className="rg-public min-h-screen bg-rg-bg text-rg-ink">
      <section className="relative min-h-[420px] sm:min-h-[520px] flex items-end bg-rg-ink text-white" style={{ backgroundImage: "linear-gradient(90deg, rgba(12,31,40,.94), rgba(12,31,40,.56)), url('/images/redesign/webp/process-aerial.webp')", backgroundPosition: "center", backgroundSize: "cover" }}>
        <div className="w-full max-w-6xl mx-auto px-5 sm:px-10 pt-32 pb-14 sm:pb-20">
          <span className="font-mono text-xs uppercase tracking-[.22em] text-white/80">Vehicle Services / Existing work</span>
          <h1 className="font-display text-5xl sm:text-7xl text-white! leading-[1.02] mt-5 mb-6 max-w-3xl">Track an existing <em className="text-white/90!">job.</em></h1>
          <p className="text-base sm:text-lg text-white/80 max-w-2xl mb-0">Get a verified update from the team handling your vehicle.</p>
        </div>
      </section>
      <div className="max-w-6xl mx-auto px-5 sm:px-10 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-8">
        <section className="bg-white border-t-4 border-rg-accent p-6 sm:p-10 shadow-[0_18px_50px_-38px_rgba(15,36,43,.35)]">
          <span className="font-mono text-xs uppercase tracking-widest text-rg-accent">Secure status update</span>
          <h2 className="font-display text-3xl mt-3 mb-5">{onlineAvailable ? "Check your request" : "Ask for a verified update"}</h2>
          {onlineAvailable ? <>
            <p className="text-rg-ink-soft max-w-2xl">Enter your booking reference and private tracking code to check the service request status.</p>
            <TrackingForm />
          </> : <p className="text-rg-ink-soft max-w-2xl">The secure online status view is being prepared. A reference number alone cannot unlock someone&apos;s vehicle or job details.</p>}
          <p className="text-rg-ink-soft max-w-2xl">You can also contact our team using the same phone number or email you supplied with your request. Include your booking reference if you have one. We will verify your identity before sharing job information.</p>
          <div className="flex flex-col sm:flex-row gap-3 mt-8">
            <a className="rg-btn rg-btn-filled justify-center" href="mailto:automechanic@raymond-gray.org?subject=Vehicle%20job%20update">Email the vehicle team</a>
            <a className="rg-btn rg-btn-outline justify-center" href="https://wa.me/233551010108" target="_blank" rel="noreferrer">Contact via WhatsApp</a>
          </div>
        </section>
        <aside className="bg-rg-ink text-white p-7 h-fit"><span className="font-mono text-xs uppercase tracking-widest text-white/80">Please note</span><h2 className="font-display text-xl text-white! mt-4">Protecting your details</h2><p className="text-sm text-white/75">Do not send identity documents or incident photos until our team provides an approved secure upload path.</p><p className="text-sm text-white/75">A submitted request is separate from an accepted booking, authorised job or payment.</p><Link href="/#journeys" className="text-white/80 underline underline-offset-4 text-sm">Explore other services</Link></aside>
      </div>
    </main>
  );
}
