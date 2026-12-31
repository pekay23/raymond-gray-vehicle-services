"use client";
import { useEffect, useState } from "react";
import type { z } from "zod";
import type { vehicleServicesCatchmentV2DetailedResult, vehicleServicesCatchmentV2InvoiceResult } from "@/lib/catchment/v2-contract";
import { catchmentCall } from "@/lib/catchment/v2-client";

type Result = z.infer<typeof vehicleServicesCatchmentV2DetailedResult>;
type Invoice = z.infer<typeof vehicleServicesCatchmentV2InvoiceResult>;
function ghs(value: string) {
  const negative = value.startsWith("-");
  const digits = (negative ? value.slice(1) : value).padStart(3, "0");
  return `${negative ? "-" : ""}GHS ${digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${digits.slice(-2)}`;
}
export function CatchmentTracking({ initialReference, available, acceptanceReady = false }: { initialReference?: string; available: boolean; acceptanceReady?: boolean }) {
  const [reference, setReference] = useState(initialReference ?? "");
  const [result, setResult] = useState<Result | null>(null);
  const [invoiceId, setInvoiceId] = useState("");
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  type Pending = { externalRequestId: string; deliveryId: string; quoteId: string | null; disclosureDigest: string | null; decision: "accept" | "callback"; consent: true };
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem("rg-catchment-v2-decision") || "null") as Pending | null;
        if (saved?.deliveryId && saved.externalRequestId && ["accept", "callback"].includes(saved.decision)) setPending(saved);
      } catch { /* Storage is optional. */ }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  async function check(event: React.FormEvent) {
    event.preventDefault();
    if (!available || busy) return;
    setBusy(true); setMessage(""); setResult(null); setInvoice(null); setConsent(false);
    try {
      const data = await catchmentCall<Result>("tracking", { externalRequestId: reference.trim(), deliveryId: crypto.randomUUID() });
      if (data.externalRequestId !== reference.trim()) throw new Error();
      setNow(Date.now());
      setResult(data);
      try {
        if (sessionStorage.getItem("rg-catchment-v2-unconfirmed") === data.externalRequestId)
          sessionStorage.removeItem("rg-catchment-v2-unconfirmed");
      } catch { /* Storage is optional. */ }
    } catch { setMessage("Access could not be verified or tracking is unavailable."); }
    finally { setBusy(false); }
  }
  async function sendDecision(payload: Pending) {
    if (busy || !available) return;
    setPending(payload);
    try { sessionStorage.setItem("rg-catchment-v2-decision", JSON.stringify(payload)); } catch { /* Storage is optional. */ }
    setBusy(true); setMessage("");
    try {
      const data = await catchmentCall<Result>("approval", payload);
      if (data.externalRequestId !== payload.externalRequestId) throw new Error();
      setConsent(false); setPending(null); setMessage("Decision recorded for staff review.");
      try { sessionStorage.removeItem("rg-catchment-v2-decision"); } catch { /* Storage is optional. */ }
      // A replay returns the original receipt, which may predate a revision.
      if (reference.trim() === payload.externalRequestId) {
        setResult(null);
        try {
          const current = await catchmentCall<Result>("tracking", {
            externalRequestId: payload.externalRequestId, deliveryId: crypto.randomUUID(),
          });
          if (current.externalRequestId !== payload.externalRequestId) throw new Error();
          setNow(Date.now()); setResult(current);
        } catch { setMessage("Decision recorded. Check the request again for its current status."); }
      }
    } catch { setMessage("Decision outcome is unconfirmed. Retry the same action or contact the team."); }
    finally { setBusy(false); }
  }
  async function decide(decision: "accept" | "callback") {
    const quote = result?.quote;
    if (!consent || busy || pending || (decision === "accept" && !quote?.details.disclosure.customerMayAccept)) return;
    await sendDecision({ externalRequestId: reference.trim(), deliveryId: crypto.randomUUID(),
      quoteId: quote?.id ?? null, disclosureDigest: quote?.details.disclosure.digest ?? null, decision, consent: true });
  }
  async function checkInvoice(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !available) return;
    setBusy(true); setInvoice(null); setMessage("");
    try {
      const data = await catchmentCall<Invoice>("invoice", { externalRequestId: reference.trim(), invoiceId: invoiceId.trim() });
      if (data.invoiceId !== invoiceId.trim()) throw new Error();
      setInvoice(data);
    } catch { setMessage("Invoice access could not be verified."); }
    finally { setBusy(false); }
  }
  const quote = result?.quote;
  const canAccept = acceptanceReady && !!quote && result?.state === "awaiting-approval" &&
    ["local", "inbound-exception"].includes(result.eligibility) && quote.details.payer === "customer" &&
    quote.details.disclosure.customerMayAccept && Date.parse(quote.validUntil) > now;
  return <main className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
    <h1 className="font-display text-4xl">Private request tracking</h1>
    {!available && <p role="status">Tracking is paused pending verified account linking and the VMMS contract.</p>}
    <form onSubmit={check} className="mt-5 grid gap-3">
      <label className="grid gap-1">Request ID
        <input className="min-h-12 border border-rg-line px-3" required pattern="[0-9a-fA-F-]{36}" value={reference}
          disabled={busy} onChange={e => { setReference(e.target.value); setResult(null); setInvoice(null); setConsent(false); }} />
      </label>
      <button className="rg-btn rg-btn-filled" disabled={!available || busy}>Check request</button>
    </form>
    {result && <section className="mt-6 grid gap-3" aria-live="polite">
      <h2 className="font-display text-2xl">Status {result.state}</h2>
      <p>Eligibility {result.eligibility}</p>
      {result.state === "manual-review" && <p>Staff need to review the location, route or revised request before a quote can be approved.</p>}
      {result.state === "ineligible" && <p>Outward and outside-to-outside towing are excluded. Other requests must meet the approved catchment rules.</p>}
      {quote && <section className="grid gap-3 border border-rg-line p-4">
        <h3 className="font-display text-xl">{quote.details.supplementary ? "Supplementary quote" : "Provisional quote"} · revision {quote.revision}</h3>
        <p>Tariff {quote.details.tariffVersionId} · Payer {quote.details.payer}</p>
        <p>Valid until {new Date(quote.validUntil).toLocaleString()}</p>
        <ul className="grid gap-1">{quote.lines.map((line, i) => <li key={i}>{line.code} · {ghs(line.amountMinor)}</li>)}</ul>
        <p className="font-bold">Total {ghs(quote.totalMinor)}</p>
        <h4 className="font-semibold">Estimated billable legs</h4>
        <ul>{quote.details.legs.map((leg, i) => <li key={i}>{leg.kind} · {leg.metres} m</li>)}</ul>
        <section className="grid gap-1">
          <h4 className="font-semibold">Membership terms</h4>
          <p>Credit {quote.details.entitlement.applied ? ghs(quote.details.entitlement.creditMinor) : "not applied"} · Status {quote.details.entitlement.status}</p>
          <p>Covered services {quote.details.entitlement.coveredServices === null ? "no membership selected" : quote.details.entitlement.coveredServices.join(", ") || "none listed"}</p>
          <p>Excluded services {quote.details.entitlement.excludedServices === null ? "no membership selected" : quote.details.entitlement.excludedServices.join(", ") || "none listed"}</p>
        </section>
        <p>Technical review {quote.details.safety}. Attendance and dispatch require separate confirmation.</p>
        {result.state === "awaiting-approval" && quote.details.payer === "customer" && <>
          <label className="flex gap-2"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>I have reviewed this quote and authorise the action I select.</span></label>
          <div className="flex flex-wrap gap-3">
            {!acceptanceReady && <p>Online quote acceptance is paused pending release approval.</p>}
            {canAccept && <button className="rg-btn rg-btn-filled" disabled={!consent || busy} onClick={() => void decide("accept")}>Accept this quote</button>}
            <button className="rg-btn rg-btn-outline" disabled={!consent || busy} onClick={() => void decide("callback")}>Request callback</button>
          </div>
        </>}
        {quote.details.payer === "insurer" && result.state === "awaiting-approval" && <>
          <p>Insurer approval requires the authorised payer.</p>
          <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I request a callback.</label>
          <button className="rg-btn rg-btn-outline" disabled={!consent || busy} onClick={() => void decide("callback")}>Request callback</button>
        </>}
      </section>}
      {!quote && available && <div>
        <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I request a callback.</label>
        <button className="rg-btn rg-btn-outline" disabled={!consent || busy} onClick={() => void decide("callback")}>Request callback</button>
      </div>}
      {result.state === "completed" && <form className="grid gap-2" onSubmit={checkInvoice}>
        <label className="grid gap-1">Issued invoice ID
          <input className="min-h-12 border border-rg-line px-3" required value={invoiceId} onChange={e => setInvoiceId(e.target.value)} />
        </label>
        <button className="rg-btn rg-btn-outline" disabled={busy}>Check private invoice</button>
        <p className="text-sm">Enter the invoice ID supplied by the team. This view provides an issued invoice summary.</p>
        {invoice && <p>Invoice {invoice.number} · {ghs(invoice.totalMinor)} · Reference {invoice.contentSha256}</p>}
      </form>}
    </section>}
    {pending && <p role="status">A decision is unconfirmed. <button className="rg-btn rg-btn-outline" disabled={busy || !available}
      onClick={() => void sendDecision(pending)}>Retry the same decision</button></p>}
    {message && <p role="status">{message}</p>}
    <p className="mt-5">Contact <a className="underline" href="mailto:automechanic@raymond-gray.org">the vehicle team</a> for help.</p>
  </main>;
}
