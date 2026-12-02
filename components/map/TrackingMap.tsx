'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { farmPinIcon, homePinIcon } from './pin';

type Pt = { lng: number; lat: number };

/** The courier: a green square with a bike, faded when the location is not live. */
const courierIcon = (live: boolean) =>
  L.divIcon({
    className: '',
    html: `<div style="width:34px;height:34px;background:${live ? '#2F6B3B' : '#9A8F80'};border:3px solid #fff;box-shadow:0 1px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5V14l-3-3 4-3 2 3h2"/></svg>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });

/** Keeps the courier and where they are heading in view, until the customer moves the map themself. */
function Follow({ points, version }: { points: Pt[]; version: string }) {
  const map = useMap();
  const userMoved = useRef(false);
  useMapEvents({
    dragstart: () => (userMoved.current = true),
    zoomstart: (e) => {
      // Zooms we start ourselves (fitBounds) are not the customer's.
      if ((e as unknown as { originalEvent?: Event }).originalEvent) userMoved.current = true;
    },
  });
  useEffect(() => {
    if (userMoved.current || !points.length) return;
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])).pad(0.25), { maxZoom: 16, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, version]);
  return null;
}

/**
 * Live map for an order on its way: the courier, the customer's home, the farm, and a dashed line
 * from the courier to where they are heading next.
 */
export default function TrackingMap({
  courier,
  accuracyM,
  live,
  home,
  farm,
  heading,
  courierLabel,
}: {
  courier: Pt | null;
  accuracyM?: number;
  live: boolean;
  home: Pt;
  farm: Pt | null;
  heading: 'farm' | 'home';
  courierLabel: string;
}) {
  const target = heading === 'farm' && farm ? farm : home;
  const points = [courier, target].filter(Boolean) as Pt[];
  const version = courier ? `${courier.lat.toFixed(5)},${courier.lng.toFixed(5)},${heading}` : heading;
  return (
    <MapContainer center={[home.lat, home.lng]} zoom={14} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
        attribution="Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors"
        maxZoom={19}
      />
      <Follow points={points.length ? points : [home]} version={version} />
      <Marker position={[home.lat, home.lng]} icon={homePinIcon}>
        <Tooltip direction="top" offset={[0, -8]}>
          Your address
        </Tooltip>
      </Marker>
      {farm && (
        <Marker position={[farm.lat, farm.lng]} icon={farmPinIcon}>
          <Tooltip direction="top" offset={[0, -40]}>
            Farm
          </Tooltip>
        </Marker>
      )}
      {courier && (
        <>
          <Polyline positions={[[courier.lat, courier.lng], [target.lat, target.lng]]} pathOptions={{ color: '#2F6B3B', weight: 3, dashArray: '6 8', opacity: 0.8 }} />
          {accuracyM && accuracyM > 30 && <Circle center={[courier.lat, courier.lng]} radius={accuracyM} pathOptions={{ color: '#2F6B3B', weight: 1, fillOpacity: 0.08 }} />}
          <Marker position={[courier.lat, courier.lng]} icon={courierIcon(live)} zIndexOffset={1000}>
            <Tooltip direction="top" offset={[0, -18]} permanent>
              {courierLabel}
            </Tooltip>
          </Marker>
        </>
      )}
    </MapContainer>
  );
}
