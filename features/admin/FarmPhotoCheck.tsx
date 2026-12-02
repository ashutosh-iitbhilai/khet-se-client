'use client';

import dynamic from 'next/dynamic';
import { CircleAlert, MapPin, MapPinOff } from 'lucide-react';
import { SafeImage } from '@/components/ui/safe-image';
import { Skeleton } from '@/components/ui/states';
import { googleMapsUrl } from '@/lib/maps';
import type { FarmPhotoCheck as Check } from '@/services/admin.service';

const PhotoCheckMap = dynamic(() => import('@/components/map/PhotoCheckMap'), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

/** A photo within this distance of the pin counts as taken at the farm (server: PHOTO_GEO_MAX_M). */
const AT_FARM_M = 1000;

const dist = (m: number) => (m >= 1000 ? `${Number((m / 1000).toFixed(1))} km` : `${m} m`);
const SOURCE = { photo: 'GPS in the photo', device: 'phone location when taken in the app' } as const;

/**
 * For the reviewer: each farm photo with where it was taken, and a satellite map with the farm pin
 * and those places, to cross-check that the farm is where the farmer says it is.
 */
export function FarmPhotoCheck({ name, images, checks, location }: { name: string; images: string[]; checks: Check[]; location?: { lat: number; lng: number } }) {
  const byUrl = new Map(checks.map((c) => [c.url, c]));
  const located = images
    .map((url, i) => ({ url, n: i + 1, c: byUrl.get(url) }))
    .filter((p): p is { url: string; n: number; c: Check & { lat: number; lng: number } } => p.c?.lat !== undefined && p.c.lng !== undefined);
  const away = located.filter((p) => p.c.status === 'away').length;

  return (
    <div className="mt-3 space-y-3">
      <p className="text-xs">
        {located.length === 0 ? (
          <span className="text-turmeric">No photo has a location, so the farm pin can’t be cross-checked from photos.</span>
        ) : away ? (
          <span className="font-semibold text-danger">
            {away} of {images.length} {images.length === 1 ? 'photo was' : 'photos were'} taken more than {dist(AT_FARM_M)} from the farm pin. Check before verifying.
          </span>
        ) : (
          <span className="text-leaf">
            {located.length} of {images.length} {images.length === 1 ? 'photo was' : 'photos were'} taken within {dist(AT_FARM_M)} of the farm pin.
          </span>
        )}
      </p>

      <div className="grid gap-3 lg:grid-cols-[1fr_280px]">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((src, i) => {
            const c = byUrl.get(src);
            return (
              <li key={src} className="border border-line">
                <a href={src} target="_blank" rel="noopener noreferrer" className="relative block h-24 overflow-hidden bg-sand" aria-label={`Open photo ${i + 1} of ${name}`}>
                  <SafeImage src={src} alt={`${name}, photo ${i + 1}`} fill sizes="200px" />
                  <span className="absolute left-1 top-1 bg-soil/80 px-1.5 text-[11px] font-semibold text-white">{i + 1}</span>
                </a>
                <div className="space-y-0.5 p-2 text-[11px] leading-snug">
                  {!c || c.lat === undefined ? (
                    <p className="flex items-center gap-1 text-soil-muted">
                      <MapPinOff className="h-3 w-3 shrink-0" aria-hidden /> No location
                    </p>
                  ) : (
                    <>
                      <p className={`flex items-center gap-1 font-semibold ${c.status === 'away' ? 'text-danger' : 'text-leaf'}`}>
                        {c.status === 'away' ? <CircleAlert className="h-3 w-3 shrink-0" aria-hidden /> : <MapPin className="h-3 w-3 shrink-0" aria-hidden />}
                        {c.distanceM !== undefined ? `${dist(c.distanceM)} from pin` : 'Location found'}
                      </p>
                      <p className="text-soil-muted">{c.source ? SOURCE[c.source] : ''}</p>
                      <p className="font-mono text-soil-muted">
                        {c.lat.toFixed(5)}, {c.lng!.toFixed(5)}
                      </p>
                      {c.takenAt && <p className="text-soil-muted">Taken {new Date(c.takenAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
                      <a href={googleMapsUrl({ lat: c.lat, lng: c.lng! })} target="_blank" rel="noopener noreferrer" className="font-medium text-leaf hover:underline">
                        Open in Maps
                      </a>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {location && located.length > 0 && (
          <div>
            <div className="isolate h-56 border border-line lg:h-full lg:min-h-56">
              <PhotoCheckMap
                farm={location}
                radiusM={AT_FARM_M}
                photos={located.map((p) => ({
                  n: p.n,
                  lat: p.c.lat,
                  lng: p.c.lng,
                  away: p.c.status === 'away',
                  label: p.c.distanceM !== undefined ? `${dist(p.c.distanceM)} from the pin` : 'location',
                }))}
              />
            </div>
            <p className="mt-1 text-[11px] text-soil-muted">Pin = farm location given by the farmer. Numbers = where each photo was taken. Shaded circle = {dist(AT_FARM_M)}.</p>
          </div>
        )}
      </div>
    </div>
  );
}
