'use client';

import { useEffect, useRef, useState } from 'react';
import { Banknote, Bike, CheckCircle2, Hourglass, IndianRupee, Loader2, MapPin, Power, Radio } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { PageHeader } from '@/components/layout/DashboardShell';
import { JobCard } from '@/features/delivery/JobCard';
import { GoneOfferCard, OfferCard } from '@/features/delivery/OfferCard';
import { useLocationPermission, usePresence } from '@/features/delivery/usePresence';
import { LocationHelp } from '@/features/delivery/LocationHelp';
import { useFetch } from '@/hooks/useFetch';
import { cn, formatINR } from '@/lib/utils';
import { deliveryService } from '@/services/delivery.service';
import type { PartnerProfile } from '@/types';

/** The delivery partner's home: go online, answer offers, carry out deliveries. */
export default function DeliveryHome() {
  const overview = useFetch(['delivery', 'overview'], () => deliveryService.overview(), { refetchInterval: 30_000 });
  const [profile, setProfile] = useState<PartnerProfile | undefined>(undefined);
  useEffect(() => {
    if (overview.data) setProfile(overview.data.profile);
  }, [overview.data]);
  const presence = usePresence(profile, setProfile);
  const online = presence.online;
  const permission = useLocationPermission();

  // Offers come fast while online (first to accept wins), slowly otherwise.
  const offers = useFetch(['delivery', 'offers'], () => deliveryService.offers(), { refetchInterval: online ? 5_000 : 30_000 });
  const active = useFetch(['delivery', 'jobs', 'active'], () => deliveryService.mine('active', 1, true), { refetchInterval: 15_000 });
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [justTaken, setJustTaken] = useState<string | null>(null);

  // A new offer: buzz the phone.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!offers.data) return;
    const ids = offers.data.open.map((o) => o.id);
    // The first load only remembers what is there; later arrivals buzz.
    if (seen.current && ids.some((id) => !seen.current!.has(id))) navigator.vibrate?.([200, 100, 200]);
    seen.current = new Set([...(seen.current ?? []), ...ids]);
  }, [offers.data]);

  if (overview.error) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  if (overview.loading && !overview.data) return <Skeleton className="h-96" />;
  const o = overview.data!;
  const p = profile ?? o.profile;

  const refresh = () => {
    offers.reload();
    active.reload();
    overview.reload();
  };

  return (
    <>
      <PageHeader title="Deliveries" description="Go online to get delivery offers near you. The first partner to accept gets the delivery." />

      {!p.approved && (
        <div className="mb-6">
          <Alert>
            <strong>Waiting for approval.</strong> The Khet Se team checks new delivery partners before sending them orders. You can go online to test, but offers start once
            you are approved.
          </Alert>
        </div>
      )}

      <section className={cn('mb-6 flex flex-col gap-4 border p-5 sm:flex-row sm:items-center sm:justify-between', online ? 'border-leaf bg-sprout' : 'border-line bg-white')}>
        <div className="flex items-start gap-3">
          <span className={cn('mt-1 flex h-10 w-10 items-center justify-center', online ? 'bg-leaf text-white' : 'bg-sand text-soil-muted')}>
            {online ? <Radio className="h-5 w-5" aria-hidden /> : <Power className="h-5 w-5" aria-hidden />}
          </span>
          <div>
            <p className="text-lg font-semibold">{online ? 'You are online' : 'You are offline'}</p>
            <p className="text-sm text-soil-muted">
              {online
                ? presence.lastSent
                  ? `Location shared ${Math.max(0, Math.round((Date.now() - presence.lastSent.at) / 1000))}s ago${presence.lastSent.accuracyM ? ` (±${presence.lastSent.accuracyM} m)` : ''}. Keep this page open.`
                  : 'Sharing your location…'
                : 'Go online to share your location and get offers.'}
            </p>
            {presence.error && <p className="mt-1 text-sm text-danger">{presence.error}</p>}
          </div>
        </div>
        <Button size="lg" variant={online ? 'outline' : 'primary'} loading={presence.busy} onClick={online ? presence.goOffline : presence.goOnline} className="sm:min-w-40">
          {online ? 'Go offline' : (
            <>
              <MapPin /> Go online
            </>
          )}
        </Button>
      </section>

      {!online && permission !== 'granted' && (
        <div className="-mt-3 mb-6">
          <LocationHelp permission={permission} onAllow={presence.goOnline} busy={presence.busy} />
        </div>
      )}

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={CheckCircle2} label="Delivered today" value={String(o.myToday.jobs)} hint={`${o.myToday.km} km`} />
        <Stat icon={IndianRupee} label="Earned today" value={formatINR(o.myToday.earned)} />
        <Stat icon={Banknote} label="Cash to hand in" value={formatINR(o.myToday.cash)} hint="Collected on delivery today" />
        <Stat icon={Bike} label="In progress" value={String(o.myActiveJobs)} hint={`Up to ${p.maxActiveJobs ?? 3} at a time`} />
      </div>

      <section className="mb-10">
        <h2 className="mb-3 flex items-center gap-2 font-sans text-base font-semibold">
          New offers {online && <Loader2 className="h-4 w-4 animate-spin text-leaf" aria-label="Checking for offers" />}
        </h2>
        {justTaken && (
          <div className="mb-3">
            <Alert tone="success">Delivery {justTaken} is yours. It is in your deliveries below.</Alert>
          </div>
        )}
        {offers.error ? (
          <ErrorState error={offers.error} onRetry={offers.reload} />
        ) : !offers.data ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="space-y-3">
            {offers.data.open.length === 0 && (
              <EmptyState
                icon={Hourglass}
                title={online ? 'No offers right now' : 'Offline'}
                description={online ? 'When a farmer near you needs a delivery, it appears here. Keep this page open.' : 'Go online to get offers.'}
              />
            )}
            {offers.data.open.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                onAccepted={(job) => {
                  setJustTaken(job.orderNumber);
                  refresh();
                }}
                onGone={refresh}
              />
            ))}
            {offers.data.gone
              .filter((g) => !dismissed.has(g.id))
              .map((g) => (
                <GoneOfferCard key={g.id} offer={g} onDismiss={() => setDismissed((s) => new Set(s).add(g.id))} />
              ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-sans text-base font-semibold">Your deliveries</h2>
        {active.error ? (
          <ErrorState error={active.error} onRetry={active.reload} />
        ) : !active.data ? (
          <Skeleton className="h-40" />
        ) : active.data.items.length === 0 ? (
          <p className="border border-line bg-white p-5 text-sm text-soil-muted">Nothing in progress. Accept an offer to start.</p>
        ) : (
          <div className="space-y-4">
            {active.data.items.map((job) => (
              <JobCard key={job.id} job={job} mode="active" partner onChanged={refresh} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Bike; label: string; value: string; hint?: string }) {
  return (
    <div className="border border-line bg-white p-4">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-soil-muted">
        <Icon className="h-4 w-4 text-leaf" aria-hidden /> {label}
      </p>
      <p className="mt-1.5 font-display text-2xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-soil-muted">{hint}</p>}
    </div>
  );
}
