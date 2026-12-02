'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { Navigation, Phone, Radio } from 'lucide-react';
import { Skeleton } from '@/components/ui/states';
import { useFetch } from '@/hooks/useFetch';
import { formatKm } from '@/lib/labels';
import { orderService } from '@/services/order.service';
import { VEHICLE_LABEL } from '@/features/delivery/labels';
import type { Vehicle } from '@/types';

const TrackingMap = dynamic(() => import('@/components/map/TrackingMap'), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

const ago = (iso?: string) => {
  if (!iso) return '';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
};

/** Where the customer's delivery is right now, on a map, refreshed every 10 seconds. */
export function LiveTracking({ orderId, groupId }: { orderId: string; groupId: string }) {
  const { data: t } = useFetch(['orders', 'tracking', orderId, groupId], () => orderService.tracking(orderId, groupId), { refetchInterval: 10_000 });
  // Re-render every few seconds so "updated Ns ago" stays true between refreshes.
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(i);
  }, []);

  if (!t || !t.available || !t.courier) return null;
  const toFarm = t.stage === 'to_farm';
  const who = t.courier.by === 'partner' ? `${t.courier.name}${t.courier.vehicle ? ` (${VEHICLE_LABEL[t.courier.vehicle as Vehicle] ?? t.courier.vehicle})` : ''}` : `${t.courier.name} (the farmer)`;

  let line: string;
  if (!t.location) line = t.courier.by === 'farmer' ? `${t.courier.name} is on the way. Their live location appears here once they share it.` : `${who} has your order. Their location will appear shortly.`;
  else if (toFarm) line = `${who} is going to ${t.farmName} to pick up your order · ${formatKm(t.distanceKm ?? 0)} from the farm`;
  else line = `${who} is ${formatKm(t.distanceKm ?? 0)} away · arriving in about ${t.etaMinutes} min`;

  return (
    <section className="border border-leaf" aria-label="Live tracking">
      <header className="flex flex-wrap items-center justify-between gap-2 bg-sprout px-4 py-3">
        <p className="flex items-start gap-2 text-sm">
          <Radio className={`mt-0.5 h-4 w-4 shrink-0 ${t.live ? 'animate-pulse text-leaf' : 'text-soil-muted'}`} aria-hidden />
          <span>
            <strong>{line}</strong>
            {t.location && t.updatedAt && (
              <span className="block text-xs text-soil-muted">
                {t.live ? `Live · updated ${ago(t.updatedAt)}` : `Last seen ${ago(t.updatedAt)}: their phone has stopped sending its location`}
              </span>
            )}
          </span>
        </p>
        {t.courier.phone && (
          <a href={`tel:+91${t.courier.phone}`} className="inline-flex items-center gap-1.5 border border-leaf bg-white px-3 py-1.5 text-sm font-medium text-leaf hover:bg-sprout">
            <Phone className="h-4 w-4" aria-hidden /> Call
          </a>
        )}
      </header>
      {t.location ? (
        <div className="isolate h-72 sm:h-80">
          <TrackingMap
            courier={{ lng: t.location.lng, lat: t.location.lat }}
            accuracyM={t.location.accuracyM}
            live={Boolean(t.live)}
            home={t.drop}
            farm={t.pickup}
            heading={toFarm ? 'farm' : 'home'}
            courierLabel={t.courier.name.split(' ')[0] ?? 'Courier'}
          />
        </div>
      ) : (
        <p className="flex items-center gap-2 px-4 py-3 text-xs text-soil-muted">
          <Navigation className="h-4 w-4" aria-hidden /> Waiting for their location…
        </p>
      )}
    </section>
  );
}
