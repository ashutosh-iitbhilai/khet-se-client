'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Maximize2, Minimize2, MapPin, Navigation, Store } from 'lucide-react';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { useFetch } from '@/hooks/useFetch';
import { cn, formatINR } from '@/lib/utils';
import { UNIT_LABELS } from '@/lib/labels';
import { marketplaceService, type ListingQuery } from '@/services/marketplace.service';

import { googleDirectionsUrl } from '@/lib/maps';

const SearchMap = dynamic(() => import('@/components/map/SearchMap'), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

/** Distance rings the customer can jump to; only those within the searched radius are shown. */
const RINGS = [2, 5, 10, 20, 30, 50];

/**
 * Map of a product search: the customer, an adjustable circle around them, and every farm that
 * delivers what they searched for. Counts show how many farms are within each distance; the
 * list and the pins stay in step (hover, click).
 */
export function SearchMapPanel({ query, label, startKm }: { query: Omit<ListingQuery, 'page' | 'limit' | 'sort'>; label: string; startKm?: number }) {
  const { data, error, loading, reload } = useFetch(['market', 'listings-map', query], () => marketplaceService.listingsMap(query));
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const router = useRouter();
  const openFarm = (farmerId: string) => router.push(`/farmers/${farmerId}#products`);

  const maxKm = data?.radiusKm ?? 50;
  const rings = useMemo(() => [...new Set(RINGS.filter((r) => r < maxKm).concat(startKm && startKm < maxKm ? [startKm] : [], maxKm))].sort((a, b) => a - b), [maxKm, startKm]);
  const countWithin = (km: number) => data?.farms.filter((f) => f.distanceKm <= km).length ?? 0;

  // Start at the distance the product list searched, so both show the same farms; otherwise at
  // the smallest ring that has a farm.
  useEffect(() => {
    if (!data) return;
    setRadiusKm(startKm && startKm <= maxKm ? startKm : (rings.find((r) => countWithin(r) >= Math.min(5, data.farms.length) && countWithin(r) > 0) ?? maxKm));
    setSelectedId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, startKm]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton className="h-[420px]" />;
  if (!data || radiusKm === null) return null;

  const inside = data.farms.filter((f) => f.distanceKm <= radiusKm);
  const products = inside.reduce((n, f) => n + f.listingCount, 0);
  const nearest = data.farms[0];

  return (
    <section className="border border-line bg-white" aria-label="Farms on the map">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-2xl font-semibold leading-tight">
            {inside.length} {inside.length === 1 ? 'farm' : 'farms'} within {radiusKm} km
          </p>
          <p className="text-sm text-soil-muted">
            {products} {products === 1 ? 'product' : 'products'} {label}
            {nearest ? ` · nearest ${nearest.distanceKm} km away` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Distance">
          {rings.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={radiusKm === r}
              onClick={() => setRadiusKm(r)}
              className={cn('border px-2.5 py-1 text-xs font-medium', radiusKm === r ? 'border-leaf bg-leaf text-white' : 'border-line bg-white hover:border-leaf')}
            >
              {r} km · {countWithin(r)}
            </button>
          ))}
        </div>
      </header>

      <div className="px-4 pt-3">
        <div className="flex items-center justify-between text-xs font-medium text-soil-muted">
          <label htmlFor="map-radius">Circle around you</label>
          <span className="flex items-center gap-3">
            <span className="text-soil">{radiusKm} km</span>
            <button type="button" onClick={() => setBig((b) => !b)} className="inline-flex items-center gap-1 text-leaf hover:underline" aria-pressed={big}>
              {big ? <Minimize2 className="h-3.5 w-3.5" aria-hidden /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden />}
              {big ? 'Smaller map' : 'Bigger map'}
            </button>
          </span>
        </div>
        <input
          id="map-radius"
          type="range"
          min={1}
          max={maxKm}
          step={1}
          value={radiusKm}
          onChange={(e) => setRadiusKm(Number(e.target.value))}
          className="mt-1 w-full accent-[#2F6B3B]"
        />
      </div>

      <div className="grid gap-0 lg:grid-cols-[1fr_320px]">
        <div className={cn('relative z-0', big ? 'h-[75vh]' : 'h-[360px] lg:h-[460px]')}>
          <SearchMap data={data} radiusKm={radiusKm} selectedId={selectedId} hoveredId={hoveredId} onSelect={setSelectedId} onOpen={(f) => openFarm(f.farmer.id)} onHover={setHoveredId} />
        </div>
        <ul className={cn('divide-y divide-line overflow-y-auto border-t border-line lg:border-l lg:border-t-0', big ? 'max-h-[75vh]' : 'max-h-[460px]')}>
          {data.farms.length === 0 && (
            <li className="flex flex-col items-center gap-2 p-6 text-center text-sm text-soil-muted">
              <Store className="h-6 w-6" aria-hidden />
              No farm delivering to you sells this yet.
            </li>
          )}
          {data.farms.map((f) => {
            const within = f.distanceKm <= radiusKm;
            const active = f.id === selectedId || f.id === hoveredId;
            return (
              <li
                key={f.id}
                onMouseEnter={() => setHoveredId(f.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={cn('p-3 text-sm', active && 'bg-sprout', !within && 'opacity-55')}
              >
                <button type="button" onClick={() => setSelectedId(f.id)} className="w-full text-left" aria-label={`Show ${f.name} on the map`}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{f.name}</span>
                    <span className={cn('shrink-0 text-xs font-semibold', within ? 'text-leaf' : 'text-soil-muted')}>{f.distanceKm} km</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-soil-muted">
                    <MapPin className="h-3 w-3" aria-hidden />
                    {[f.village, f.district].filter(Boolean).join(', ') || 'Location on map'} · {f.farmer.name}
                    {f.farmer.organicVerified && ' · organic'}
                  </span>
                  <span className="mt-1 block text-xs">
                    {f.listings
                      .slice(0, 3)
                      .map((l) => `${l.productName} ${formatINR(l.price)}/${UNIT_LABELS[l.unit]}`)
                      .join(' · ')}
                    {f.listingCount > 3 && ` · +${f.listingCount - 3} more`}
                  </span>
                </button>
                <span className="mt-1 flex flex-wrap gap-3 text-xs font-medium">
                  <Link href={`/farmers/${f.farmer.id}#products`} className="text-leaf hover:underline">
                    See products →
                  </Link>
                  <a href={googleDirectionsUrl(data.center, f.location)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#1a73e8] hover:underline">
                    <Navigation className="h-3 w-3" aria-hidden /> Directions
                  </a>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="border-t border-line px-4 py-2 text-xs text-soil-muted">
        Click a pin to open that farmer’s products. Green pins are inside your circle; the number on a pin is how many products that farm has. Only farms that deliver to you are shown.
      </p>
    </section>
  );
}
