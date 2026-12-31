"use client";
import { MapContainer, TileLayer, Polygon, Circle, CircleMarker, useMap } from "react-leaflet";
import { useEffect } from "react";
import type { z } from "zod";
import type { vehicleServicesCatchmentV2ZoneResult } from "@/lib/catchment/v2-contract";
import "leaflet/dist/leaflet.css";

type Zone = z.infer<typeof vehicleServicesCatchmentV2ZoneResult>;
function FitZone({ zone }: { zone: Zone }) {
  const map = useMap();
  useEffect(() => {
    if (zone.polygon) map.fitBounds(zone.polygon.map(p => [p.lat, p.lng] as [number, number]), { padding: [16, 16] });
    else map.setView([zone.reference.lat, zone.reference.lng], 9);
  }, [map, zone]);
  return null;
}
export default function CatchmentZoneMap({ zone }: { zone: Zone }) {
  const reference: [number, number] = [zone.reference.lat, zone.reference.lng];
  return <MapContainer center={reference} zoom={9} scrollWheelZoom={false} className="h-64 w-full">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    <CircleMarker center={reference} radius={6} />
    {zone.method === "radial" && <Circle center={reference} radius={zone.radiusMetres} />}
    {zone.polygon && <Polygon positions={zone.polygon.map(p => [p.lat, p.lng] as [number, number])} />}
    <FitZone zone={zone} />
  </MapContainer>;
}
