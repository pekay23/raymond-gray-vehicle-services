"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CatchmentLocation } from "@/components/location/CatchmentLocation";
import { CatchmentZone } from "@/components/public/CatchmentZone";
import type { Location } from "@/lib/catchment/location";
import type { BrowserSubmission } from "@/lib/catchment/v2-browser";
import { catchmentCall, CatchmentRequestError } from "@/lib/catchment/v2-client";
import type { z } from "zod";
import type { vehicleServicesCatchmentV2DetailedResult } from "@/lib/catchment/v2-contract";

type Result = z.infer<typeof vehicleServicesCatchmentV2DetailedResult>;
const services = ["mobile-service", "mobile-repair", "roadside", "home", "workplace", "recovery"] as const;
type Service = typeof services[number];
const labels: Record<Service, string> = {
  "mobile-service": "Mobile servicing", "mobile-repair": "Mobile repair", roadside: "Roadside assistance",
  home: "At-home assistance", workplace: "Workplace assistance", recovery: "Vehicle recovery",
};
function reported(location: Location | null) {
  if (!location) return null;
  return {
    address: location.address,
    point: location.latitude === null || location.longitude === null ? null : { lat: location.latitude, lng: location.longitude },
    correctedByCustomer: location.source !== "search",
    capture: {
      source: location.source === "pin" ? "manual" as const : location.source,
      capturedAt: location.capturedAt,
      accuracyMetres: location.accuracyMetres !== null && location.accuracyMetres <= 100000 ? location.accuracyMetres : null,
    },
  };
}
export function CatchmentJourney({ initialService, available, vehicleReferences }: { initialService?: string; available: boolean; vehicleReferences?: readonly string[] }) {
  const [service, setService] = useState<Service>(services.includes(initialService as Service) ? initialService as Service : "mobile-service");
  const [pickup, setPickup] = useState<Location | null>(null);
  const [destination, setDestination] = useState<Location | null>(null);
  const [vehicle, setVehicle] = useState("");
  const [condition, setCondition] = useState("");
  const [agreement, setAgreement] = useState(false);
  const [pending, setPending] = useState<BrowserSubmission | null>(null);
  const [submitted, setSubmitted] = useState<BrowserSubmission | null>(null);
  const [revisionBase, setRevisionBase] = useState<{ externalRequestId: string; revision: number } | null>(null);
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      let saved = "";
      try { saved = sessionStorage.getItem("rg-catchment-v2-unconfirmed") ?? ""; } catch { /* Storage is optional. */ }
      setUnconfirmed(saved);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (!available || busy || unconfirmed === null || unconfirmed || !pickup || (service === "recovery" && (!destination || !agreement))) return;
    const command: BrowserSubmission = pending ?? {
      externalRequestId: revisionBase?.externalRequestId ?? crypto.randomUUID(), deliveryId: crypto.randomUUID(),
      revision: revisionBase?.revision ?? 1, vehicleReference: vehicle, service,
      pickup: reported(pickup)!, destination: service === "recovery" ? reported(destination) : null,
      condition, destinationAgreement: service === "recovery" && agreement,
    };
    setPending(command); setBusy(true); setMessage("");
    try { sessionStorage.setItem("rg-catchment-v2-unconfirmed", command.externalRequestId); } catch { /* Storage is optional. */ }
    try {
      const data = await catchmentCall<Result>("submission", command);
      if (data.externalRequestId !== command.externalRequestId) throw new Error();
      setReference(data.externalRequestId); setSubmitted(command); setPending(null); setMessage(`Request status ${data.state}. Eligibility ${data.eligibility}.`);
      try { sessionStorage.removeItem("rg-catchment-v2-unconfirmed"); } catch { /* Storage is optional. */ }
    } catch (e) {
      setMessage(e instanceof CatchmentRequestError && e.status === 409
        ? "This revision needs review. Check the request privately before making another change."
        : "The outcome is unconfirmed. Retry the same delivery or contact the team with the request ID.");
    } finally { setBusy(false); }
  }
  function revise() {
    if (!submitted) return;
    setRevisionBase({ externalRequestId: submitted.externalRequestId, revision: submitted.revision + 1 });
    setReference(""); setSubmitted(null); setAgreement(false);
    setMessage("Review your changes before submitting the next revision. VMMS will review it again.");
  }
  const field = "min-h-12 border border-rg-line bg-white px-3";
  return <main className="mx-auto max-w-4xl px-4 py-12 sm:px-8">
    <h1 className="font-display text-4xl">Local vehicle assistance</h1>
    <p className="mt-4">The launch service covers the approved Accra and Tema catchment. VMMS checks the exact boundary and your membership separately.</p>
    <p className="mt-2">Verified eligible local customers may request recovery from outside the area to an agreed destination inside it. Outward and outside-to-outside towing are excluded. Safety and availability require review.</p>
    <p className="mt-3 border-l-4 border-rg-accent p-3">If you are in immediate danger, contact local emergency services.</p>
    <CatchmentZone available={available} />
    {!available && <p role="status" className="mt-4 border border-rg-line p-4">Online requests are paused pending verified account linking and the VMMS contract. Contact <a className="underline" href="mailto:automechanic@raymond-gray.org">the vehicle team</a> for review.</p>}
    {unconfirmed ? <section role="status" className="mt-6 grid gap-3">
      <p>A previous request has an unconfirmed outcome. Request ID {unconfirmed}.</p>
      <Link className="underline" href={`/book/catchment/track?request=${encodeURIComponent(unconfirmed)}`}>Check privately</Link>
      <p>Contact the team to reconcile the request before starting another.</p>
    </section> : reference ? <section role="status" className="mt-6 grid gap-3"><p>Request ID {reference}</p>
      <Link className="underline" href={`/book/catchment/track?request=${reference}`}>Track privately</Link>
      <button className="rg-btn rg-btn-outline w-fit" onClick={revise}>Propose a revision</button>
    </section> : <form onSubmit={submit} className="mt-6 grid gap-5">
      {pending && <p role="status">Request ID {pending.externalRequestId}. Retry uses the same delivery.</p>}
      <fieldset disabled={busy || !!pending} className="grid min-w-0 gap-5">
        <legend className="font-display text-xl">Request details</legend>
        <label className="grid gap-1">Service
          <select className={field} value={service} onChange={e => { setService(e.target.value as Service); setAgreement(false); }}>
            {services.map(s => <option key={s} value={s}>{labels[s]}</option>)}
          </select>
        </label>
        <label className="grid gap-1">Linked vehicle reference
          {vehicleReferences ? <select className={field} required value={vehicle} onChange={e => setVehicle(e.target.value)}>
            <option value="">Select a verified vehicle</option>
            {vehicleReferences.map(ref => <option key={ref} value={ref}>{ref}</option>)}
          </select> : <input className={field} required maxLength={160} value={vehicle} onChange={e => setVehicle(e.target.value)} />}
        </label>
        <CatchmentLocation label="Pickup or service location" value={pickup} onChange={setPickup} />
        {service === "recovery" && <>
          <CatchmentLocation label="Recovery destination" value={destination} onChange={setDestination} />
          <label className="flex gap-2"><input type="checkbox" checked={agreement} onChange={e => setAgreement(e.target.checked)} />
            <span>I agree to the proposed destination for review.</span></label>
        </>}
        <label className="grid gap-1">Vehicle condition and safety restrictions
          <textarea className={field} required maxLength={4000} value={condition} onChange={e => setCondition(e.target.value)} />
        </label>
        <p className="text-sm">Uncertain locations and unavailable road estimates require staff review. No straight-line mileage is used for billing.</p>
        <button className="rg-btn rg-btn-filled" disabled={!available || unconfirmed === null || !pickup || (service === "recovery" && (!destination || !agreement))}>Submit for review</button>
      </fieldset>
      {pending && <button type="button" className="rg-btn rg-btn-filled" disabled={busy || !available} onClick={() => void submit()}>Retry the same request</button>}
    </form>}
    {message && <p role="status" className="mt-3">{message}</p>}
    <p className="mt-5"><Link className="underline" href="/book/catchment/track">Track an existing request privately</Link></p>
  </main>;
}
