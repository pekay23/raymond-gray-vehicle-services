"use client";

import { useState } from "react";

type Status = "open" | "converted" | "closed";
const statusText: Record<Status, string> = {
  open: "Your service request is open for review.",
  converted: "Your service request has been converted to a work order. This does not confirm technical completion or release.",
  closed: "Your service request is closed. Contact the team for details about any work.",
};

export function TrackingForm() {
  const [reference, setReference] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/booking/track", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingReference: reference.trim().toUpperCase(), trackingToken: code.trim() }),
      });
      if (response.status === 403 || response.status === 400) {
        setMessage("We could not verify those details. Check your reference and private code.");
      } else if (response.status === 429) {
        setMessage("Too many attempts. Please try again later.");
      } else if (!response.ok) {
        setMessage("An online update is unavailable. Please contact our team.");
      } else {
        const data = await response.json() as { serviceRequestStatus?: Status | null };
        setMessage(data.serviceRequestStatus && data.serviceRequestStatus in statusText
          ? statusText[data.serviceRequestStatus]
          : "A service request update is not available yet. Please contact our team.");
      }
    } catch {
      setMessage("An online update is unavailable. Please contact our team.");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="grid gap-5 max-w-lg">
    <label className="grid gap-2 text-sm font-semibold">Booking reference
      <input value={reference} onChange={event => setReference(event.target.value)} required pattern="RGVS-[0-9]{5,12}" placeholder="RGVS-000000000000" autoComplete="off" className="min-h-12 border border-rg-line px-4 font-normal" />
    </label>
    <label className="grid gap-2 text-sm font-semibold">Private tracking code
      <input value={code} onChange={event => setCode(event.target.value)} required minLength={43} maxLength={43} autoComplete="off" spellCheck={false} className="min-h-12 border border-rg-line px-4 font-normal" />
    </label>
    <button type="submit" disabled={busy} className="rg-btn rg-btn-filled justify-center disabled:opacity-50">{busy ? "Checking…" : "Check request update"}</button>
    <p role="status" aria-live="polite" className="text-sm text-rg-ink-soft">{message}</p>
  </form>;
}
