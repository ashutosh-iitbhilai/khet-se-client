'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect } from 'react';
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { formatINR } from '@/lib/utils';
import type { DemandCell, WarehouseSpot } from '@/services/admin.service';

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const LEAF = '#2F6B3B';
const INK = '#2B2118';

/** Numbered square for a suggested warehouse. */
const spotIcon = (n: number, active: boolean) =>
  L.divIcon({
    className: '',
    html: `<div style="width:30px;height:30px;background:${active ? INK : '#fff'};color:${active ? '#fff' : INK};border:2px solid ${INK};box-shadow:0 1px 6px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font:700 14px/1 Arial,sans-serif">W${n}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

/** Fits every delivery square and warehouse into view, and again when the box resizes. */
function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(L.latLngBounds(points).pad(0.15), { maxZoom: 13, animate: false });
    };
    fit();
    const ro = new ResizeObserver(() => fit());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, points]);
  return null;
}

/**
 * Where orders are delivered: one green circle per ~1 km square, its area by number of orders;
 * suggested warehouses as W1, W2… with their 10 km delivery reach dashed around them.
 */
export default function DemandMap({
  cells,
  spots,
  coverKm,
  activeSpot,
  onSpot,
}: {
  cells: DemandCell[];
  spots: WarehouseSpot[];
  coverKm: number;
  activeSpot: number | null;
  onSpot: (i: number | null) => void;
}) {
  const max = Math.max(1, ...cells.map((c) => c.orders));
  const points: [number, number][] = [...cells.map((c) => [c.lat, c.lng] as [number, number]), ...spots.map((s) => [s.lat, s.lng] as [number, number])];
  const center: [number, number] = points[0] ?? [21.2, 81.4];

  return (
    <MapContainer center={center} zoom={11} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer url={TILES} attribution="Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors" maxZoom={19} />
      <Fit points={points} />
      {spots.map((s, i) => (
        <Circle
          key={`reach-${i}`}
          center={[s.lat, s.lng]}
          radius={coverKm * 1000}
          pathOptions={{ color: INK, weight: activeSpot === i ? 2 : 1, dashArray: '6 6', fillColor: INK, fillOpacity: activeSpot === i ? 0.06 : 0.02 }}
        />
      ))}
      {cells.map((c) => (
        <CircleMarker
          key={`${c.lat},${c.lng}`}
          center={[c.lat, c.lng]}
          // Area, not radius, follows the number of orders; at least 5 px so small ones stay visible.
          radius={5 + 17 * Math.sqrt(c.orders / max)}
          pathOptions={{ color: '#fff', weight: 2, fillColor: LEAF, fillOpacity: 0.55 }}
        >
          <Tooltip direction="top">
            <div style={{ fontFamily: 'inherit' }}>
              <strong>{c.orders} {c.orders === 1 ? 'order' : 'orders'}</strong> · {c.customers} {c.customers === 1 ? 'customer' : 'customers'}
              <br />
              {formatINR(c.value)} · {c.area}
            </div>
          </Tooltip>
        </CircleMarker>
      ))}
      {spots.map((s, i) => (
        <Marker
          key={`spot-${i}`}
          position={[s.lat, s.lng]}
          icon={spotIcon(i + 1, activeSpot === i)}
          zIndexOffset={1000}
          eventHandlers={{ mouseover: () => onSpot(i), mouseout: () => onSpot(null) }}
        >
          <Tooltip direction="top" offset={[0, -16]}>
            <div style={{ fontFamily: 'inherit' }}>
              <strong>Warehouse W{i + 1}</strong> near {s.area}
              <br />
              {s.orders} orders ({Math.round(s.share * 100)}%) · avg {s.avgKm} km away
            </div>
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
