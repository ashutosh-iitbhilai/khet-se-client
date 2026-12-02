'use client';

import { useEffect, useRef, useState } from 'react';
import { MapPin, Radio, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLiveShare } from '@/features/delivery/useLiveShare';
import { orderService } from '@/services/order.service';

/**
 * A farmer delivering an order themself shares their phone's location, so the customer can follow
 * them on a map. Starts by itself when `autoStart` (they just set off); stops when the page closes
 * or the order is delivered.
 */
export function ShareLiveLocation({ orderId, groupId, autoStart = false }: { orderId: string; groupId: string; autoStart?: boolean }) {
  const live = useLiveShare((fix) => orderService.shareLocation(orderId, groupId, fix));
  const started = useRef(false);
  const [, tick] = useState(0);
  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      live.start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);
  useEffect(() => {
    const i = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(i);
  }, []);

  return (
    <div className={`flex flex-col gap-3 border p-3 text-sm sm:flex-row sm:items-center sm:justify-between ${live.sharing ? 'border-leaf bg-sprout' : 'border-line bg-cream'}`}>
      <div className="flex items-start gap-2">
        <Radio className={`mt-0.5 h-4 w-4 shrink-0 ${live.sharing ? 'animate-pulse text-leaf' : 'text-soil-muted'}`} aria-hidden />
        <div>
          <p className="font-semibold">{live.sharing ? 'The customer can see where you are' : 'Share your live location with the customer'}</p>
          <p className="text-xs text-soil-muted">
            {live.sharing
              ? live.lastSent
                ? `Sent ${Math.max(0, Math.round((Date.now() - live.lastSent) / 1000))}s ago. Keep this page open until you hand it over.`
                : 'Getting your location…'
              : 'They see you on a map until the order is delivered.'}
          </p>
          {live.error && <p className="mt-1 text-xs text-danger">{live.error}</p>}
        </div>
      </div>
      {live.sharing ? (
        <Button size="sm" variant="outline" onClick={live.stop}>
          <Square /> Stop sharing
        </Button>
      ) : (
        <Button size="sm" onClick={live.start}>
          <MapPin /> Share live location
        </Button>
      )}
    </div>
  );
}
