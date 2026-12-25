"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { JOURNEYS } from "@/lib/journeys";
import { createBookingEntitlement, bookingIdFromEntitlement } from "@/lib/booking-entitlement";
import { LocationPicker, type LocationData } from "@/components/location/LocationPicker";

type Journey = typeof JOURNEYS[number]["id"];
type Result = "idle" | "submitting" | "received" | "unknown" | "conflict" | "invalid" | "unavailable" | "enquiry";
type FormData = {
  journey: Journey;
  fullName: string;
  whatsappNumber: string;
  email: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleYear: string;
  regNumber: string;
  vin: string;
  mileage: string;
  powertrain: string;
  servicePackage: string;
  attendance: string;
  location: string;
  mobility: string;
  safetyConcerns: string;
  incidentType: string;
  requestedRecovery: boolean;
  recoveryDestination: string;
  payerType: string;
  payerName: string;
  claimReference: string;
  preferredDate: string;
  preferredTime: string;
  description: string;
  diagnosticEquipmentRequested: boolean;
  consent: boolean;
  honeypot: string;
};
type Pending = { clientRequestId: string; trackingToken: string; payload: FormData; formLoadedAt: number; conflict?: boolean };
const formKey = "rg_vehicle_request_draft_v2";
const pendingKey = "rg_vehicle_request_pending_v3";
const receiptKey = "rg_vehicle_request_receipt_v4";
const initial: FormData = { journey: "service", fullName: "", whatsappNumber: "", email: "", vehicleMake: "", vehicleModel: "", vehicleYear: "", regNumber: "", vin: "", mileage: "", powertrain: "", servicePackage: "", attendance: "", location: "", mobility: "", safetyConcerns: "", incidentType: "", requestedRecovery: false, recoveryDestination: "", payerType: "self", payerName: "", claimReference: "", preferredDate: "", preferredTime: "", description: "", diagnosticEquipmentRequested: false, consent: false, honeypot: "" };
const validJourney = (value: unknown): value is Journey => JOURNEYS.some((journey) => journey.id === value);
const email = "automechanic@raymond-gray.org";

