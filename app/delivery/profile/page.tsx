'use client';

import { useEffect, useState } from 'react';
import { BadgeCheck, Hourglass } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { PageHeader } from '@/components/layout/DashboardShell';
import { VEHICLE_LABEL } from '@/features/delivery/labels';
import { AccountDetailsForm } from '@/features/account/AccountDetailsForm';
import { SignOutEverywhere } from '@/features/account/SignOutEverywhere';
import { useFetch } from '@/hooks/useFetch';
import { cn } from '@/lib/utils';
import { deliveryService } from '@/services/delivery.service';
import { VEHICLES, type Vehicle } from '@/types';

/** Approval status, vehicle (customers see it), and the account details (name, phone, email, password). */
export default function DeliveryProfilePage() {
  const { data, error, loading, reload } = useFetch(['delivery', 'profile'], () => deliveryService.profile());
  const [vehicle, setVehicle] = useState<Vehicle>('bike');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  useEffect(() => {
    if (data) setVehicle(data.profile.vehicle);
  }, [data]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton className="h-64" />;
  const p = data!.profile;

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await deliveryService.updateProfile({ vehicle });
      setMessage({ tone: 'success', text: 'Saved.' });
      reload();
    } catch (err) {
      setMessage({ tone: 'error', text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Profile & vehicle" />
      <div className="max-w-xl space-y-6">
        <p className={cn('flex items-center gap-2 border p-4 text-sm', p.approved ? 'border-leaf bg-sprout' : 'border-turmeric bg-amber-50')}>
          {p.approved ? <BadgeCheck className="h-5 w-5 text-leaf" aria-hidden /> : <Hourglass className="h-5 w-5 text-turmeric" aria-hidden />}
          {p.approved ? 'Approved by Khet Se: you get delivery offers while online.' : 'Waiting for approval by the Khet Se team.'}
        </p>
        <fieldset className="border border-line bg-white p-5">
          <legend className="px-1 text-sm font-medium">Your vehicle</legend>
          <p className="mb-3 text-xs text-soil-muted">Customers and farmers see it, so they know who to look for.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup">
            {VEHICLES.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={vehicle === v}
                onClick={() => setVehicle(v)}
                className={cn('border px-3 py-2.5 text-sm', vehicle === v ? 'border-leaf bg-sprout font-semibold' : 'border-line hover:border-leaf/60')}
              >
                {VEHICLE_LABEL[v]}
              </button>
            ))}
          </div>
          {message && (
            <div className="mt-4">
              <Alert tone={message.tone === 'success' ? 'success' : undefined}>{message.text}</Alert>
            </div>
          )}
          <Button className="mt-4" loading={saving} disabled={vehicle === p.vehicle} onClick={save}>
            Save
          </Button>
        </fieldset>
        <section className="border border-line bg-white p-5">
          <AccountDetailsForm />
        </section>
        <section className="border border-line bg-white p-5">
          <SignOutEverywhere />
        </section>
      </div>
    </>
  );
}
