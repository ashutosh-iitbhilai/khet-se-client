'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Plus, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { Stepper } from '@/components/ui/stepper';
import { PageHeader } from '@/features/farmer/FarmerShell';
import { FarmForm } from '@/features/farmer/FarmForm';
import { DynamicStepForm } from '@/features/forms/DynamicStepForm';
import { StateBadge, ONBOARDING_LABELS, farmDisplayState } from '@/features/onboarding/status';
import { StatusPanel } from '@/features/onboarding/StatusPanel';
import { useFetch } from '@/hooks/useFetch';
import { ApiError } from '@/lib/api';
import { farmerService } from '@/services/farmer.service';
import { onboardingService, type OnboardingView } from '@/services/onboarding.service';
import type { Farm } from '@/types';

const REVIEW = 'review';

export default function OnboardingPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Onboarding />
    </Suspense>
  );
}

function Onboarding() {
  const { data, error, loading, reload, setData } = useFetch(['farmer', 'onboarding'], () => onboardingService.me());
  const { data: profile, reload: reloadFarms } = useFetch(['farmer', 'me'], () => farmerService.me());
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  // The current step lives in the URL, so refresh and the browser's back / forward buttons work.
  const firstIncomplete = data?.application.steps.find((s) => !s.complete)?.id ?? REVIEW;
  const current = params.get('step') ?? firstIncomplete;
  const go = (step: string) => router.push(`${pathname}?step=${step}`, { scroll: true });

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton className="h-96" />;

  const app = data.application;
  const steps = [...app.steps.map((s) => ({ id: s.id, title: s.title, complete: s.complete })), { id: REVIEW, title: 'Review and submit', complete: app.state !== 'DRAFT' && !app.editable }];
  const order = steps.map((s) => s.id);
  const next = () => go(order[Math.min(order.indexOf(current) + 1, order.length - 1)]);
  const prev = () => go(order[Math.max(order.indexOf(current) - 1, 0)]);
  const formStep = data.form.steps.find((s) => s.id === current);
  const statusOf = app.steps.find((s) => s.id === current);

  const save = (step: string, mode: 'draft' | 'complete') => async (values: Record<string, unknown>) => {
    const view = await onboardingService.saveStep(app.id, step, values, mode);
    setData(view);
    if (mode === 'complete') next();
  };

  return (
    <>
      <PageHeader title="Join Khet Se as a farmer" description={`Application ${app.reference}`} />
      <StatusPanel data={data} />

      <div className="mt-6 space-y-6">
        <Stepper steps={steps} current={current} onSelect={go} />

        <section className="border border-line bg-white p-5 sm:p-6">
          {formStep && formStep.fields.length > 0 && (
            <>
              <StepHeading title={formStep.title} description={formStep.description} />
              <DynamicStepForm
                key={`${formStep.id}-${app.version}`}
                step={formStep}
                initial={statusOf?.values ?? {}}
                disabled={!app.editable}
                documentKinds={{ idDocument: 'identity', document: 'certificate' }}
                onDraft={save(formStep.id, 'draft')}
                onComplete={save(formStep.id, 'complete')}
              />
            </>
          )}

          {current === 'farm' && (
            <FarmStep
              data={data}
              farms={profile?.farms}
              editable={app.editable}
              onFarmSaved={() => {
                void reloadFarms();
                void reload();
              }}
              onContinue={async () => {
                const view = await onboardingService.saveStep(app.id, 'farm', {}, 'complete');
                setData(view);
                next();
              }}
            />
          )}

          {current === REVIEW && <ReviewStep data={data} onChanged={setData} onEdit={go} />}
        </section>

        <div className="flex justify-between">
          <Button variant="ghost" onClick={prev} disabled={order.indexOf(current) === 0}>
            <ArrowLeft /> Back
          </Button>
          {current !== REVIEW && (
            <Button variant="ghost" onClick={next}>
              Next <ArrowRight />
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

function StepHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-5">
      <h2 className="font-sans text-lg font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-soil-muted">{description}</p>}
    </div>
  );
}

function FarmStep({ data, farms: loaded, editable, onFarmSaved, onContinue }: { data: OnboardingView; farms?: Farm[]; editable: boolean; onFarmSaved: () => void; onContinue: () => Promise<void> }) {
  const farms = loaded ?? [];
  // Until the farmer chooses, open the form only when they have no farm yet (and the list has loaded).
  const [chosen, setEditing] = useState<string | 'new' | null | undefined>(undefined);
  const editing = chosen !== undefined ? chosen : loaded && loaded.length === 0 ? 'new' : null;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const states = useMemo(() => new Map(data.farms.map((f) => [f.id, f])), [data.farms]);
  const editingFarm = farms.find((f) => f.id === editing);
  if (!loaded) return <Skeleton className="h-40" />;

  return (
    <div>
      <StepHeading title="Your farm" description="Pin the farm on the map, set how far you deliver, and add at least one photo. Each farm is verified separately." />
      {farms.length > 0 && (
        <ul className="mb-5 divide-y divide-line border border-line">
          {farms.map((f) => {
            const st = states.get(f.id);
            return (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">{f.name}</p>
                  <p className="text-xs text-soil-muted">
                    {[f.address.village, f.address.district].filter(Boolean).join(', ')} · delivers {f.deliveryRadiusKm} km · {f.images.length} photo{f.images.length === 1 ? '' : 's'}
                  </p>
                  {st?.reason && ['ACTION_REQUIRED', 'REJECTED', 'PENDING'].includes(st.state) && <p className="mt-1 text-xs text-danger">Reviewer’s note: {st.reason}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {st && <StateBadge state={farmDisplayState(st.state, data.application.state)} />}
                  <Button variant="outline" size="sm" onClick={() => setEditing(f.id)}>
                    Edit
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing ? (
        <div className="border border-line p-4">
          <FarmForm
            key={editing}
            farm={editingFarm}
            onSaved={() => {
              setEditing(null);
              onFarmSaved();
            }}
          />
          {farms.length > 0 && (
            <Button variant="ghost" className="mt-3" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setEditing('new')}>
            <Plus /> Add another farm
          </Button>
          {editable && (
            <Button
              loading={busy}
              onClick={async () => {
                setError(null);
                setBusy(true);
                try {
                  await onContinue();
                } catch (err) {
                  setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save and continue
            </Button>
          )}
        </div>
      )}
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
    </div>
  );
}

function ReviewStep({ data, onChanged, onEdit }: { data: OnboardingView; onChanged: (v: OnboardingView) => void; onEdit: (step: string) => void }) {
  const app = data.application;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'submit' | 'withdraw' | null>(null);
  const canSubmit = app.actions.some((a) => a.action === 'submit');
  const canWithdraw = app.actions.some((a) => a.action === 'withdraw');

  const run = async (kind: 'submit' | 'withdraw') => {
    setError(null);
    setBusy(kind);
    try {
      onChanged(kind === 'submit' ? await onboardingService.submit(app.id, app.version) : await onboardingService.withdraw(app.id, app.version));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const labelOf = (stepId: string, field: string) => data.form.steps.find((s) => s.id === stepId)?.fields.find((f) => f.name === field);
  const show = (stepId: string, field: string, v: unknown) => {
    const def = labelOf(stepId, field);
    if (def?.type === 'document') return /^[a-f0-9]{24}$/.test(String(v)) ? 'File uploaded' : String(v);
    if (def?.type === 'boolean') return v ? 'Yes' : 'No';
    if (def?.type === 'date') return new Date(String(v)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    if (Array.isArray(v)) return v.map((x) => def?.options?.find((o) => o.value === x)?.label ?? x).join(', ');
    return def?.options?.find((o) => o.value === v)?.label ?? String(v);
  };

  return (
    <div className="space-y-5">
      <StepHeading title="Review and submit" description={app.editable ? 'Check your answers. You can still change anything until you submit.' : 'This is what you sent. It cannot be changed while it is with our reviewers.'} />
      {app.steps.map((s) => (
        <div key={s.id} className="border border-line">
          <div className="flex items-center justify-between border-b border-line bg-cream px-4 py-2.5">
            <h3 className="font-sans text-sm font-semibold">{s.title}</h3>
            <div className="flex items-center gap-2">
              <Badge tone={s.complete ? 'green' : 'amber'}>{s.complete ? 'Complete' : 'Incomplete'}</Badge>
              {app.editable && (
                <Button variant="link" size="sm" onClick={() => onEdit(s.id)}>
                  Edit
                </Button>
              )}
            </div>
          </div>
          <dl className="grid gap-x-6 gap-y-2 px-4 py-3 text-sm sm:grid-cols-2">
            {s.id === 'farm'
              ? data.farms.map((f) => (
                  <div key={f.id}>
                    <dt className="text-xs text-soil-muted">Farm</dt>
                    <dd>{f.name}</dd>
                  </div>
                ))
              : Object.entries(s.values).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-soil-muted">{labelOf(s.id, k)?.label ?? k}</dt>
                    <dd className="break-words">{show(s.id, k, v)}</dd>
                  </div>
                ))}
          </dl>
          {!s.complete && s.missing.length > 0 && (
            <ul className="border-t border-line px-4 py-2 text-xs text-danger">
              {s.missing.map((m) => (
                <li key={m.field + m.message}>{m.message}</li>
              ))}
            </ul>
          )}
        </div>
      ))}

      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        {canSubmit && (
          <Button onClick={() => run('submit')} loading={busy === 'submit'} disabled={!app.readyToSubmit}>
            <Send /> {app.state === 'DRAFT' ? 'Submit application' : 'Submit again'}
          </Button>
        )}
        {canWithdraw && (
          <Button variant="outline" onClick={() => run('withdraw')} loading={busy === 'withdraw'}>
            Withdraw application
          </Button>
        )}
        {!canSubmit && !canWithdraw && (
          <p className="text-sm text-soil-muted">
            {ONBOARDING_LABELS[app.state]}. <Link href="/farmer" className="text-leaf underline">Back to your dashboard</Link>
          </p>
        )}
      </div>
      {canSubmit && !app.readyToSubmit && <p className="text-xs text-soil-muted">Complete every step to submit.</p>}
    </div>
  );
}
