'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { useFetch } from '@/hooks/useFetch';
import { notificationService, type AppNotification } from '@/services/notification.service';
import { cn } from '@/lib/utils';

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

/** The signed-in user's inbox: newest first, unread highlighted, opens the linked page. */
export function NotificationList() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useFetch(['notifications', 'list', page, unreadOnly], () => notificationService.list(page, unreadOnly), { refetchInterval: 30_000 });
  const [busy, setBusy] = useState(false);

  const open = async (n: AppNotification) => {
    if (!n.readAt) await notificationService.markRead(n.id).catch(() => undefined);
    if (n.link) router.push(n.link);
    else void list.reload();
  };
  const readAll = async () => {
    setBusy(true);
    try {
      await notificationService.markAllRead();
    } finally {
      setBusy(false);
    }
  };

  const items = list.data?.items ?? [];
  const meta = list.data?.meta as { totalPages: number; unread?: number } | undefined;
  const unread = meta?.unread ?? 0;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1" role="tablist" aria-label="Filter">
          {[
            { label: 'All', value: false },
            { label: `Unread${unread ? ` (${unread})` : ''}`, value: true },
          ].map((t) => (
            <button
              key={t.label}
              type="button"
              role="tab"
              aria-selected={unreadOnly === t.value}
              onClick={() => {
                setUnreadOnly(t.value);
                setPage(1);
              }}
              className={cn('border px-3 py-1.5 text-sm', unreadOnly === t.value ? 'border-leaf bg-leaf text-white' : 'border-line bg-white text-soil')}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={readAll} loading={busy} disabled={!unread}>
          <CheckCheck className="h-4 w-4" /> Mark all as read
        </Button>
      </div>

      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Bell} title={unreadOnly ? 'Nothing unread' : 'No notifications yet'} description="Order updates and messages about your account will appear here." />
      ) : (
        <ul className="divide-y divide-line border border-line bg-white">
          {items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => open(n)}
                className={cn('flex w-full gap-3 px-4 py-4 text-left hover:bg-cream', !n.readAt && 'bg-sprout/40')}
              >
                <span className={cn('mt-1.5 h-2 w-2 shrink-0', n.readAt ? 'bg-transparent' : 'bg-leaf')} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className={cn('text-sm', n.readAt ? 'font-medium' : 'font-semibold')}>{n.title}</span>
                    <span className="shrink-0 text-xs text-soil-muted">{when(n.createdAt)}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-soil-muted">{n.body}</span>
                  {!n.readAt && <span className="sr-only">Unread</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Newer
          </Button>
          <span className="text-soil-muted">
            Page {page} of {meta.totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>
            Older
          </Button>
        </div>
      )}
    </div>
  );
}
