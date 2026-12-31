import Link from "next/link";
import { SectionShell, DisplayHeading } from "@/components/public";
import { JOURNEYS } from "@/lib/journeys";

export function JourneyGrid() {
  return (
    <SectionShell variant="muted" padded={false} className="py-[clamp(48px,7vw,100px)]" data-screen-label="Choose a service">
      <div id="journeys" className="mx-auto max-w-[var(--rg-container,1440px)] px-[var(--rg-pad-x)] scroll-mt-24 grid grid-cols-1 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-8 lg:gap-16 items-start">
        <div className="lg:pt-2">
          <span className="rg-eyebrow">Start here</span>
          <DisplayHeading as="h2" size="lg" className="mt-3 mb-5">What do you need <em>today?</em></DisplayHeading>
          <p className="rg-lede text-rg-ink-soft max-w-lg m-0">Choose one request. We will review availability, scope and charges before confirming any booking or work.</p>
        </div>
        <nav aria-label="Choose a vehicle service" className="border-t border-rg-line">
          {[...JOURNEYS.map((journey) => ({ ...journey, href: `/book?journey=${journey.id}` })), {
            id: "track", title: "Track an existing job", detail: "Request a verified update on an existing booking or job.", urgent: false, href: "/track",
          }, { id: "catchment", title: "Request local assistance", detail: "Explore Accra and Tema service and recovery eligibility.", urgent: false, href: "/book/catchment" },
          { id: "catchment-track", title: "Track a local assistance request", detail: "Check your linked request privately.", urgent: false, href: "/book/catchment/track" }].map((journey, index) => (
            <Link key={journey.id} href={journey.href} className="group grid grid-cols-[2rem_minmax(0,1fr)_1.5rem] gap-3 sm:gap-4 items-start py-4 sm:py-5 border-b border-rg-line hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rg-accent transition-colors">
              <span className="font-mono text-xs text-rg-accent pt-1.5">{String(index + 1).padStart(2, "0")}</span>
              <span>
                <span className="flex flex-wrap items-center gap-2 font-display text-lg sm:text-xl font-semibold text-rg-ink">
                  {journey.title}
                  {journey.urgent && <span className="font-mono text-[10px] uppercase tracking-wider text-rg-accent border border-rg-accent/30 px-2 py-0.5">Urgent</span>}
                </span>
                <span className="block mt-1 text-sm leading-relaxed text-rg-ink-soft">{journey.detail}</span>
              </span>
              <span aria-hidden className="text-rg-accent text-xl group-hover:translate-x-1 transition-transform">→</span>
            </Link>
          ))}
        </nav>
      </div>
    </SectionShell>
  );
}
