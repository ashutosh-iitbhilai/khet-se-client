'use client';

import { Suspense, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Mail, Search } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Pager, Table, Tabs } from '@/features/admin/ui';
import { useFetch } from '@/hooks/useFetch';
import { formatDateTime } from '@/lib/orderLabels';
import { adminService, type EmailLogRow } from '@/services/admin.service';

const STATUS: Record<EmailLogRow['status'], { label: string; tone: BadgeTone }> = {
  sent: { label: 'Accepted', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
  logged: { label: 'Not sent (log only)', tone: 'neutral' },
};

const KIND: Record<string, string> = {
  'login-code': 'Login code',
  'reset-code': 'Password reset code',
  'signup-code': 'Sign-up email confirmation',
  'reset-link': 'Password reset link',
  welcome: 'Welcome',
  test: 'Test',
};
const kindLabel = (k: string) => KIND[k] ?? (k.startsWith('notification:') ? `Notification: ${k.slice(13).replace(/_/g, ' ')}` : k);

type Filter = 'all' | 'sent' | 'failed' | 'logged';

export default function EmailLogPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <EmailLog />
    </Suspense>
  );
}

/** Every email the app tried to send in the last 30 days, and the retry queue. */
function EmailLog() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const status = (params.get('status') as Filter) || 'all';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 1);
  const [text, setText] = useState(q);
  const go = (next: Record<string, string | number>) => {
    const p = new URLSearchParams({ status, q, page: String(page), ...Object.fromEntries(Object.entries(next).map(([k, v]) => [k, String(v)])) });
    for (const [k, v] of [...p]) if (!v || (k === 'status' && v === 'all') || (k === 'page' && v === '1')) p.delete(k);
    router.replace(`${pathname}${p.size ? `?${p}` : ''}`);
  };

  const { data, error, loading, reload } = useFetch(['admin', 'emails', status, q, page], () => adminService.emails({ status: status === 'all' ? undefined : status, q: q || undefined, page }), {
    refetchInterval: 30_000,
  });
  const s = data?.summary;
  const queued = s?.queue.find((c) => c.status === 'pending')?.count ?? 0;
  const gaveUp = s?.queue.find((c) => c.status === 'failed')?.count ?? 0;

  return (
    <>
      <PageHeader
        title="Email log"
        description="Every email Khet Se tried to send (last 30 days). “Accepted” means the email provider took it; if it still didn’t arrive, look up its id in the provider’s dashboard."
      />

      {s && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Accepted, last 24 h" value={s.last24h.sent ?? 0} />
          <Stat label="Failed, last 24 h" value={s.last24h.failed ?? 0} danger={(s.last24h.failed ?? 0) > 0} />
          <Stat label="Waiting to retry" value={queued} />
          <Stat label="Gave up after retries" value={gaveUp} danger={gaveUp > 0} />
        </div>
      )}

      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: text.trim(), page: 1 });
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Email address or kind" aria-label="Search emails" className="max-w-sm" />
        <Button type="submit">
          <Search /> Search
        </Button>
      </form>
      <div className="mb-5">
        <Tabs
          label="Status"
          value={status}
          onChange={(v) => go({ status: v, page: 1 })}
          options={[
            { value: 'all', label: 'All' },
            { value: 'sent', label: 'Accepted' },
            { value: 'failed', label: 'Failed' },
            { value: 'logged', label: 'Log only' },
          ]}
        />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-80" />
      ) : !data?.items.length ? (
        <EmptyState icon={Mail} title="No emails yet" description="Login codes, password resets, welcome emails and notifications appear here." />
      ) : (
        <>
          <Table head={['When', 'Kind', 'To', 'Subject', 'Status', 'Provider id / error']}>
            {data.items.map((m) => (
              <tr key={m.id} className="align-top">
                <td className="whitespace-nowrap px-4 py-3">{formatDateTime(m.at)}</td>
                <td className="px-4 py-3">{kindLabel(m.kind)}</td>
                <td className="px-4 py-3 [overflow-wrap:anywhere]">{m.to}</td>
                <td className="px-4 py-3">{m.subject}</td>
                <td className="px-4 py-3">
                  <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
                </td>
                <td className="max-w-xs px-4 py-3 text-xs [overflow-wrap:anywhere]">
                  {m.error ? <span className="text-danger">{m.error}</span> : <span className="font-mono text-soil-muted">{m.providerId ?? '—'}</span>}
                </td>
              </tr>
            ))}
          </Table>
          <Pager page={page} totalPages={data.meta.totalPages} onChange={(p) => go({ page: p })} />
        </>
      )}

      {!!s?.queueFailures.length && (
        <section className="mt-8">
          <h2 className="mb-3 font-sans text-base font-semibold">Gave up after retries</h2>
          <Table head={['When', 'Kind', 'To', 'Tries', 'Last error']}>
            {s.queueFailures.map((f) => (
              <tr key={f.id}>
                <td className="whitespace-nowrap px-4 py-3">{formatDateTime(f.at)}</td>
                <td className="px-4 py-3">{kindLabel(f.template)}</td>
                <td className="px-4 py-3">{f.to}</td>
                <td className="px-4 py-3">{f.attempts}</td>
                <td className="px-4 py-3 text-xs text-danger [overflow-wrap:anywhere]">{f.error}</td>
              </tr>
            ))}
          </Table>
        </section>
      )}
    </>
  );
}

function Stat({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="border border-line bg-white p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-soil-muted">{label}</p>
      <p className={`mt-2 font-display text-3xl font-semibold ${danger ? 'text-danger' : ''}`}>{value}</p>
    </div>
  );
}
