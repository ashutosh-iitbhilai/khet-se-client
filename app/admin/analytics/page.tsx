'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Activity, Clock, MapPinned, ShoppingBag, Timer, UserPlus, Users, Warehouse } from 'lucide-react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { PageHeader } from '@/components/layout/DashboardShell';
import { StatTile, Table, Tabs } from '@/features/admin/ui';
import { useFetch } from '@/hooks/useFetch';
import { googleMapsUrl } from '@/lib/maps';
import { cn, formatINR } from '@/lib/utils';
import { adminService, type AdminAnalytics } from '@/services/admin.service';

const DemandMap = dynamic(() => import('@/components/map/DemandMap'), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

type Range = '7' | '30' | '90' | '365';
const RANGES: { value: Range; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
];

const pct = (x: number) => `${Math.round(x * 100)}%`;
const n = (x: number) => x.toLocaleString('en-IN');
const shortDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const hrs = (h: number | null) => (h === null ? '—' : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h} h` : `${Math.round(h / 24)} days`);

/** Where customers buy (for warehouse planning), how many use the app, and the order workload. */
export default function AnalyticsPage() {
  const [range, setRange] = useState<Range>('90');
  const { data, error, loading, reload } = useFetch(['admin', 'analytics', range], () => adminService.analytics(Number(range)), { refetchInterval: 120_000 });

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Where customers order from, suggested warehouse locations, how many people use Khet Se, and the order workload. Cancelled orders are left out."
      />
      <div className="mb-6">
        <Tabs label="Period" value={range} onChange={setRange} options={RANGES} />
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <Skeleton className="h-[36rem]" /> : data && <Report d={data} />}
    </>
  );
}

function Report({ d }: { d: AdminAnalytics }) {
  const a = d.customers.active;
  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 font-sans text-base font-semibold">People using the app</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile icon={Users} label="Customers" value={n(d.customers.total)} hint={`${n(d.customers.newInRange)} joined in this period`} />
          <StatTile icon={Activity} label="Active customers, 7 days" value={n(a.week.customers)} hint={`${n(a.day.customers)} today · ${n(a.month.customers)} in 30 days`} />
          <StatTile icon={ShoppingBag} label="Customers who ordered" value={n(d.customers.ordering)} hint={`${n(d.customers.repeat)} ordered more than once`} />
          <StatTile icon={UserPlus} label="Active farmers, 7 days" value={n(a.week.farmers)} hint={`${n(a.day.farmers)} today · ${n(a.month.farmers)} in 30 days`} />
        </div>
        <p className="mt-2 text-xs text-soil-muted">Active = opened the app while signed in.</p>
      </section>

      {d.orders.count === 0 ? (
        <EmptyState icon={MapPinned} title="No orders in this period" description="Pick a longer period, or come back once customers have ordered." />
      ) : (
        <>
          <Demand d={d} />
          <Areas d={d} />
          <Trend d={d} />
        </>
      )}
      <Workload d={d} />
    </div>
  );
}

function Demand({ d }: { d: AdminAnalytics }) {
  const options = d.warehouses.options;
  const [count, setCount] = useState(String(Math.min(2, options.length)));
  const [active, setActive] = useState<number | null>(null);
  const option = options.find((o) => String(o.count) === count) ?? options[0]!;

  return (
    <section>
      <h2 className="font-sans text-base font-semibold">Where customers order from</h2>
      <p className="mb-3 mt-1 text-sm text-soil-muted">
        {n(d.orders.count)} orders worth {formatINR(d.orders.value)} ({d.orders.perDay} a day, {formatINR(d.orders.average)} on average). Each green circle is about 1 km
        of delivery addresses; bigger means more orders. Hover for details.
      </p>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {/* isolate: Leaflet's own z-indexes stay inside the box, under the sticky header. */}
        <div className="isolate h-[24rem] border border-line sm:h-[28rem]">
          <DemandMap cells={d.cells} spots={option.spots} coverKm={d.warehouses.coverKm} activeSpot={active} onSpot={setActive} />
        </div>

        <div className="border border-line bg-white p-5">
          <p className="flex items-center gap-2 font-semibold">
            <Warehouse className="h-4 w-4 text-leaf" aria-hidden /> Suggested warehouse locations
          </p>
          <p className="mt-1 text-xs text-soil-muted">Placed where they are closest to the most orders. Choose how many:</p>
          <div className="mt-3">
            <Tabs label="Number of warehouses" value={count} onChange={setCount} options={options.map((o) => ({ value: String(o.count), label: String(o.count) }))} />
          </div>
          <p className="mt-3 text-sm">
            With {option.count} {option.count === 1 ? 'warehouse' : 'warehouses'}, <strong>{pct(option.withinCoverKm)}</strong> of orders are within {d.warehouses.coverKm} km;
            on average a delivery is <strong>{option.avgKm} km</strong> away.
          </p>
          <ol className="mt-4 space-y-3">
            {option.spots.map((s, i) => (
              <li
                key={i}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                className={cn('border p-3 text-sm', active === i ? 'border-soil' : 'border-line')}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    W{i + 1} · near {s.area}
                  </p>
                  <a href={googleMapsUrl(s)} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-medium text-leaf hover:underline">
                    Open in Maps
                  </a>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-soil-muted">Orders served</dt>
                  <dd>
                    {n(s.orders)} ({pct(s.share)}) · {s.ordersPerDay}/day
                  </dd>
                  <dt className="text-soil-muted">Average distance</dt>
                  <dd>
                    {s.avgKm} km (farthest {s.farthestKm} km)
                  </dd>
                  <dt className="text-soil-muted">Within {d.warehouses.coverKm} km</dt>
                  <dd>{pct(s.withinCoverKm)} of its orders</dd>
                  <dt className="text-soil-muted">Farms within {d.warehouses.supplyKm} km</dt>
                  <dd>{s.farmsNearby}</dd>
                </dl>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-soil-muted">Distances are straight-line. Check road access, rent and space before choosing a site.</p>
        </div>
      </div>
    </section>
  );
}

function Areas({ d }: { d: AdminAnalytics }) {
  return (
    <section>
      <h2 className="mb-3 font-sans text-base font-semibold">Top areas by orders</h2>
      <Table head={['Area', 'Pincode', 'Orders', 'Share', 'Customers', 'Order value', '']}>
        {d.areas.map((a) => (
          <tr key={a.pincode}>
            <td className="px-4 py-3 font-medium">{a.city}</td>
            <td className="px-4 py-3">{a.pincode}</td>
            <td className="px-4 py-3">{n(a.orders)}</td>
            <td className="px-4 py-3">
              <span className="flex items-center gap-2">
                <span className="h-2 bg-leaf" style={{ width: `${Math.max(4, a.share * 80)}px` }} aria-hidden />
                {pct(a.share)}
              </span>
            </td>
            <td className="px-4 py-3">{n(a.customers)}</td>
            <td className="px-4 py-3">{formatINR(a.value)}</td>
            <td className="px-4 py-3 text-right">
              <a href={googleMapsUrl(a)} target="_blank" rel="noreferrer" className="text-xs font-medium text-leaf hover:underline">
                Map
              </a>
            </td>
          </tr>
        ))}
      </Table>
    </section>
  );
}

/** Single-series bar chart, one bar per day, with a hover readout. */
function DayBars({ title, data, unit, format = n }: { title: string; data: { day: string; v: number }[]; unit: [string, string]; format?: (x: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((x) => x.v));
  const total = data.reduce((s, x) => s + x.v, 0);
  const shown = hover === null ? null : data[hover]!;
  return (
    <div className="border border-line bg-white p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-soil-muted" aria-live="polite">
          {shown ? (
            <>
              {shortDay(shown.day)}: <strong className="text-soil">{format(shown.v)}</strong> {shown.v === 1 ? unit[0] : unit[1]}
            </>
          ) : (
            <>
              Total <strong className="text-soil">{format(total)}</strong>
            </>
          )}
        </p>
      </div>
      <div className="relative mt-4 h-40 border-b border-line">
        <span className="absolute -top-1 left-0 text-[10px] text-soil-muted">{format(max)}</span>
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-line" aria-hidden />
        <div className={cn('flex h-full items-end', data.length <= 90 ? 'gap-[2px]' : 'gap-0')} onMouseLeave={() => setHover(null)}>
          {data.map((x, i) => (
            <div key={x.day} className="flex h-full min-w-0 flex-1 items-end" onMouseEnter={() => setHover(i)}>
              <div
                className={cn('w-full rounded-t-[4px]', hover === i ? 'bg-leaf-dark' : 'bg-leaf')}
                style={{ height: x.v ? `${Math.max(2, (x.v / max) * 100)}%` : 0 }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-soil-muted">
        <span>{shortDay(data[0]!.day)}</span>
        <span>{shortDay(data[data.length - 1]!.day)}</span>
      </div>
    </div>
  );
}

function Trend({ d }: { d: AdminAnalytics }) {
  return (
    <section>
      <h2 className="mb-1 font-sans text-base font-semibold">Day by day</h2>
      <p className="mb-3 text-sm text-soil-muted">
        {d.orders.peakDay ? (
          <>
            Busiest day: {shortDay(d.orders.peakDay.day)} with {d.orders.peakDay.orders} {d.orders.peakDay.orders === 1 ? 'order' : 'orders'}.
          </>
        ) : null}{' '}
        Hover a bar for that day.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <DayBars title="Orders" data={d.series.map((x) => ({ day: x.day, v: x.orders }))} unit={['order', 'orders']} />
        <DayBars title="New customers" data={d.series.map((x) => ({ day: x.day, v: x.newCustomers }))} unit={['sign-up', 'sign-ups']} />
      </div>
    </section>
  );
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** One hue, light to dark: no orders → most orders. */
const STEPS = ['#F3F6F1', '#D4E6CE', '#A6CDA1', '#6DA673', '#3E8A4D', '#1F4A28'];

function Workload({ d }: { d: AdminAnalytics }) {
  const w = d.workload;
  const max = Math.max(1, ...w.hours.flat());
  const step = (v: number) => (v === 0 ? 0 : Math.min(5, 1 + Math.floor((v / max) * 4.999)));
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const busiest = w.hours.flatMap((row, di) => row.map((v, h) => ({ v, di, h }))).reduce((a, b) => (b.v > a.v ? b : a));

  return (
    <section>
      <h2 className="mb-3 font-sans text-base font-semibold">Workload</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={Clock} label="Open orders now" value={n(w.openTotal)} hint={`${w.open.pending} waiting for farmers · ${w.open.accepted + w.open.packed} being prepared · ${w.open.out_for_delivery} on the way`} alert={w.open.pending > 0} />
        <StatTile icon={Timer} label="Time to accept" value={hrs(w.acceptHours)} hint="Average, from order to farmer accepting" />
        <StatTile icon={Timer} label="Time to deliver" value={hrs(w.deliverHours)} hint="Average, from order to delivery" />
        <StatTile icon={ShoppingBag} label="Orders a day" value={d.orders.perDay} hint={`Over the last ${d.range.days} days`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="overflow-x-auto border border-line bg-white p-5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">When orders come in</p>
            <p className="text-sm text-soil-muted" aria-live="polite">
              {hover ? (
                <>
                  {DAYS[hover.d]} {String(hover.h).padStart(2, '0')}:00–{String(hover.h + 1).padStart(2, '0')}:00: <strong className="text-soil">{w.hours[hover.d]![hover.h]}</strong> {w.hours[hover.d]![hover.h] === 1 ? 'order' : 'orders'}
                </>
              ) : busiest.v ? (
                <>
                  Busiest: {DAYS[busiest.di]} {String(busiest.h).padStart(2, '0')}:00
                </>
              ) : null}
            </p>
          </div>
          <div className="mt-4 min-w-[560px]" onMouseLeave={() => setHover(null)}>
            {w.hours.map((row, di) => (
              <div key={di} className="flex items-center gap-[2px] pb-[2px]">
                <span className="w-9 shrink-0 text-[11px] text-soil-muted">{DAYS[di]}</span>
                {row.map((v, h) => (
                  <div
                    key={h}
                    onMouseEnter={() => setHover({ d: di, h })}
                    className={cn('h-5 flex-1', hover?.d === di && hover.h === h && 'outline outline-2 outline-soil')}
                    style={{ background: STEPS[step(v)] }}
                    aria-label={`${DAYS[di]} ${h}:00, ${v} orders`}
                  />
                ))}
              </div>
            ))}
            <div className="flex gap-[2px] pl-9 text-[10px] text-soil-muted">
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h} className="flex-1">
                  {h % 3 === 0 ? h : ''}
                </span>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-1 text-[11px] text-soil-muted">
              None
              {STEPS.map((c) => (
                <span key={c} className="h-3 w-5" style={{ background: c }} aria-hidden />
              ))}
              Most ({max})
            </div>
          </div>
          <p className="mt-2 text-xs text-soil-muted">India time. Use it to plan packing and delivery staff.</p>
        </div>

        <div className="border border-line bg-white p-5">
          <p className="font-semibold">Busiest farms right now</p>
          {w.busyFarms.length ? (
            <ul className="mt-3 divide-y divide-line text-sm">
              {w.busyFarms.map((f) => (
                <li key={f.farm} className="flex justify-between gap-3 py-2">
                  <span>{f.farm}</span>
                  <span className="shrink-0 text-soil-muted">
                    {f.open} open{f.waiting ? `, ${f.waiting} to accept` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-soil-muted">No open orders.</p>
          )}
        </div>
      </div>
    </section>
  );
}
