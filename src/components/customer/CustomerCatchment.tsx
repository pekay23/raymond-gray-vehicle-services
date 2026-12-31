"use client";
import { useEffect, useState } from "react";
import { CatchmentJourney } from "@/app/book/catchment/CatchmentJourney";
import { CatchmentTracking } from "@/app/book/catchment/track/CatchmentTracking";

type Session = { configured: boolean; authenticated: boolean; vehicles: string[] };
export function CustomerCatchment({ mode, available, acceptanceReady, initialService, initialReference }: {
  mode: "journey" | "tracking"; available: boolean; acceptanceReady?: boolean;
  initialService?: string; initialReference?: string;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);
  const [accountNotice, setAccountNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const notice = new URLSearchParams(window.location.search).get("account");
    const frame = requestAnimationFrame(() => {
      if (notice === "pending") setAccountNotice("Your sign-in is verified. The team must link your customer account before access is available.");
      if (notice === "failed") setAccountNotice("Sign-in could not be verified. Please try again.");
    });
    void fetch("/api/auth/customer/session", { cache: "no-store", signal: controller.signal })
      .then(r => { if (!r.ok) throw new Error(); return r.json() as Promise<Session>; })
      .then(setSession).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); cancelAnimationFrame(frame); };
  }, []);
  const returnTo = mode === "tracking"
    ? "/book/catchment/track" + (initialReference && /^[0-9a-f-]{36}$/i.test(initialReference) ? "?request=" + initialReference : "")
    : "/book/catchment";
  const authenticated = !!session?.authenticated;
  return <>
    <aside className="mx-auto max-w-4xl px-4 pt-6 sm:px-8" aria-label="Customer account">
      {accountNotice && <p role="status">{accountNotice}</p>}
      {!session && !failed && <p role="status">Checking your customer session…</p>}
      {failed && <p role="status">Customer sign-in is temporarily unavailable. Please try again later.</p>}
      {session?.configured && !authenticated && <a className="rg-btn rg-btn-filled"
        href={"/api/auth/customer/login?returnTo=" + encodeURIComponent(returnTo)}>Sign in to continue</a>}
      {authenticated && <form method="post" action="/api/auth/customer/logout">
        <span>Signed in securely. </span><button className="rg-btn rg-btn-outline">Sign out</button>
      </form>}
      {authenticated && mode === "journey" && !session?.vehicles.length &&
        <p role="status">No verified vehicle is linked yet. Contact the vehicle team to review your link.</p>}
    </aside>
    {mode === "journey"
      ? <CatchmentJourney initialService={initialService} available={available && authenticated && !!session?.vehicles.length}
          vehicleReferences={session?.vehicles ?? []} />
      : <CatchmentTracking initialReference={initialReference} available={available && authenticated}
          acceptanceReady={acceptanceReady && authenticated} />}
  </>;
}
