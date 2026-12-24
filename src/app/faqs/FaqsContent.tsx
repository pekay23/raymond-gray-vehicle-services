"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { SectionShell, DisplayHeading, Reveal } from "@/components/public";

const faqData = [
  {
    category: "General",
    questions: [
      [
        "What is Raymond Gray EV & Automotive Services?",
        "We coordinate vehicle servicing, repair and assistance enquiries, with fleet planning and vehicle advice available on request. The team confirms the scope and suitable attendance arrangements.",
      ],
      [
        "Is this a garage?",
        "No. It's an automotive services programme. Whether you're a corporate client running a mixed fleet or a private owner, you get the same professional standards, documented service records, and one accountable team.",
      ],
      [
        "Where do you operate?",
        "We operate in Ghana, bringing UK-standard discipline together with deep local expertise.",
      ],
    ],
  },
  {
    category: "Maintenance & Servicing",
    questions: [
      [
        "How is EV maintenance handled?",
        "Tell us your vehicle details and maintenance needs. We will review the manufacturer guidance, equipment and location needed and confirm the proposed scope. Battery checks and other diagnostics require suitable authorisation.",
      ],
      [
        "Do you service traditional (ICE) vehicles too?",
        "You can enquire about ICE servicing and repairs. We will confirm the work, location and equipment needed for your vehicle.",
      ],
      [
        "Do I get a record of work done?",
        "Ask the team about service records and reporting when agreeing the scope of work.",
      ],
    ],
  },
  {
    category: "Fleet & Charging",
    questions: [
      [
        "What does fleet management cover?",
        "We can discuss fleet maintenance planning, service records, attendance needs and reporting requirements. We confirm the available scope for each fleet before agreeing a service.",
      ],
      [
        "Can you set up charging infrastructure?",
        "We can discuss a site assessment and charger requirements. Any installation, specialist provider and ongoing support must be scoped and confirmed separately.",
      ],
      [
        "Can fleet sit inside our IFM contract?",
        "If you already use Raymond Gray IFM services, ask us how vehicle work could be coordinated with your account. Reporting and support arrangements are agreed for each contract.",
      ],
    ],
  },
  {
    category: "Booking & Support",
    questions: [
      [
        "How do I get started?",
        "Choose a service on the homepage or contact the vehicle team. We will review your requirements, availability and applicable charges before confirming a booking.",
      ],
      [
        "How do I reach you?",
        "Email automechanic@raymond-gray.org for fleet assessments and vehicle enquiries.",
      ],
    ],
  },
];

export function FaqsContent() {
  const [activeCategory, setActiveCategory] = useState(faqData[0].category);
  const contentRef = useRef<HTMLDivElement>(null);
  const active = faqData.find((c) => c.category === activeCategory) ?? faqData[0];

  return (
    <main className="rg-public relative">
      <section className="rg-page-hero min-h-[75vh]! flex! flex-col justify-end!" data-screen-label="FAQs">
        <div className="rg-hero-media" aria-hidden="true">
          <Reveal variant="img" className="h-full w-full">
            <Image
              src="/images/redesign/webp/faq-hero.webp"
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover saturate-[0.85]"
            />
          </Reveal>
        </div>
        <Reveal variant="line" delay={300}>
          <DisplayHeading as="h1" size="xl">
            Frequently asked <em>questions</em>.
          </DisplayHeading>
        </Reveal>
        <div className="rg-page-hero-bottom">
          <Reveal delay={500}>
            <p className="rg-lede">
              Everything you need to know about maintenance, fleet management, charging, and booking.
            </p>
          </Reveal>
        </div>
      </section>

      <SectionShell className="py-(--rg-section-y)!" data-screen-label="Questions">
        <div className="max-w-4xl mx-auto">
          <Reveal>
            <div className="mb-16">
              <DisplayHeading as="h2" size="lg" className="m-0">
                Choose a topic &amp; expand the <em>detail</em>.
              </DisplayHeading>
            </div>
          </Reveal>

          <Reveal delay={200}>
            <div className="mb-16 flex flex-wrap gap-2 items-center justify-start border border-rg-line-soft rounded-full p-1 bg-rg-bg-2 w-max max-w-full overflow-x-auto no-scrollbar">
              {faqData.map((c) => {
                const isActive = c.category === activeCategory;
                return (
                  <button
                    key={c.category}
                    type="button"
                    onClick={() => setActiveCategory(c.category)}
                    className={`relative px-3 py-1.5 sm:px-6 sm:py-3 rounded-full font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.15em] font-medium transition-all duration-300 ${
                      isActive
                        ? "bg-white text-rg-ink shadow-sm border border-rg-line"
                        : "text-rg-ink-soft hover:text-rg-ink hover:bg-black/5"
                    }`}
                  >
                    {c.category}
                  </button>
                );
              })}
            </div>
          </Reveal>

          <div ref={contentRef} className="relative">
            <Reveal key={activeCategory} variant="fade">
              <div className="flex flex-col border-t-2 border-rg-ink/10">
                {active.questions.map(([question, answer]) => (
                  <FAQItem key={question} question={question} answer={answer} />
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </SectionShell>
    </main>
  );
}

function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <div className="border-b border-rg-line last:border-0">
      <button
        type="button"
        className="w-full py-8 flex justify-between items-center text-left group gap-6"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
      >
        <DisplayHeading as="h3" size="sm" className="m-0 group-hover:text-rg-accent transition-colors">
          {question}
        </DisplayHeading>
        <motion.span
          animate={{ rotate: isOpen ? 45 : 0 }}
          className="text-rg-ink-mute text-2xl font-light shrink-0"
          aria-hidden="true"
        >
          +
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduceMotion ? { opacity: 1 } : { height: "auto", opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="pb-8 pr-12">
              <p className="text-rg-ink-soft text-lg leading-relaxed">{answer}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
