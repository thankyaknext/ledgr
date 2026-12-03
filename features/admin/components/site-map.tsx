"use client";
import "leaflet/dist/leaflet.css";
import * as React from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Rectangle, TileLayer, useMap, useMapEvents } from "react-leaflet";

const pinIcon = L.divIcon({
  className: "",
  html: '<div style="width:22px;height:22px;border-radius:9999px;background:#3e43b0;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

/** North-up square with `half` metres from centre to each side (matches app.site_reach_m). */
function squareBounds(lat: number, lng: number, half: number): L.LatLngBoundsExpression {
  const R = 6371008.8;
  const dLat = (half / R) * (180 / Math.PI);
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  return [
    [lat - dLat, lng - dLng],
    [lat + dLat, lng + dLng],
  ];
}

function ClickToMove({ onMove }: { onMove: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onMove(e.latlng.lat, e.latlng.lng) });
  return null;
}

function Recenter({ lat, lng, radius }: { lat: number; lng: number; radius: number }) {
  const map = useMap();
  const last = React.useRef<string>("");
  React.useEffect(() => {
    const key = `${lat.toFixed(5)},${lng.toFixed(5)},${Math.round(radius / 50)}`;
    if (key === last.current) return;
    last.current = key;
    const bounds = L.latLng(lat, lng).toBounds(radius * 3.2);
    map.fitBounds(bounds, { animate: true, maxZoom: 19 });
  }, [lat, lng, radius, map]);
  return null;
}

export default function SiteMap({
  lat,
  lng,
  radius,
  shape = "circle",
  accuracy,
  onMove,
}: {
  lat: number;
  lng: number;
  radius: number;
  shape?: "circle" | "square";
  accuracy?: { lat: number; lng: number; accuracy: number } | null;
  onMove: (lat: number, lng: number) => void;
}) {
  return (
    <MapContainer center={[lat, lng]} zoom={17} scrollWheelZoom className="h-[340px] w-full sm:h-[420px]" attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      {shape === "square" ? (
        <Rectangle bounds={squareBounds(lat, lng, radius)} pathOptions={{ color: "#3e43b0", weight: 2, fillOpacity: 0.12 }} />
      ) : (
        <Circle center={[lat, lng]} radius={radius} pathOptions={{ color: "#3e43b0", weight: 2, fillOpacity: 0.12 }} />
      )}
      {accuracy ? (
        <Circle center={[accuracy.lat, accuracy.lng]} radius={accuracy.accuracy} pathOptions={{ color: "#93600a", weight: 1, dashArray: "4 4", fillOpacity: 0.05 }} />
      ) : null}
      <Marker
        position={[lat, lng]}
        icon={pinIcon}
        draggable
        keyboard
        title="Site centre (drag to move)"
        eventHandlers={{
          dragend: (e) => {
            const p = (e.target as L.Marker).getLatLng();
            onMove(p.lat, p.lng);
          },
        }}
      />
      <ClickToMove onMove={onMove} />
      <Recenter lat={lat} lng={lng} radius={radius} />
    </MapContainer>
  );
}
