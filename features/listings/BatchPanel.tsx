'use client';

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { applyServerErrors } from '@/features/auth/applyServerErrors';
import { useFetch } from '@/hooks/useFetch';
import { ApiError } from '@/lib/api';
import { formatDate, todayInput, toDateInput, UNIT_LABELS } from '@/lib/labels';
import { batchService, listingService, type Batch, type BatchPayload, type ListingAction } from '@/services/listing.service';
import type { InventoryItem } from '@/types';
import { LISTING_LABELS, LISTING_NEXT, ListingStateBadge } from './status';

/**
 * A listing's status and its harvest batches: what is on sale, what is being checked, what
 * expired, plus "record a new harvest" and the listing's next actions.
 */
export function ListingWorkflowPanel({ item, organicAllowed }: { item: InventoryItem; organicAllowed: boolean }) {
  const { data, error, loading, reload, setData } = useFetch(['inventory', 'details', item.id], () => listingService.details(item.id));
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ListingAction | null>(null);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton className="h-48" />;

  const act = async (action: ListingAction) => {
    setActionError(null);
    setBusy(action);
    try {
      setData(await listingService.act(item.id, action));
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };
  const attention = ['ACTION_REQUIRED', 'REJECTED', 'EXPIRED'].includes(data.state);

  return (
    <div className="space-y-6">
      <section className={`border p-5 ${attention ? 'border-danger/40 bg-danger/5' : 'border-line bg-white'}`}>
        <div className="flex flex-wrap items-center gap-3">
          <ListingStateBadge state={data.state} />
          <span className="text-sm">{LISTING_NEXT[data.state]}</span>
        </div>
        {data.reason && attention && (
          <p className="mt-3 text-sm">
            <strong>Note:</strong> {data.reason}
          </p>
        )}
        {data.actions.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {data.actions.map((a) => (
              <Button key={a.action} size="sm" variant={a.action === 'archive' ? 'ghost' : a.action === 'pause' ? 'outline' : 'primary'} loading={busy === a.action} onClick={() => act(a.action)}>
                {a.label}
              </Button>
            ))}
          </div>
        )}
        {actionError && (
          <div className="mt-3">
            <Alert>{actionError}</Alert>
          </div>
        )}
      </section>

      <section className="border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div>
            <h2 className="font-sans text-base font-semibold">Harvest batches</h2>
            <p className="text-xs text-soil-muted">Each harvest is checked on its own. Customers are sold the freshest approved batch.</p>
          </div>
          {data.state !== 'ARCHIVED' && !adding && (
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus /> Record a harvest
            </Button>
          )}
        </div>
        {adding && (
          <div className="border-b border-line bg-cream p-5">
            <BatchForm
              item={item}
              organicAllowed={organicAllowed}
              onCancel={() => setAdding(false)}
              onSave={async (v) => {
                await batchService.create(item.id, v);
                setAdding(false);
                await reload();
              }}
            />
          </div>
        )}
        {data.batches.length === 0 ? (
          <p className="px-5 py-6 text-sm text-soil-muted">No harvest recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.batches.map((b) => (
              <li key={b.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold">{b.code}</p>
                    <p className="mt-0.5 text-sm">
                      {item.productType === 'fresh' ? `Harvested ${formatDate(b.harvestDate)}` : `Packed ${formatDate(b.processedDate)} · best before ${formatDate(b.expiryDate)}`} · {b.quantity} {UNIT_LABELS[item.unit]}
                      {b.organicClaim && ' · organic'}
                    </p>
                    <p className="text-xs text-soil-muted">
                      {b.sellableUntil && `Sellable until ${formatDate(b.sellableUntil ?? undefined)}`}
                      {b.storage && ` · ${b.storage}`}
                      {b.qualityMode === 'review' ? ' · checked by Khet Se' : ' · self-declared, checked automatically'}
                    </p>
                    {b.reason && ['REJECTED', 'REINSPECTION_REQUIRED'].includes(b.state) && <p className="mt-1 text-xs text-danger">Note: {b.reason}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {b.onSale && <span className="text-xs font-semibold text-leaf">On sale</span>}
                    <ListingStateBadge state={b.state} />
                    {b.state !== 'EXPIRED' && (
                      <Button size="sm" variant="outline" onClick={() => setEditing(editing === b.id ? null : b.id)}>
                        {editing === b.id ? 'Close' : 'Correct'}
                      </Button>
                    )}
                  </div>
                </div>
                {editing === b.id && (
                  <div className="mt-4 border border-line bg-cream p-4">
                    {b.state === 'APPROVED' && (
                      <p className="mb-3 text-xs text-soil-muted">Changing the dates or the organic claim of an approved harvest, or raising its quantity a lot, sends it for a new quality check.</p>
                    )}
                    <BatchForm
                      item={item}
                      batch={b}
                      organicAllowed={organicAllowed}
                      onCancel={() => setEditing(null)}
                      onSave={async (v) => {
                        await batchService.update(b.id, v);
                        setEditing(null);
                        await reload();
                      }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.history.length > 0 && (
        <details className="border border-line bg-white px-5 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">History</summary>
          <ol className="mt-3 space-y-1.5">
            {data.history.map((h, i) => (
              <li key={i} className="text-xs text-soil-muted">
                {new Date(h.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {LISTING_LABELS[h.to] ?? h.to}
                {h.reason ? ` · ${h.reason}` : ''}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

const schemaFor = (fresh: boolean) =>
  z
    .object({
      harvestDate: z.string(),
      processedDate: z.string(),
      expiryDate: z.string(),
      quantity: z.coerce.number({ invalid_type_error: 'Enter the quantity' }).min(0, 'Cannot be negative').max(100000),
      storage: z.string().trim().max(200),
      organicClaim: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const today = todayInput();
      if (fresh) {
        if (!v.harvestDate) ctx.addIssue({ code: 'custom', path: ['harvestDate'], message: 'When was it harvested?' });
        else if (v.harvestDate > today) ctx.addIssue({ code: 'custom', path: ['harvestDate'], message: 'Cannot be in the future' });
      } else {
        if (!v.processedDate) ctx.addIssue({ code: 'custom', path: ['processedDate'], message: 'When was it packed?' });
        if (!v.expiryDate) ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Enter a best-before date' });
        else if (v.expiryDate <= today) ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Must be in the future' });
      }
    });
type BatchValues = z.infer<ReturnType<typeof schemaFor>>;

function BatchForm({ item, batch, organicAllowed, onSave, onCancel }: { item: InventoryItem; batch?: Batch; organicAllowed: boolean; onSave: (v: BatchPayload) => Promise<void>; onCancel: () => void }) {
  const fresh = item.productType === 'fresh';
  const [formError, setFormError] = useState<string | null>(null);
  const { register, control, handleSubmit, setError, formState } = useForm<BatchValues>({
    resolver: zodResolver(schemaFor(fresh)),
    defaultValues: {
      harvestDate: batch ? toDateInput(batch.harvestDate) : fresh ? todayInput() : '',
      processedDate: toDateInput(batch?.processedDate),
      expiryDate: toDateInput(batch?.expiryDate),
      quantity: batch?.quantity ?? ('' as unknown as number),
      storage: batch?.storage ?? '',
      organicClaim: batch?.organicClaim ?? false,
    },
  });
  const e = formState.errors;
  const submit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      await onSave({
        ...(fresh ? { harvestDate: v.harvestDate } : { processedDate: v.processedDate, expiryDate: v.expiryDate }),
        quantity: v.quantity,
        storage: v.storage || undefined,
        organicClaim: v.organicClaim,
      });
    } catch (err) {
      setFormError(applyServerErrors(err, setError, ['harvestDate', 'processedDate', 'expiryDate', 'quantity', 'storage', 'organicClaim']));
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {fresh ? (
          <FormField id={`hd-${batch?.id ?? 'new'}`} label="Harvest date" error={e.harvestDate?.message}>
            <Input id={`hd-${batch?.id ?? 'new'}`} type="date" max={todayInput()} invalid={!!e.harvestDate} {...register('harvestDate')} />
          </FormField>
        ) : (
          <>
            <FormField id={`pd-${batch?.id ?? 'new'}`} label="Packed on" error={e.processedDate?.message}>
              <Input id={`pd-${batch?.id ?? 'new'}`} type="date" max={todayInput()} invalid={!!e.processedDate} {...register('processedDate')} />
            </FormField>
            <FormField id={`ed-${batch?.id ?? 'new'}`} label="Best before" error={e.expiryDate?.message}>
              <Input id={`ed-${batch?.id ?? 'new'}`} type="date" min={todayInput()} invalid={!!e.expiryDate} {...register('expiryDate')} />
            </FormField>
          </>
        )}
        <FormField id={`q-${batch?.id ?? 'new'}`} label={`Quantity (${UNIT_LABELS[item.unit]})`} error={e.quantity?.message} hint={batch ? undefined : 'Added to your stock once approved'}>
          <Input id={`q-${batch?.id ?? 'new'}`} type="number" inputMode="decimal" step="0.5" min={0} invalid={!!e.quantity} {...register('quantity')} />
        </FormField>
        <FormField id={`s-${batch?.id ?? 'new'}`} label="Storage (optional)" error={e.storage?.message} hint="e.g. Shade, cold store">
          <Input id={`s-${batch?.id ?? 'new'}`} {...register('storage')} />
        </FormField>
      </div>
      <Controller
        control={control}
        name="organicClaim"
        render={({ field }) =>
          organicAllowed ? (
            <Switch id={`o-${batch?.id ?? 'new'}`} checked={field.value} onChange={field.onChange} label="Certified organic harvest" description="Covered by your verified organic certificate" />
          ) : (
            <p className="text-xs text-soil-muted">To sell as organic, add your organic certificate under Verification. It must be verified first.</p>
          )
        }
      />
      {formError && <Alert>{formError}</Alert>}
      <div className="flex gap-3">
        <Button type="submit" loading={formState.isSubmitting}>
          {batch ? 'Save correction' : 'Record harvest'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