export function BookingForm({ initialJourney, onlineAvailable }: { initialJourney?: string; onlineAvailable: boolean }) {
  const [form, setForm] = useState<FormData>({ ...initial, journey: validJourney(initialJourney) ? initialJourney : "service" });
  const [result, setResult] = useState<Result>("idle");
  const [reference, setReference] = useState("");
  const [trackingToken, setTrackingToken] = useState("");
  const [reviewRequired,setReviewRequired] = useState(false);
  const [locationData, setLocationData] = useState<LocationData | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const busyRef = useRef(false);
  const formLoadedAt = useRef(Date.now());
  const hydrated = useRef(false);
  const selected = JOURNEYS.find((journey) => journey.id === form.journey) ?? JOURNEYS[0];
  const urgent = form.journey === "roadside" || form.journey === "recovery";
  const unknown = result === "unknown" || result === "enquiry";
  const locked = (unknown || result === "submitting" || result === "conflict") && Boolean(pending);

  useEffect(() => {
    try {
      const draft = sessionStorage.getItem(formKey);
      const savedPending = sessionStorage.getItem(pendingKey);
      const receipt = sessionStorage.getItem(receiptKey);
      if (receipt && !savedPending) {
        const saved = JSON.parse(receipt) as { bookingReference?: string; trackingToken?: string; reviewRequired?: boolean };
        if (saved.bookingReference && /^RGVS-[0-9]{12}$/.test(saved.bookingReference) && saved.trackingToken && /^[A-Za-z0-9_-]{43}$/.test(saved.trackingToken) && typeof saved.reviewRequired === "boolean") {
          setReference(saved.bookingReference); setTrackingToken(saved.trackingToken); setReviewRequired(saved.reviewRequired); setResult("received");
        }
      }
      if (draft) {
        const parsed = JSON.parse(draft) as Partial<FormData>;
        // An explicit journey link always takes the customer to that journey.
        setForm({ ...initial, ...parsed, journey: validJourney(initialJourney) ? initialJourney : validJourney(parsed.journey) ? parsed.journey : "service" });
      }
      if (savedPending) {
        const parsed = JSON.parse(savedPending) as Pending;
        if (parsed.clientRequestId && parsed.trackingToken && parsed.payload) {
          setPending(parsed);
          setForm(parsed.payload);
          setResult(parsed.conflict ? "conflict" : "unknown");
        }
      }
    } catch {
      sessionStorage.removeItem(pendingKey);
    }
    hydrated.current = true;
  }, [initialJourney]);

  useEffect(() => {
    if (hydrated.current && !locked && result !== "received") sessionStorage.setItem(formKey, JSON.stringify(form));
  }, [form, locked, result]);

  function update<K extends keyof FormData>(key: K, value: FormData[K]) {
    if (locked) return;
    setForm((current) => ({ ...current, [key]: value }));
    if (result === "invalid") { setResult("idle"); setError(""); }
  }

  function updateLocation(location: LocationData) {
    setLocationData(location.latitude || location.longitude ? location : null);
    update("location", location.address || (location.latitude || location.longitude
      ? `https://www.google.com/maps?q=${location.latitude.toFixed(6)},${location.longitude.toFixed(6)}`
      : ""));
  }

  const needsLocation = form.attendance === "on_site" || urgent;
  const required = form.fullName.trim() && form.whatsappNumber.trim() && form.vehicleMake.trim() && form.vehicleModel.trim() && form.regNumber.trim() && form.description.trim() && form.consent && (!needsLocation || form.location.trim()) && (form.journey !== "service" || form.servicePackage) && (!urgent || (form.mobility && form.safetyConcerns));

  async function submit(event?: React.FormEvent, retry = false) {
    event?.preventDefault();
    if (!onlineAvailable || busyRef.current || result === "submitting" || result === "conflict" || (!retry && !required)) return;
    busyRef.current = true;
    setResult("submitting"); setError("");
    try {
      const identity = retry && pending ? null : await createBookingEntitlement();
      const attempt: Pending = retry && pending ? pending : { clientRequestId: identity!.bookingId, trackingToken: identity!.trackingToken, payload: structuredClone(form), formLoadedAt: formLoadedAt.current };
      if (await bookingIdFromEntitlement(attempt.trackingToken) !== attempt.clientRequestId) throw Error("Invalid private code");
      if (!retry) { sessionStorage.setItem(pendingKey, JSON.stringify(attempt)); setPending(attempt); }
      const response = await fetch("/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": attempt.clientRequestId },
        body: JSON.stringify({ ...attempt.payload, clientRequestId: attempt.clientRequestId, trackingToken: attempt.trackingToken, formLoadedAt: attempt.formLoadedAt }),
      });
      const data = response.headers.get("content-type")?.includes("application/json") ? await response.json() as { persisted?: boolean; bookingReference?: string; reviewRequired?: boolean; error?: string; outcome?: string } : null;
      if (response.ok && data?.persisted === true && data.bookingReference && /^RGVS-[0-9]{12}$/.test(data.bookingReference) && typeof data.reviewRequired === "boolean") {
        setReference(data.bookingReference);
        setTrackingToken(attempt.trackingToken);
        setReviewRequired(data.reviewRequired);
        setResult("received");
        setPending(null);
        try { sessionStorage.setItem(receiptKey, JSON.stringify({ bookingReference: data.bookingReference, trackingToken: attempt.trackingToken, reviewRequired:data.reviewRequired })); sessionStorage.removeItem(pendingKey); sessionStorage.removeItem(formKey); } catch { /* confirmed receipt remains visible in this page */ }
      } else if (response.status === 503 && data?.outcome === "unavailable") {
        setResult("unknown");
        setError("Online booking is currently unavailable. Your private request remains in this session. Retry the same request later or contact our team.");
      } else if (response.status === 409) {
        setResult("conflict");
        setError("This original request needs review. Do not create a replacement. Contact the team to reconcile it; never share your private tracking code.");
        const saved = { ...attempt, conflict: true };
        setPending(saved);
        sessionStorage.setItem(pendingKey, JSON.stringify(saved));
      } else if (response.status === 400 || response.status === 422) {
        setResult("invalid");
        setError(data?.error || "Please review the form and try again.");
        setPending(null);
        sessionStorage.removeItem(pendingKey);
      } else {
        setResult("unknown");
        setError("We could not verify whether your request was saved. Retry with the same private request, or contact our team for a check. Do not start a new request yet.");
      }
    } catch {
      setResult("unknown");
      setError("The response was lost. Your request may have been saved. Retry with the same private request, or contact our team for a check.");
    } finally { busyRef.current = false; }
  }

  function openWhatsApp() {
    const message = `Vehicle enquiry (not a confirmed booking)\nJourney: ${selected.title}\nName: ${form.fullName}\nVehicle: ${form.vehicleMake} ${form.vehicleModel} (${form.regNumber})\nLocation: ${form.location || "To be provided"}`;
    const popup = window.open("", "_blank");
    if (!popup) { setResult("unknown"); setError("WhatsApp could not open. Your form is saved here. Please retry or email our team."); return; }
    popup.opener = null;
    popup.location.href = `https://wa.me/233551010108?text=${encodeURIComponent(message)}`;
    setResult("enquiry");
    setError("WhatsApp opened as an enquiry. No booking has been confirmed. Keep this page open until our team verifies your request.");
  }

  const field = (label: string, key: keyof FormData, options?: { required?: boolean; type?: string; placeholder?: string; maxLength?: number }) => (
    <label className="flex flex-col gap-2 text-sm font-semibold text-rg-ink">{label}{options?.required ? " *" : ""}
      <input className="w-full min-h-12 border border-rg-line bg-white px-4 py-3 font-normal focus-visible:outline-2 focus-visible:outline-rg-accent" type={options?.type ?? "text"} value={String(form[key])} onChange={(event) => update(key, event.target.value as never)} required={options?.required} placeholder={options?.placeholder} maxLength={options?.maxLength} disabled={locked} />
    </label>
  );
  const select = (label: string, key: keyof FormData, values: [string,string][], requiredField = false) => (
    <label className="flex flex-col gap-2 text-sm font-semibold text-rg-ink">{label}{requiredField ? " *" : ""}
      <select className="w-full min-h-12 border border-rg-line bg-white px-4 py-3 font-normal focus-visible:outline-2 focus-visible:outline-rg-accent" value={String(form[key])} onChange={(event) => update(key, event.target.value as never)} required={requiredField} disabled={locked}>
        <option value="">Select an option</option>{values.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  return <main className="rg-public bg-rg-bg min-h-screen text-rg-ink">
    <section className="relative min-h-[400px] sm:min-h-[500px] flex items-end overflow-hidden bg-rg-ink text-white" style={{ backgroundImage: "linear-gradient(90deg, rgba(12,31,40,.94), rgba(12,31,40,.63)), url('/images/redesign/webp/book-hero.webp')", backgroundPosition: "center", backgroundSize: "cover" }}>
      <div className="relative w-full max-w-7xl mx-auto px-5 sm:px-10 pt-32 pb-14 sm:pb-20">
        <span className="font-mono text-xs uppercase tracking-[.22em] text-white/80">Vehicle Services / Your request</span>
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8 mt-5">
          <div><h1 className="font-display text-5xl sm:text-7xl max-w-3xl leading-[1.02] mb-5 text-white!">How can we <em className="text-white/90!">help?</em></h1><p className="text-base sm:text-lg text-white/80 max-w-2xl mb-0">Choose the right service, tell us what happened, and leave your contact details. Our team reviews every request before confirming attendance or work.</p></div>
        <div className={`shrink-0 w-fit px-5 py-3 border font-mono text-xs uppercase tracking-wider ${urgent ? "border-white bg-white text-rg-ink" : "border-white/40 bg-white/10 text-white"}`}>{urgent ? "Priority enquiry" : "Planned enquiry"} <span className="mx-2 opacity-50">/</span> {selected.title}</div>
        </div>
      </div>
    </section>
    <div className="max-w-6xl mx-auto px-5 sm:px-10 py-12 sm:py-20">
      <div className="mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-rg-line pb-6"><p className="font-mono text-xs uppercase tracking-wider text-rg-accent mb-0">01 Choose · 02 Vehicle · 03 Situation · 04 Contact</p><Link href="/#journeys" className="text-sm text-rg-ink-soft underline underline-offset-4">Explore all seven journeys</Link></div>
      {urgent && <div role="note" className="border-l-4 border-rg-accent bg-rg-ink text-white p-5 sm:p-6 mb-8"><strong>Urgent roadside or recovery request</strong><p className="mt-2 mb-0 text-sm text-white/80">If anyone is in immediate danger, contact local emergency services first. This form does not dispatch help automatically. You can also contact our team directly on WhatsApp.</p></div>}
      {result === "received" ? <div role="status" className="border-t-4 border-rg-accent bg-white p-8 sm:p-12 max-w-2xl shadow-lg"><h2 className="font-display text-3xl mb-3">{reviewRequired ? "Request received for review" : "Booking request received"}</h2><p>Your request was saved under reference <strong>{reference}</strong>. Our team will review it and contact you. This is not an accepted appointment, work authorisation or payment confirmation.</p>{trackingToken && <div className="my-5 border border-rg-line p-4"><p className="font-semibold">Your private tracking code</p><p className="break-all font-mono text-sm select-all">{trackingToken}</p><p className="text-sm">Save this code with your reference to check for updates. Keep it private.</p></div>}<Link className="text-rg-accent underline" href="/track">How to get a job update</Link><button type="button" className="block text-sm underline mt-4" onClick={() => { sessionStorage.removeItem(receiptKey); setReference(""); setTrackingToken(""); setReviewRequired(false); setPending(null); setForm({...initial}); setResult("idle"); }}>Start another enquiry</button></div> :
      <form onSubmit={(event) => submit(event)} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem] gap-8 items-start" noValidate={false}>
        <div className="bg-white border border-rg-line rounded-sm shadow-[0_18px_50px_-38px_rgba(15,36,43,.35)] p-5 sm:p-10 space-y-10">
          <section><div className="flex items-center gap-4 mb-6"><span className="w-10 h-10 bg-rg-ink text-white font-mono text-sm flex items-center justify-center">01</span><h2 className="font-display text-2xl m-0">Choose your request</h2></div><label className="flex flex-col gap-2 text-sm font-semibold">Service category *<select aria-label="Service category" className="w-full min-h-12 border border-rg-line bg-white px-4 py-3 font-normal" value={form.journey} onChange={(event) => update("journey", event.target.value as Journey)} disabled={locked}>{JOURNEYS.map((journey) => <option key={journey.id} value={journey.id}>{journey.title}</option>)}</select></label><p className="text-sm text-rg-ink-soft mt-3">{selected.detail}</p>
            {form.journey === "service" && <div className="mt-5">{select("Servicing package", "servicePackage", [["A1","A1 — Minor"],["A2","A2 — Intermediate"],["B1","B1 — Major"],["B2","B2 — Complete plan"]], true)}</div>}
            {form.journey === "assessment" && <p className="mt-4 text-sm text-rg-ink-soft">This is a technical assessment enquiry. We cannot confirm insurer acceptance, claims outcome or total-loss status.</p>}
          </section>
          <section className="border-t border-rg-line pt-9"><div className="flex items-center gap-4 mb-6"><span className="w-10 h-10 bg-rg-ink text-white font-mono text-sm flex items-center justify-center">02</span><h2 className="font-display text-2xl m-0">Vehicle details</h2></div><div className="grid grid-cols-1 sm:grid-cols-2 gap-5">{field("Make", "vehicleMake", {required:true})}{field("Model", "vehicleModel", {required:true})}{field("Registration", "regNumber", {required:true})}{field("Year", "vehicleYear", {type:"number"})}{field("VIN", "vin")}{field("Mileage", "mileage", {type:"number"})}{select("Powertrain", "powertrain", [["ICE","Petrol or diesel"],["BEV","Battery electric"],["HEV","Hybrid"],["PHEV","Plug-in hybrid"],["EREV","Range-extended electric"],["other","Other / unsure"]])}</div></section>
          <section className="border-t border-rg-line pt-9"><div className="flex items-center gap-4 mb-6"><span className="w-10 h-10 bg-rg-ink text-white font-mono text-sm flex items-center justify-center">03</span><h2 className="font-display text-2xl m-0">Visit and situation</h2></div><div className="grid grid-cols-1 sm:grid-cols-2 gap-5">{select("Attendance setting", "attendance", [["on_site","At vehicle location"],["workshop","Workshop or agreed facility — subject to confirmation"]])}<div className="sm:col-span-2"><fieldset disabled={locked} className={locked?"pointer-events-none opacity-80":""}><LocationPicker value={locationData} onChange={updateLocation} required={needsLocation} /></fieldset>{form.location && <p className="text-xs mt-2 text-rg-ink-soft">Selected location: {form.location}</p>}</div>{select("Can the vehicle be driven?", "mobility", [["drivable","Yes"],["limited","Only a short distance"],["immobilised","No"],["unknown","Unsure"]], urgent)}{field("Preferred date", "preferredDate", {type:"date"})}{field("Preferred time", "preferredTime", {type:"time"})}</div>
            {urgent && <div className="mt-5">{select("Safety at the current location", "safetyConcerns", [["safe","Everyone is in a safe place"],["unsafe","People or vehicle are in an unsafe position"],["unknown","Unsure"]], true)}</div>}
            {(form.journey === "roadside" || form.journey === "recovery" || form.journey === "assessment") && <div className="mt-5">{field("Incident type or what happened", "incidentType")}</div>}
            {(form.journey === "roadside" || form.journey === "recovery" || form.journey === "assessment") && <label className="flex items-start gap-3 mt-5 text-sm"><input type="checkbox" className="mt-1" checked={form.requestedRecovery} onChange={(event) => update("requestedRecovery", event.target.checked)} disabled={locked} />Recovery may be needed</label>}
            {form.requestedRecovery && <div className="mt-5">{field("Preferred recovery destination, if known", "recoveryDestination")}</div>}
            {form.journey === "diagnostics" && <label className="flex items-start gap-3 mt-5 text-sm"><input type="checkbox" className="mt-1" checked={form.diagnosticEquipmentRequested} onChange={(event) => update("diagnosticEquipmentRequested", event.target.checked)} disabled={locked} />Ask about diagnostic equipment use (subject to authorisation and availability)</label>}
            <label className="flex flex-col gap-2 text-sm font-semibold mt-5">Describe the service need or fault *<textarea className="w-full min-h-32 border border-rg-line bg-white px-4 py-3 font-normal focus-visible:outline-2 focus-visible:outline-rg-accent" value={form.description} onChange={(event) => update("description", event.target.value)} required disabled={locked} /></label>
            <p className="text-xs text-rg-ink-soft mt-4">Photos and documents are not requested here. Our team will provide an approved secure upload path if evidence is needed.</p>
          </section>
          <section className="border-t border-rg-line pt-9"><div className="flex items-center gap-4 mb-6"><span className="w-10 h-10 bg-rg-ink text-white font-mono text-sm flex items-center justify-center">04</span><h2 className="font-display text-2xl m-0">Contact and payer</h2></div><div className="grid grid-cols-1 sm:grid-cols-2 gap-5">{field("Full name", "fullName", {required:true})}{field("WhatsApp / phone number", "whatsappNumber", {required:true,type:"tel"})}{field("Email (optional)", "email", {type:"email",maxLength:254})}{select("Who will pay?", "payerType", [["self","I will pay"],["company","Company or fleet"],["insurer","Insurer — subject to confirmation"],["other","Someone else"]], true)}{form.payerType !== "self" && field("Payer or organisation name", "payerName")}{form.journey === "assessment" && field("Claim or policy reference, if known", "claimReference")}</div></section>
          <div className="sr-only" aria-hidden="true"><label>Leave this field empty<input tabIndex={-1} autoComplete="off" value={form.honeypot} onChange={(event) => update("honeypot", event.target.value)} /></label></div>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={form.consent} onChange={(event) => update("consent", event.target.checked)} required disabled={locked} /><span>I understand this submits a request for review. Charges, work and attendance require separate confirmation or authorisation.</span></label>
          {!onlineAvailable && <p role="status" className="border-l-4 border-rg-accent bg-rg-bg-2 p-4 text-sm">Online booking requests are being prepared. You can use this form to organise your details, then contact our team by WhatsApp or email. This does not save a booking.</p>}
          {error && <p role="alert" className="border-l-4 border-rg-destructive bg-rg-bg-2 p-4 text-sm">{error}</p>}
          <div className="flex flex-col sm:flex-row gap-3">{onlineAvailable && (result === "conflict" ? null : result === "submitting" ? <button type="button" disabled className="rg-btn rg-btn-filled justify-center opacity-50">Sending request…</button> : locked ? <button type="button" onClick={() => submit(undefined, true)} className="rg-btn rg-btn-filled justify-center">Retry the same request</button> : <button type="submit" disabled={!required} className="rg-btn rg-btn-filled justify-center disabled:opacity-50">Submit request</button>)}<button type="button" onClick={openWhatsApp} disabled={!form.fullName || !form.whatsappNumber || result === "submitting"} className="rg-btn rg-btn-outline justify-center disabled:opacity-50">Open WhatsApp enquiry</button></div>
          {locked && <p className="text-xs text-rg-ink-soft">This original request is saved in this browser session. Please retry it rather than creating a new booking. Never share your private tracking code.</p>}
          <p className="text-sm text-rg-ink-soft">If the service is unavailable, email <a className="underline" href={`mailto:${email}`}>{email}</a>. For urgent help you may also contact us on WhatsApp. No request is confirmed until our team responds.</p>
        </div>
        <aside className="bg-rg-ink text-white p-7 lg:sticky lg:top-28 border-t-4 border-rg-accent"><span className="font-mono text-xs uppercase tracking-widest text-white/80">Before you send</span><h2 className="font-display text-2xl text-white! mt-4 mb-4">Price and next steps</h2><p className="text-sm text-white/80">Quotation needed. We will confirm the applicable attendance charge and any additional work before requesting authorisation.</p><p className="text-sm text-white/80">Routine service packages, repairs, recovery and assessment work may have separate charges. Submitting this form does not create a paid or authorised job.</p><Link className="inline-flex mt-4 border border-white/70 px-4 py-3 text-white font-semibold underline underline-offset-4 text-sm hover:bg-white hover:text-rg-ink" href="/track">Request an update for an existing job</Link></aside>
      </form>}
    </div>
  </main>;
}
