'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Banknote, Check, Clock, MapPin, Package, Store, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { formatKm } from '@/lib/labels';
import { formatINR } from '@/lib/utils';
import { deliveryService } from '@/services/delivery.service';
import type { DeliveryJob, DeliveryOffers } from '@/types';

type Offer = DeliveryOffers['open'][number];

const ago = (iso?: string) => {
  if (!iso) return '';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.floor(s / 60)} min ago`;
};

/**
 * A delivery offered to this partner: accept (first one wins) or skip. If someone else takes it
 * first, the card says so instead of failing silently.
 */
export function OfferCard({ offer, onAccepted, onGone }: { offer: Offer; onAccepted: (job: DeliveryJob) => void; onGone: () => void }) {
  const [busy, setBusy] = useState<'accept' | 'skip' | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);

  const accept = async () => {
    setBusy('accept');
    try {
      onAccepted((await deliveryService.accept(offer.id)).job);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : '';
      setOutcome(code === 'TAKEN' ? 'Another partner took this delivery first.' : code === 'WITHDRAWN' ? 'This delivery was withdrawn.' : (err as Error).message);
      if (code === 'TAKEN' || code === 'WITHDRAWN') setTimeout(onGone, 2500);
    } finally {
      setBusy(null);
    }
  };
  const skip = async () => {
    setBusy('skip');
    try {
      await deliveryService.skip(offer.id);
      onGone();
    } catch (err) {
      setOutcome((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className={`border bg-white ${outcome ? 'border-line opacity-70' : 'border-leaf'}`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-sprout/60 px-4 py-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-leaf-dark">New delivery · {ago(offer.offeredAt)}</p>
          <p className="mt-0.5 font-display text-3xl font-semibold">{formatINR(offer.payout)}</p>
          <p className="text-xs text-soil-muted">you earn</p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {offer.pickupDistanceKm !== undefined && (
            <Badge tone="green">
              <MapPin className="h-3 w-3" aria-hidden /> {formatKm(offer.pickupDistanceKm)} to pickup
            </Badge>
          )}
          {offer.codAmount > 0 && (
            <Badge tone="amber">
              <Banknote className="h-3 w-3" aria-hidden /> Collect {formatINR(offer.codAmount)} cash
            </Badge>
          )}
        </div>
      </header>

      <div className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-soil-muted">
            <Store className="h-3.5 w-3.5 text-leaf" aria-hidden /> Pick up
          </p>
          <p className="font-semibold">{offer.pickup.farmName}</p>
          <p className="text-soil-muted">{offer.pickup.area}</p>
        </div>
        <ArrowRight className="hidden h-5 w-5 text-soil-muted sm:block" aria-hidden />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-soil-muted">Deliver to</p>
          <p className="font-semibold">{offer.drop.area || 'Customer'}</p>
          <p className="flex items-center gap-1 text-soil-muted">
            <Package className="h-3.5 w-3.5" aria-hidden /> {offer.itemCount} {offer.itemCount === 1 ? 'item' : 'items'} · {formatKm(offer.tripKm)} trip
          </p>
        </div>
      </div>

      <footer className="border-t border-line px-4 py-3">
        {outcome ? (
          <p className="flex items-center gap-2 text-sm font-medium text-soil-muted">
            <Clock className="h-4 w-4" aria-hidden /> {outcome}
          </p>
        ) : (
          <div className="grid grid-cols-[1fr_2fr] gap-2">
            <Button variant="outline" size="lg" loading={busy === 'skip'} disabled={!!busy} onClick={skip}>
              <X /> Skip
            </Button>
            <Button size="lg" loading={busy === 'accept'} disabled={!!busy} onClick={accept}>
              <Check /> Accept
            </Button>
          </div>
        )}
      </footer>
    </article>
  );
}

/** An offer that went away: someone else took it, or the farmer withdrew it. */
export function GoneOfferCard({ offer, onDismiss }: { offer: DeliveryOffers['gone'][number]; onDismiss: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border border-dashed border-line bg-cream px-4 py-3 text-sm text-soil-muted">
      <span>
        <strong className="text-soil">{offer.outcome === 'taken' ? 'Taken by another partner' : 'Withdrawn'}</strong> · {offer.pickup.farmName} → {offer.drop.area || 'customer'} ·{' '}
        {formatINR(offer.payout)}
      </span>
      <button type="button" onClick={onDismiss} className="shrink-0 text-xs font-medium hover:text-soil" aria-label="Hide">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
