'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Banknote, CheckCircle2, History, Inbox, ListChecks, MapPinned, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/states';
import { PageHeader } from '@/components/layout/DashboardShell';
import { JobList } from '@/features/delivery/JobList';
import { useFetch } from '@/hooks/useFetch';
import { cn, formatINR } from '@/lib/utils';
import { deliveryService } from '@/services/delivery.service';

const TABS = [
  { key: 'open', label: 'Open' },
  { key: 'active', label: 'In progress' },
  { key: 'mine', label: 'Mine' },
  { key: 'done', label: 'Done' },
] as const;
type Tab = (typeof TABS)[number]['key'];

/**
 * Khet Se's own deliveries. Farmers hand an order's delivery to Khet Se; any admin takes it,
 * picks it up at the farm, collects the cash and confirms with the customer's 4-digit code.
 */
function DeliveriesView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = (TABS.find((t) => t.key === params.get('tab'))?.key ?? 'open') as Tab;
  const setTab = (t: Tab) => router.replace(`${pathname}?tab=${t}`, { scroll: false });
  const { data: o } = useFetch(['delivery', 'overview'], () => deliveryService.overview(), { refetchInterval: 30_000 });

  const counts: Partial<Record<Tab, number>> = o ? { open: o.openJobs, active: o.activeJobs, mine: o.myActiveJobs } : {};

  return (
    <>
      <PageHeader
        title="Deliveries"
        description="Orders farmers handed to Khet Se. They are offered to the nearest delivery partners first; take one yourself when nobody is around."
        action={
          <Button asChild variant="outline">
            <Link href="/admin/deliveries/courier">
              <MapPinned /> My base & vehicle
            </Link>
          </Button>
        }
      />

      {o ? (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={Inbox} label="Open" value={String(o.openJobs ?? 0)} hint={`Offered to partners nearby · ${o.partnersOnline ?? 0} partners online now`} />
          <Stat icon={Truck} label="In progress" value={String(o.activeJobs ?? 0)} hint={`${o.myActiveJobs} with you`} />
          <Stat icon={CheckCircle2} label="Delivered today" value={String(o.today?.jobs ?? 0)} hint={`${o.today?.km ?? 0} km farm to customer`} />
          <Stat icon={Banknote} label="Cash collected today" value={formatINR(o.today?.cash ?? 0)} hint={`${formatINR(o.today?.myCash ?? 0)} by you, to count in`} />
        </div>
      ) : (
        <Skeleton className="mb-6 h-28" />
      )}

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Deliveries">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm',
              tab === t.key ? 'border-leaf font-semibold text-leaf-dark' : 'border-transparent text-soil-muted hover:text-soil',
            )}
          >
            {t.label}
            {counts[t.key] ? <span className="ml-1.5 bg-sand px-1.5 text-xs">{counts[t.key]}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'open' && (
        <JobList
          source="board"
          onAccepted={() => setTab('mine')}
          empty={{ icon: Inbox, title: 'No open deliveries', description: 'When a farmer asks Khet Se to deliver an order, it appears here and every admin is notified.' }}
        />
      )}
      {tab === 'active' && (
        <JobList source="active" empty={{ icon: ListChecks, title: 'Nothing in progress', description: 'Deliveries the team has taken appear here until they are delivered.' }} />
      )}
      {tab === 'mine' && (
        <JobList source="active" onlyMine empty={{ icon: ListChecks, title: 'You have no deliveries in progress', description: 'Take one from the Open tab.' }} />
      )}
      {tab === 'done' && <JobList source="history" empty={{ icon: History, title: 'No finished deliveries yet', description: 'Delivered and cancelled Khet Se deliveries are listed here.' }} />}
    </>
  );
}

export default function DeliveriesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <DeliveriesView />
    </Suspense>
  );
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Truck; label: string; value: string; hint: string }) {
  return (
    <div className="border border-line bg-white p-5">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-soil-muted">
        <Icon className="h-4 w-4 text-leaf" aria-hidden /> {label}
      </p>
      <p className="mt-2 font-display text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-soil-muted">{hint}</p>
    </div>
  );
}
