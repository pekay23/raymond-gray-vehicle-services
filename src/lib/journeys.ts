export const JOURNEYS = [
  { id: "service", title: "Book a service", detail: "Plan routine maintenance. Choose an A1, A2, B1 or B2 package after selecting this journey.", action: "Request a service", urgent: false },
  { id: "repair", title: "Request a repair", detail: "Tell us about a mechanical, electrical, EV or hybrid fault and where the vehicle is.", action: "Request a repair", urgent: false },
  { id: "roadside", title: "Get roadside assistance", detail: "For a vehicle that has broken down. Tell us whether you are in a safe place before requesting help.", action: "Request roadside help", urgent: true },
  { id: "recovery", title: "Request vehicle recovery", detail: "For an immobilised or damaged vehicle that may need to be transported. A destination and price require confirmation.", action: "Request recovery", urgent: true },
  { id: "diagnostics", title: "Book diagnostics", detail: "Request fault investigation or an equipment assisted diagnostic visit.", action: "Request diagnostics", urgent: false },
  { id: "assessment", title: "Request an EV or hybrid insurance assessment", detail: "Share the incident and vehicle details for a technical assessment enquiry. Insurer decisions remain with the insurer.", action: "Request an assessment", urgent: false },
] as const;

