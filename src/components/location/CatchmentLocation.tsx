"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import type { Location } from "@/lib/catchment/location";
import { useGeocoding, type GeocodingResult } from "./useGeocoding";

const Map = dynamic(() => import("./LocationPickerMap"), {
  ssr: false, loading: () => <p role="status">Loading map…</p>,
});

export function CatchmentLocation({ label, value, onChange }: {
  label: string; value: Location | null; onChange: (value: Location | null) => void;
}) {
  const { searchAddress, reverseGeocode } = useGeocoding();
  const [address, setAddress] = useState(value?.address ?? "");
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const generation = useRef(0);

  function manual(text: string) {
    generation.current++;
    setAddress(text);
    setResults([]);
    setBusy(false);
    setMessage("");
    onChange(text.trim() ? { address: text, latitude: null, longitude: null, source: "manual", capturedAt: new Date().toISOString(), accuracyMetres: null } : null);
  }
  async function search() {
    const id = ++generation.current;
    setBusy(true); setMessage(""); setResults([]);
    const found = await searchAddress(address);
    if (id !== generation.current) return;
    setResults(found); setBusy(false);
    if (!found.length) setMessage("Address search is unavailable or found no match. Place a pin or continue with manual review.");
  }
  function select(result: GeocodingResult) {
    generation.current++;
    setAddress(result.address); setResults([]); setMessage(""); setBusy(false);
    onChange({ ...result, source: "search", capturedAt: new Date().toISOString(), accuracyMetres: null });
  }
  async function pin(latitude: number, longitude: number, source: "pin" | "device" = "pin", accuracyMetres: number | null = null) {
    const id = ++generation.current;
    const fallback = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    const location: Location = { address: fallback, latitude, longitude, source, capturedAt: new Date().toISOString(), accuracyMetres };
    onChange(location); setAddress(fallback); setResults([]); setBusy(false);
    const resolved = await reverseGeocode(latitude, longitude);
    if (id !== generation.current) return;
    if (resolved && resolved !== fallback) { setAddress(resolved); onChange({ ...location, address: resolved }); }
  }
  function locate() {
    if (!navigator.geolocation) { setMessage("Location is unavailable. Search or place a pin."); return; }
    const id = ++generation.current;
    setBusy(true); setMessage("");
    navigator.geolocation.getCurrentPosition(
      p => { if (id === generation.current) void pin(p.coords.latitude, p.coords.longitude, "device", p.coords.accuracy); },
      () => { if (id === generation.current) { setBusy(false); setMessage("Location could not be obtained. Search or place a pin."); } },
      { timeout: 10000, maximumAge: 0 },
    );
  }
  const position: [number, number] | null = value?.latitude != null && value.longitude != null
    ? [value.latitude, value.longitude] : null;
  return <fieldset className="grid min-w-0 gap-3 border border-rg-line p-4">
    <legend className="px-2 font-semibold">{label}</legend>
    <label className="grid gap-1 text-sm">Address or landmark
      <input className="min-h-12 border border-rg-line bg-white px-3" value={address} maxLength={300}
        onChange={e => manual(e.target.value)} autoComplete="off" />
    </label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="rg-btn rg-btn-outline" disabled={busy || address.trim().length < 3} onClick={search}>Find address</button>
      <button type="button" className="rg-btn rg-btn-outline" disabled={busy} onClick={locate}>Use my location</button>
    </div>
    {results.length > 0 && <ul className="grid gap-1">{results.map((r, i) =>
      <li key={i}><button type="button" className="w-full border border-rg-line p-2 text-left" onClick={() => select(r)}>{r.address}</button></li>)}</ul>}
    <div className="h-64 overflow-hidden border border-rg-line">
      <Map position={position} onPositionChange={pin} center={position ?? [7.9465, -1.0232]} zoom={position ? 15 : 7} />
    </div>
    {position && value && <label className="grid gap-1 text-sm">Correct the address for this pin
      <input className="min-h-12 border border-rg-line bg-white px-3" maxLength={300} value={value.address}
        onChange={e => {
          generation.current++;
          setAddress(e.target.value);
          onChange({ ...value, address: e.target.value, source: "pin", capturedAt: new Date().toISOString(), accuracyMetres: null });
        }} />
    </label>}
    <details className="text-sm">
      <summary className="cursor-pointer">Enter coordinates manually</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1">Latitude
          <input inputMode="decimal" className="min-h-12 border border-rg-line px-3"
            value={latitude} onChange={e => setLatitude(e.target.value)} />
        </label>
        <label className="grid gap-1">Longitude
          <input inputMode="decimal" className="min-h-12 border border-rg-line px-3"
            value={longitude} onChange={e => setLongitude(e.target.value)} />
        </label>
      </div>
      <button type="button" className="rg-btn rg-btn-outline mt-2" onClick={() => {
        const lat = Number(latitude), lng = Number(longitude);
        if (!latitude.trim() || !longitude.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) ||
            Math.abs(lat) > 90 || Math.abs(lng) > 180) {
          setMessage("Enter a latitude from −90 to 90 and longitude from −180 to 180."); return;
        }
        setMessage(""); void pin(lat, lng);
      }}>Place pin</button>
    </details>
    <p className="text-sm">Select or drag the pin to correct it. An address without a pin requires manual review.</p>
    <p className="text-xs">Address search and map lookup use Photon and OpenStreetMap services.</p>
    {position && <p className="text-sm">Selected pin {position[0].toFixed(5)}, {position[1].toFixed(5)}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </fieldset>;
}
