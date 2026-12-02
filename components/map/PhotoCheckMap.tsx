'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect } from 'react';
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { farmPinIcon } from './pin';

export interface PhotoPoint {
  n: number;
  lat: number;
  lng: number;
  away: boolean;
  label: string;
}

/** Numbered square: green taken at the farm, red taken away from it. */
const photoIcon = (n: number, away: boolean) =>
  L.divIcon({
    className: '',
    html: `<div style="width:24px;height:24px;background:${away ? '#B3261E' : '#2F6B3B'};color:#fff;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font:700 12px/1 Arial,sans-serif">${n}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(L.latLngBounds(points).pad(0.3), { maxZoom: 16, animate: false });
    };
    fit();
    const ro = new ResizeObserver(() => fit());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, points]);
  return null;
}

/**
 * The farm's pin with the place each farm photo was taken, a line from the pin to each photo, and
 * the circle within which a photo counts as taken at the farm.
 */
export default function PhotoCheckMap({ farm, photos, radiusM }: { farm: { lat: number; lng: number }; photos: PhotoPoint[]; radiusM: number }) {
  const points: [number, number][] = [[farm.lat, farm.lng], ...photos.map((p) => [p.lat, p.lng] as [number, number])];
  return (
    <MapContainer center={[farm.lat, farm.lng]} zoom={14} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        attribution="Imagery &copy; Esri, Maxar, Earthstar Geographics"
        maxZoom={18}
      />
      <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}" maxZoom={18} />
      <Fit points={points} />
      <Circle center={[farm.lat, farm.lng]} radius={radiusM} pathOptions={{ color: '#fff', weight: 2, dashArray: '6 6', fillColor: '#2F6B3B', fillOpacity: 0.12 }} />
      {photos.map((p) => (
        <Polyline key={`l${p.n}`} positions={[[farm.lat, farm.lng], [p.lat, p.lng]]} pathOptions={{ color: p.away ? '#B3261E' : '#fff', weight: 2, opacity: 0.9, dashArray: '4 4' }} />
      ))}
      <Marker position={[farm.lat, farm.lng]} icon={farmPinIcon} zIndexOffset={-1000}>
        <Tooltip direction="top" offset={[0, -40]}>
          Farm pin (where the farmer says the farm is)
        </Tooltip>
      </Marker>
      {photos.map((p) => (
        <Marker key={p.n} position={[p.lat, p.lng]} icon={photoIcon(p.n, p.away)} zIndexOffset={1000}>
          <Tooltip direction="top" offset={[0, -12]}>
            Photo {p.n}: {p.label}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
