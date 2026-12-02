'use client';

import { useState } from 'react';
import { History } from 'lucide-react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Pager } from '@/features/admin/ui';
import { JobCard } from '@/features/delivery/JobCard';
import { useFetch } from '@/hooks/useFetch';
import { formatINR } from '@/lib/utils';
import { deliveryService } from '@/services/delivery.service';

/** Finished deliveries, with what each one earned. */
export default function DeliveryHistoryPage() {
  const [page, setPage] = useState(1);
  const overview = useFetch(['delivery', 'overview'], () => deliveryService.overview());
  const { data, error, loading, reload } = useFetch(['delivery', 'jobs', 'completed', page], () => deliveryService.mine('completed', page, true));
  const earnedOnPage = data?.items.filter((j) => j.status === 'delivered').reduce((s, j) => s + j.payout, 0) ?? 0;

  return (
    <>
      <PageHeader title="History & earnings" description="Your finished deliveries and what you earned." />
      {overview.data && (
        <p className="mb-5 border border-line bg-white p-4 text-sm">
          Today: <strong>{overview.data.myToday.jobs}</strong> delivered · earned <strong>{formatINR(overview.data.myToday.earned)}</strong> · cash to hand in{' '}
          <strong>{formatINR(overview.data.myToday.cash)}</strong>
        </p>
      )}
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-80" />
      ) : !data?.items.length ? (
        <EmptyState icon={History} title="No deliveries yet" description="Deliveries you finish appear here." />
      ) : (
        <>
          <p className="mb-3 text-xs text-soil-muted">Earned on this page: {formatINR(earnedOnPage)}</p>
          <div className="space-y-4">
            {data.items.map((job) => (
              <JobCard key={job.id} job={job} mode="history" partner onChanged={reload} />
            ))}
          </div>
          <Pager page={page} totalPages={data.meta.totalPages} onChange={setPage} />
        </>
      )}
    </>
  );
}
