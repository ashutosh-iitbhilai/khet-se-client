'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useState } from 'react';
import { Circle, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { homePinIcon } from './pin';
import { formatINR } from '@/lib/utils';
import { UNIT_LABELS } from '@/lib/labels';
import type { ListingsMap, MapFarm } from '@/types';

/** Base maps the customer can switch between (free tile services, attribution shown on the map). */
const STYLES = {
  map: {
    label: 'Map',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
    maxZoom: 18,
  },
  terrain: {
    label: 'Terrain',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
    maxZoom: 17,
  },
} as const;
type MapStyle = keyof typeof STYLES;

/** Place names and roads drawn over the satellite photos. */
const SATELLITE_LABELS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

interface SearchMapProps {
  data: ListingsMap;
  /** Circle shown around the customer, in km. */
  radiusKm: number;
  selectedId: string | null;
  hoveredId: string | null;
  onSelect: (id: string | null) => void;
  /** A pin was clicked: open that farm. */
  onOpen: (farm: MapFarm) => void;
  onHover: (id: string | null) => void;
}

/** Square pin with the number of matching products. Green inside the circle, grey outside. */
function farmIcon(count: number, inside: boolean, active: boolean) {
  const bg = inside ? '#2F6B3B' : '#9A8F80';
  const size = active ? 40 : 32;
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:${size}px;height:${size + 10}px">
      <div style="width:${size}px;height:${size}px;background:${bg};border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:#fff;font:700 ${active ? 15 : 13}px/1 Arial,sans-serif">${count}</div>
      <div style="position:absolute;left:${size / 2 - 6}px;top:${size - 1}px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:9px solid ${bg}"></div>
    </div>`,
    iconSize: [size, size + 10],
    iconAnchor: [size / 2, size + 9],
    popupAnchor: [0, -size - 6],
  });
}

/** Keeps the circle in view when it changes, and flies to a farm picked from the list. */
function Camera({ center, radiusKm, selected, recenter }: { center: L.LatLngExpression; radiusKm: number; selected: MapFarm | null; recenter: number }) {
  const map = useMap();
  useEffect(() => {
    // The map can mount before its box has its final size (it loads in after the page), so fit
    // again whenever the box is resized; otherwise the circle is fitted into a tiny view.
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(L.latLng(center).toBounds(radiusKm * 2000), { padding: [24, 24], animate: false });
    };
    fit();
    let last = '';
    const ro = new ResizeObserver(([e]) => {
      const size = `${Math.round(e!.contentRect.width)}x${Math.round(e!.contentRect.height)}`;
      if (size !== last && e!.contentRect.width > 0) {
        last = size;
        fit();
      }
    });
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, center, radiusKm, recenter]);
  useEffect(() => {
    if (selected) map.flyTo([selected.location.lat, selected.location.lng], Math.max(map.getZoom(), 13), { duration: 0.6 });
  }, [map, selected]);
  return null;
}

export default function SearchMap({ data, radiusKm, selectedId, hoveredId, onOpen, onHover }: SearchMapProps) {
  const center = useMemo<[number, number]>(() => [data.center.lat, data.center.lng], [data.center.lat, data.center.lng]);
  const selected = data.farms.find((f) => f.id === selectedId) ?? null;
  const [style, setStyle] = useState<MapStyle>('map');
  const [recenter, setRecenter] = useState(0);
  const base = STYLES[style];

  // No wheel zoom: scrolling the page over the map must not zoom it (use + and −).
  return (
    <div className="relative h-full w-full">
      <MapContainer center={center} zoom={11} maxZoom={base.maxZoom} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer key={style} attribution={base.attribution} url={base.url} maxZoom={base.maxZoom} />
        {style === 'satellite' && <TileLayer key="labels" url={SATELLITE_LABELS} maxZoom={18} />}
        <Camera center={center} radiusKm={radiusKm} selected={selected} recenter={recenter} />
        <Circle
          center={center}
          radius={radiusKm * 1000}
          pathOptions={{ color: '#2F6B3B', weight: 2, dashArray: '6 6', fillColor: '#2F6B3B', fillOpacity: 0.07 }}
        />
        <Marker position={center} icon={homePinIcon} zIndexOffset={1000}>
          <Tooltip direction="top" offset={[0, -8]} permanent>
            You
          </Tooltip>
        </Marker>
        {data.farms.map((f) => {
          const inside = f.distanceKm <= radiusKm;
          const active = f.id === selectedId || f.id === hoveredId;
          return (
            <Marker
              key={f.id}
              position={[f.location.lat, f.location.lng]}
              icon={farmIcon(f.listingCount, inside, active)}
              zIndexOffset={active ? 900 : inside ? 500 : 0}
              eventHandlers={{
                // A pin opens that farmer's page, at their products.
                click: () => onOpen(f),
                mouseover: () => onHover(f.id),
                mouseout: () => onHover(null),
              }}
            >
              <Tooltip direction="top" offset={[0, -44]}>
                <div style={{ fontFamily: 'inherit', minWidth: 160 }}>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: 13 }}>{f.name}</p>
                  <p style={{ margin: '1px 0 4px', fontSize: 11, color: '#7a6a5a' }}>
                    {f.distanceKm} km away · {f.farmer.name}
                  </p>
                  {f.listings.slice(0, 3).map((l) => (
                    <p key={l.id} style={{ margin: 0, fontSize: 12 }}>
                      {l.productName} · {formatINR(l.price)}/{UNIT_LABELS[l.unit]}
                    </p>
                  ))}
                  {f.listingCount > 3 && <p style={{ margin: 0, fontSize: 11, color: '#7a6a5a' }}>+{f.listingCount - 3} more</p>}
                  <p style={{ margin: '4px 0 0', fontSize: 11, fontWeight: 700, color: '#2F6B3B' }}>Click to see products →</p>
                </div>
              </Tooltip>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Map style switch and "back to me", over the map (above Leaflet's panes). */}
      <div className="absolute right-2 top-2 z-[500] flex border border-line bg-white shadow-sm" role="group" aria-label="Map style">
        {(Object.keys(STYLES) as MapStyle[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={style === k}
            onClick={() => setStyle(k)}
            className={`px-2.5 py-1.5 text-xs font-medium ${style === k ? 'bg-leaf text-white' : 'text-soil hover:bg-cream'}`}
          >
            {STYLES[k].label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setRecenter((n) => n + 1)}
        className="absolute bottom-6 right-2 z-[500] border border-line bg-white px-2.5 py-1.5 text-xs font-medium shadow-sm hover:bg-cream"
      >
        ◎ My location
      </button>
    </div>
  );
}
