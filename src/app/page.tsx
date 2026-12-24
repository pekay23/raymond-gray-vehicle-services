import type { Metadata } from "next";
import { PageHero } from "@/components/public/sections/PageHero";
import { SplitFeature } from "@/components/public/sections/SplitFeature";
import { PillarRows, type Pillar } from "@/components/public/sections/PillarRows";
import { CalloutSlab } from "@/components/public/sections/CalloutSlab";
import { FinalCtaSection } from "@/components/public/FinalCtaSection";
import { QuoteSlabSection } from "@/components/public/QuoteSlabSection";
import dynamic from "next/dynamic";

const CarouselSection = dynamic(() => import("@/components/public/sections/CarouselSection").then(mod => mod.CarouselSection));
import { JourneyGrid } from "@/components/public/sections/JourneyGrid";
import { CapabilityIndex } from "@/components/public/sections/CapabilityIndex";
import { StatStrip } from "@/components/public/sections/StatStrip";
import { ImageBand } from "@/components/public/sections/ImageBand";
import { ProcessTimeline, type TimelineStep } from "@/components/public/sections/ProcessTimeline";
import { FaqTeaser } from "@/components/public/sections/FaqTeaser";

export const metadata: Metadata = {
  title: "EV & Automotive Services | Raymond Gray",
  description:
    "Every vehicle, one team, professional standards. Scheduled EV and ICE maintenance, fleet management, and charging infrastructure — built on Raymond Gray's engineering discipline.",
};

const FLEET_LINES: Pillar[] = [
  {
    label: "ICE & Traditional",
    title: <>Heavy and light-duty <em>servicing</em>.</>,
    points: [
      "Scheduled servicing — oil, filters, belts, plugs",
      "Computerised and mechanical diagnostics",
      "Brake, suspension, steering & drivetrain",
      "Exhaust and emissions system servicing",
      "Electrical and battery diagnostics",
      "Pre-purchase / pre-lease inspection with report",
      "Heavy duty — commercial vehicles, vans, trucks",
    ],
  },
  {
    label: "Fleet Management",
    title: <>Visibility, control & <em>optimised</em> operations.</>,
    points: [
      "Fleet maintenance planning and service history review",
      "Attendance and resource planning discussions",
      "Maintenance scheduling and PPM calendar",
      "Charging requirements for EV fleets",
      "Fuel and energy reporting requirements",
      "Reporting requirements reviewed with the fleet owner",
      "Reporting options scoped with each fleet",
    ],
  },
  {
    label: "Charging Infrastructure",
    title: <>Charging, <em>specified</em> and managed.</>,
    points: [
      "Site assessment — power, layout, vehicle count",
      "Charger specification — AC standard or DC rapid",
      "Smart charging — load management & off-peak",
      "Installation options reviewed with approved specialists",
      "Maintenance scope agreed after site review",
    ],
  },
];

const STATS = [
  { value: "ICE + EV", label: "One accountable team for every vehicle" },
  { value: "PPM", label: "Manufacturer-aligned preventive maintenance" },
  { value: "IFM", label: "Integrated with your building services" },
];

const PROCESS: TimelineStep[] = [
  { phase: "01 · Assess", title: "Understand the fleet", desc: "We confirm your vehicles, usage, and goals — ICE, EV, or mixed — and how you actually drive." },
  { phase: "02 · Service", title: "The right work for every vehicle", desc: "Manufacturer-aligned PPM and repair for the vehicles you run." },
  { phase: "03 · Document", title: "Record everything", desc: "Every service, battery-health check, and repair is logged against each vehicle." },
  { phase: "04 · Report", title: "Monthly visibility", desc: "A monthly fleet-health summary — costs, utilisation, and maintenance status at a glance." },
];

const CAROUSEL_ITEMS = [
  {
    id: "1",
    image: "/images/redesign/webp/carousel_charging.webp",
    title: "Infrastructure Setup",
    description: "Ask us to review site needs, suitable charger options and the specialist support required before installation is agreed."
  },
  {
    id: "2",
    image: "/images/redesign/webp/carousel_workshop.webp",
    title: "Preventive Maintenance",
    description: "Scheduled preventive maintenance is planned around vehicle requirements, available equipment and a suitable work location."
  },
  {
    id: "3",
    image: "/images/redesign/webp/carousel_van.webp",
    title: "Fleet Logistics",
    description: "Discuss maintenance schedules, service records and reporting needs for your fleet."
  }
];

