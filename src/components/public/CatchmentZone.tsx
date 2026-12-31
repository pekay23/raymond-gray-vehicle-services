"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { z } from "zod";
import type { vehicleServicesCatchmentV2ZoneResult } from "@/lib/catchment/v2-contract";
import { catchmentCall } from "@/lib/catchment/v2-client";

type Zone = z.infer<typeof vehicleServicesCatchmentV2ZoneResult>;
const Map = dynamic(() => import("@/components/location/CatchmentZoneMap"), { ssr: false, loading: () => <p>Loading map…</p> });
export function CatchmentZone({ available }: { available: boolean }) {
  const [zone, setZone] = useState<Zone | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!available) return;
    let active = true;
    void catchmentCall<Zone>("zone", {}).then(z => { if (active) setZone(z); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [available]);
  return <section className="mt-4 grid gap-2">
    <h2 className="font-display text-xl">Accra and Tema service area</h2>
    {zone ? <>
      <p>Zone revision {zone.revision} · {zone.method} measurement · 40 km reference distance</p>
      <div className="overflow-hidden border border-rg-line"><Map zone={zone} /></div>
      <p className="text-sm">Boundary handling {zone.boundary}. Effective {new Date(zone.effectiveFrom).toLocaleString()}.
        {zone.method === "road" && !zone.polygon && " The road-distance boundary is checked by VMMS."}</p>
    </> : <p>{failed ? "The approved map is unavailable. Request a location review." : available ? "Loading the approved boundary…" : "The approved boundary map is currently unavailable."}</p>}
  </section>;
}
