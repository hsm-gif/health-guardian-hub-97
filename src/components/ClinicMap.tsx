import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMapEvents,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix default marker icons (Vite/Webpack break Leaflet's default icon URLs)
const defaultIcon = L.icon({
  iconUrl:
    "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl:
    "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = defaultIcon;

type LatLng = { lat: number; lng: number };

function ClickHandler({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

function Recenter({ center }: { center: LatLng }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom());
  }, [center.lat, center.lng, map]);
  return null;
}

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length < 2) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  }, [JSON.stringify(points), map]);
  return null;
}

export function ClinicMap({
  value,
  onChange,
  markers,
  height = 320,
  defaultCenter = { lat: 36.7538, lng: 3.0588 }, // Algiers
  zoom = 12,
  interactive = true,
  showRouteToFirstMarker = false,
}: {
  value?: LatLng | null;
  onChange?: (p: LatLng) => void;
  markers?: { id: string; lat: number; lng: number; label?: string }[];
  height?: number;
  defaultCenter?: LatLng;
  zoom?: number;
  interactive?: boolean;
  showRouteToFirstMarker?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div
        className="rounded-md border bg-muted/30"
        style={{ height }}
      />
    );
  }

  const center = value ?? defaultCenter;
  const firstMarker = markers?.[0];
  const routePoints: LatLng[] =
    showRouteToFirstMarker && value && firstMarker
      ? [value, { lat: firstMarker.lat, lng: firstMarker.lng }]
      : [];

  return (
    <div className="rounded-md overflow-hidden border" style={{ height }}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        scrollWheelZoom={interactive}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {value && routePoints.length === 0 && <Recenter center={value} />}
        {routePoints.length === 2 && <FitBounds points={routePoints} />}
        {interactive && onChange && <ClickHandler onPick={onChange} />}
        {value && (
          <Marker position={[value.lat, value.lng]}>
            <Popup>📍</Popup>
          </Marker>
        )}
        {markers?.map((m) => (
          <Marker key={m.id} position={[m.lat, m.lng]}>
            {m.label && <Popup>{m.label}</Popup>}
          </Marker>
        ))}
        {routePoints.length === 2 && (
          <Polyline
            positions={routePoints.map((p) => [p.lat, p.lng] as [number, number])}
            pathOptions={{ color: "#2563eb", weight: 4, dashArray: "6 8" }}
          />
        )}
      </MapContainer>
    </div>
  );
}

export async function getCurrentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation not supported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });
}