export default function VehicleRepairsPage() {
  return (
    <main className="rg-public relative">
      <PageHero
        screenLabel="Overview"
        image={{ src: "/images/redesign/webp/hero.webp", alt: "Raymond Gray EV and automotive services" }}
        eyebrow="EV & Automotive Services"
        title={<>Every vehicle. One team. <em>Professional</em> standards.</>}
        lede="Request servicing, repairs, roadside help, recovery, diagnostics or an EV and hybrid assessment. Our team reviews each request before confirming a booking, charge or assignment."
        ctas={[
          { label: "Choose a Service", href: "/#journeys", variant: "filled" },
          { label: "Roadside Help", href: "/book?journey=roadside", variant: "outline" },
        ]}
      />

      <JourneyGrid />

      <section className="px-(--rg-pad-x) py-12 bg-rg-bg border-y border-rg-line" aria-labelledby="secondary-offerings">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-[1fr_1fr_1fr] gap-6 items-start">
          <div><span className="rg-eyebrow">Also available to discuss</span><h2 id="secondary-offerings" className="font-display text-2xl mt-2">Fleet &amp; vehicle advice.</h2></div>
          <div><h3 className="font-display text-xl mb-2">Fleet services</h3><p className="text-rg-ink-soft text-sm">Discuss maintenance planning, attendance and reporting for your vehicles. The scope is agreed for each fleet.</p><a className="text-rg-accent underline text-sm" href="mailto:automechanic@raymond-gray.org?subject=Fleet%20services%20enquiry">Enquire about fleet services</a></div>
          <div><h3 className="font-display text-xl mb-2">Vehicle advisory</h3><p className="text-rg-ink-soft text-sm">Ask for guidance on vehicle suitability, maintenance needs or an EV transition. We will confirm what advice we can provide.</p><a className="text-rg-accent underline text-sm" href="mailto:automechanic@raymond-gray.org?subject=Vehicle%20advisory%20enquiry">Enquire about vehicle advice</a></div>
        </div>
      </section>

      <CapabilityIndex />


      <div id="ev-maintenance" aria-hidden />
      <SplitFeature
        reverse
        screenLabel="EV Maintenance"
        variant="muted"
        eyebrow="EV Maintenance — Scheduled & Documented"
        title={<>A named team, a <em>documented</em> service history.</>}
        body="Request manufacturer-aligned preventive maintenance and fault investigation. The team will review vehicle requirements, equipment and a suitable location before agreeing the work."
        image={{ src: "/images/redesign/webp/bento.webp", alt: "EV maintenance and charging bay" }}
        points={[
          "Manufacturer-aligned service intervals",
          "Battery health check and capacity diagnostic",
          "Tyres, brakes and regenerative system",
          "Charging port and connector integrity",
          "Fluids, software and firmware updates",
          "Additional diagnostics where appropriate and authorised",
        ]}
      />

      <QuoteSlabSection />

      <StatStrip variant="dark" bgImage="/images/redesign/webp/stat-texture.webp" stats={STATS} />

      <CarouselSection
        screenLabel="In Action"
        eyebrow="In Action"
        title={<>See the <em>standards</em> we set.</>}
        items={CAROUSEL_ITEMS}
      />

      <div id="fleet" aria-hidden />
      <PillarRows
        screenLabel="Fleet & Charging"
        eyebrow="The Full Programme"
        title={<>One team for <em>every</em> vehicle in your fleet.</>}
        pillars={FLEET_LINES}
      />

      <ImageBand
        src="/images/redesign/webp/process-aerial.webp"
        alt="Raymond Gray vehicle depot at dusk — mixed EV and commercial fleet"
        caption="Fleet operations, coordinated"
      />

      <ProcessTimeline
        screenLabel="How we work"
        eyebrow="How we work"
        title={<>From first call to <em>monthly</em> report.</>}
        steps={PROCESS}
      />

      <CalloutSlab
        screenLabel="Integrated"
        eyebrow="Integrated with IFM"
        title={<>One call — a building fault <em>or</em> a fleet issue.</>}
        body="For organisations using Raymond Gray IFM services, ask about coordinating vehicle requests with your account. Reporting and support arrangements depend on the agreed contract."
        ctas={[{ label: "Enquire about Fleet Services", href: "mailto:automechanic@raymond-gray.org?subject=Fleet%20services%20enquiry", variant: "accent" }]}
        checklist={{
          label: "Built For",
          tag: "Corporate & Private",
          items: [
            "Companies running mixed ICE / EV fleets",
            "Organisations transitioning to electric",
            "IFM clients integrating fleet into one model",
            "Private owners seeking vehicle advice",
          ],
        }}
      />

      <FaqTeaser />

      <FinalCtaSection
        title={<>Put your whole fleet under one <em>standard</em>.</>}
        primaryBtn={{ label: "Enquire about Fleet Services", href: "mailto:automechanic@raymond-gray.org?subject=Fleet%20services%20enquiry" }}
        secondaryBtn={{ label: "Choose a Service", href: "/#journeys" }}
      />
    </main>
  );
}
