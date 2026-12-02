'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BadgeCheck, ExternalLink, FileText, IdCard, MapPin, MessageSquareWarning, Phone, ShieldCheck, ShieldOff, ShieldX, TriangleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SafeImage } from '@/components/ui/safe-image';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { PageHeader } from '@/components/layout/DashboardShell';
import { Pager, ReasonDialog, Tabs, VerifyBadge } from '@/features/admin/ui';
import { useFetch } from '@/hooks/useFetch';
import { formatDateTime } from '@/lib/orderLabels';
import { adminService, type FarmState, type OnboardingState, type VerificationDecision, type VerificationItem } from '@/services/admin.service';
import { documentService } from '@/services/onboarding.service';

type Kind = 'all' | 'profile' | 'organic' | 'closed';

const ONBOARDING: Record<OnboardingState, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SUBMITTED: { label: 'Waiting for review', tone: 'amber' },
  UNDER_REVIEW: { label: 'Under review', tone: 'amber' },
  ACTION_REQUIRED: { label: 'Waiting for farmer', tone: 'neutral' },
  APPROVED: { label: 'Verified, no farm live', tone: 'green' },
  ACTIVE: { label: 'Live', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'red' },
  SUSPENDED: { label: 'Suspended', tone: 'red' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'neutral' },
};
const FARM: Record<FarmState, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Waiting for review', tone: 'amber' },
  UNDER_REVIEW: { label: 'Under review', tone: 'amber' },
  ACTION_REQUIRED: { label: 'Waiting for farmer', tone: 'neutral' },
  VERIFIED: { label: 'Verified', tone: 'green' },
  ACTIVE: { label: 'Live', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'red' },
  SUSPENDED: { label: 'Suspended', tone: 'red' },
};

export default function VerificationPage() {
  const [kind, setKind] = useState<Kind>('all');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useFetch(['admin', 'verification', kind, page], () => adminService.verification(kind, page));

  return (
    <>
      <PageHeader
        title="Farmer verification"
        description="Check each farmer’s application, ID, farms and organic certificate. Farmers sell only after their profile and a farm are verified."
      />
      <div className="mb-5">
        <Tabs
          label="What to review"
          value={kind}
          onChange={(k) => {
            setKind(k);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'Everything waiting' },
            { value: 'profile', label: 'Profiles and farms' },
            { value: 'organic', label: 'Organic certificates' },
            { value: 'closed', label: 'Rejected and suspended' },
          ]}
        />
      </div>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-64" />
      ) : !data?.items.length ? (
        <EmptyState
          icon={BadgeCheck}
          title={kind === 'closed' ? 'No rejected or suspended farmers' : 'Nothing waiting for review'}
          description={kind === 'closed' ? 'Farmers you reject or suspend appear here, to reopen or reinstate.' : 'New applications, farms and certificate updates appear here.'}
        />
      ) : (
        <div className={`space-y-4 ${loading ? 'opacity-60' : ''}`}>
          {data.items.map((f) => (
            <FarmerReview key={f.id} f={f} onDecided={reload} />
          ))}
          <Pager page={page} totalPages={data.meta.totalPages} onChange={setPage} />
        </div>
      )}
    </>
  );
}

type Pending = { body: Omit<VerificationDecision, 'note'>; title: string; label: string; description: string; danger?: boolean; required: boolean };

/** Opens a private document through a short-lived link (the API checks the admin's session). */
async function openDocument(idOrUrl: string, onError: (m: string) => void) {
  const id = idOrUrl.match(/documents\/([a-f0-9]{24})\/view/)?.[1] ?? (/^[a-f0-9]{24}$/.test(idOrUrl) ? idOrUrl : null);
  try {
    window.open(id ? (await documentService.url(id)).url : idOrUrl, '_blank', 'noopener');
  } catch (err) {
    onError((err as Error).message);
  }
}

function FarmerReview({ f, onDecided }: { f: VerificationItem; onDecided: () => void }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const cert = f.organicCertification;
  const app = f.application;
  const state = f.onboardingState;
  const name = f.user.name;
  const waiting = state === 'SUBMITTED' || state === 'UNDER_REVIEW';
  const live = state === 'APPROVED' || state === 'ACTIVE';

  return (
    <article className="min-w-0 border border-line bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-cream px-5 py-3">
        <div>
          <Link href={`/admin/users/${f.user.id}`} className="font-semibold hover:text-leaf">
            {name}
          </Link>
          <p className="text-xs text-soil-muted">
            {app?.reference && <>Application {app.reference} · </>}
            Joined {formatDateTime(f.user.joined)} · {app?.submittedAt ? `submitted ${formatDateTime(app.submittedAt)}` : `updated ${formatDateTime(f.waitingSince)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={ONBOARDING[state]?.tone ?? 'neutral'}>Farmer: {ONBOARDING[state]?.label ?? state}</Badge>
          <VerifyBadge what="Organic" status={cert.status} />
        </div>
      </header>

      {f.warnings.length > 0 && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900" role="note">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="h-4 w-4" aria-hidden /> Possible duplicate. Check before verifying.
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-6">
            {f.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 p-5 md:grid-cols-2">
        <section className="space-y-2 text-sm">
          <h3 className="font-sans text-xs font-semibold uppercase tracking-wide text-soil-muted">Farmer</h3>
          <p className="flex flex-wrap items-center gap-2">
            <Phone className="h-4 w-4 text-leaf" aria-hidden />
            {f.user.phone ? (
              <a href={`tel:+91${f.user.phone}`} className="hover:text-leaf">
                +91 {f.user.phone}
              </a>
            ) : (
              'No phone'
            )}
            {f.user.email && <span className="text-soil-muted">· {f.user.email}</span>}
          </p>
          {app && (app.address || app.district) && (
            <p className="text-soil-muted">
              {[app.address, app.district, app.pincode].filter(Boolean).join(', ')}
            </p>
          )}
          {app && (app.idType || app.identityDocument) && (
            <p className="flex flex-wrap items-center gap-2">
              <IdCard className="h-4 w-4 text-leaf" aria-hidden />
              {app.idType ? `${app.idType}${app.idLast4 ? ` ending ${app.idLast4}` : ''}` : 'ID'}
              {app.identityDocument ? (
                <button type="button" onClick={() => openDocument(app.identityDocument!.id, setDocError)} className="inline-flex items-center gap-1 font-medium text-leaf hover:underline">
                  Open ID document <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : (
                <span className="text-turmeric">no document uploaded</span>
              )}
            </p>
          )}
          {f.bio && <p className="text-soil-muted [overflow-wrap:anywhere]">“{f.bio}”</p>}
          <p className="text-soil-muted">
            {f.experienceYears ? `${f.experienceYears} years farming` : 'Experience not given'}
            {f.practices.length ? ` · ${f.practices.join(', ')}` : ''}
          </p>
          <p className="text-soil-muted">{f.activeListings} products on sale</p>
          {f.profileReviewNote && <p className="border-l-4 border-line pl-3 text-xs text-soil-muted">Last note: {f.profileReviewNote}</p>}
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-sans text-xs font-semibold uppercase tracking-wide text-soil-muted">Organic certificate</h3>
          {cert.status === 'unsubmitted' ? (
            <p className="text-soil-muted">Not submitted.</p>
          ) : (
            <>
              <p>
                <strong>{cert.certificateNumber ?? 'No number'}</strong> · {cert.issuer ?? 'issuer not given'}
              </p>
              {cert.validUntil && <p className="text-soil-muted">Valid until {new Date(cert.validUntil).toLocaleDateString('en-IN')}</p>}
              {cert.documentUrl ? (
                <button type="button" onClick={() => openDocument(cert.documentUrl!, setDocError)} className="inline-flex items-center gap-1.5 font-medium text-leaf hover:underline">
                  <FileText className="h-4 w-4" aria-hidden /> Open certificate document <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : (
                <p className="text-turmeric">No document uploaded. Check the number with the issuer before verifying.</p>
              )}
              {cert.reviewNote && <p className="border-l-4 border-line pl-3 text-xs text-soil-muted">Last note: {cert.reviewNote}</p>}
            </>
          )}
          {docError && <p className="text-xs text-danger">{docError}</p>}
        </section>
      </div>

      <section className="space-y-3 border-t border-line px-5 py-4">
        <h3 className="font-sans text-xs font-semibold uppercase tracking-wide text-soil-muted">Farms</h3>
        {!f.farms.length && <p className="text-sm text-turmeric">No farm added yet.</p>}
        {f.farms.map((farm) => {
          const farmWaiting = farm.state === 'PENDING' || farm.state === 'UNDER_REVIEW';
          return (
            <div key={farm.id} className="border border-line p-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-leaf" aria-hidden />
                  <span>
                    <strong>{farm.name}</strong> · {[farm.village, farm.district].filter(Boolean).join(', ') || 'no address'} · delivers {farm.deliveryRadiusKm} km
                    {farm.location && (
                      <>
                        {' · '}
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${farm.location.lat}&mlon=${farm.location.lng}#map=16/${farm.location.lat}/${farm.location.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-leaf hover:underline"
                        >
                          map
                        </a>
                      </>
                    )}
                  </span>
                </p>
                {farm.state && <Badge tone={FARM[farm.state]?.tone ?? 'neutral'}>{FARM[farm.state]?.label ?? farm.state}</Badge>}
              </div>
              {farm.images.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {farm.images.slice(0, 6).map((src) => (
                    <a key={src} href={src} target="_blank" rel="noopener noreferrer" className="relative block h-16 w-20 overflow-hidden bg-sand" aria-label={`Open photo of ${farm.name}`}>
                      <SafeImage src={src} alt={farm.name} fill sizes="80px" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-turmeric">No farm photos.</p>
              )}
              {farm.reason && <p className="mt-2 border-l-4 border-line pl-3 text-xs text-soil-muted">Last note: {farm.reason}</p>}
              {farmWaiting && live && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      setPending({ body: { farm: { id: farm.id, decision: 'verified' } }, title: `Verify ${farm.name}`, label: 'Verify farm', description: 'Optional note for the audit trail.', required: false })
                    }
                  >
                    <ShieldCheck /> Verify farm
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPending({ body: { farm: { id: farm.id, decision: 'info' } }, title: `Ask about ${farm.name}`, label: 'Send question', description: 'The farmer sees this and can update the farm.', required: true })
                    }
                  >
                    <MessageSquareWarning /> Ask for info
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setPending({
                        body: { farm: { id: farm.id, decision: 'rejected' } },
                        title: `Reject ${farm.name}`,
                        label: 'Reject farm',
                        description: 'Only this farm is rejected; the farmer and their other farms stay as they are. The farmer sees this reason.',
                        danger: true,
                        required: true,
                      })
                    }
                  >
                    Reject farm
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <footer className="space-y-3 border-t border-line px-5 py-4">
        {done && <Alert tone="success">{done}</Alert>}
        <div className="flex flex-wrap gap-2">
          {waiting && (
            <>
              <Button
                onClick={() =>
                  setPending({
                    body: { profile: 'verified' },
                    title: `Verify ${name}`,
                    label: 'Verify farmer',
                    description: 'Approves the application and the farms waiting for review. Optional note for the audit trail.',
                    required: false,
                  })
                }
              >
                <ShieldCheck /> Verify farmer
              </Button>
              <Button
                variant="outline"
                onClick={() => setPending({ body: { profile: 'info' }, title: `Ask ${name} for more information`, label: 'Send question', description: 'The farmer sees this and can update the application.', required: true })}
              >
                <MessageSquareWarning /> Ask for info
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  setPending({ body: { profile: 'rejected' }, title: `Reject ${name}’s application`, label: 'Reject application', description: 'The farmer sees this reason and can correct and resubmit.', danger: true, required: true })
                }
              >
                <ShieldX /> Reject
              </Button>
            </>
          )}
          {state === 'REJECTED' && (
            <Button
              onClick={() =>
                setPending({ body: { profile: 'verified' }, title: `Reopen and verify ${name}`, label: 'Reopen and verify', description: 'Reopens the rejected application and verifies it.', required: true })
              }
            >
              <ShieldCheck /> Reopen and verify
            </Button>
          )}
          {state === 'SUSPENDED' && (
            <Button
              onClick={() =>
                setPending({ body: { profile: 'verified' }, title: `Reinstate ${name}`, label: 'Reinstate farmer', description: 'Puts the farmer back on the marketplace.', required: true })
              }
            >
              <ShieldCheck /> Reinstate farmer
            </Button>
          )}
          {live && (
            <Button
              variant="ghost"
              onClick={() =>
                setPending({
                  body: { profile: 'suspended' },
                  title: `Suspend ${name}`,
                  label: 'Suspend farmer',
                  description: 'Takes this farmer and all their products off the marketplace until reinstated. The farmer sees this reason.',
                  danger: true,
                  required: true,
                })
              }
            >
              <ShieldOff /> Suspend farmer
            </Button>
          )}
          {cert.status === 'pending' && (
            <>
              <Button
                variant="outline"
                onClick={() => setPending({ body: { organic: 'verified' }, title: 'Verify organic certificate', label: 'Verify certificate', description: 'Optional note for the audit trail.', required: false })}
              >
                <BadgeCheck /> Verify organic
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  setPending({ body: { organic: 'rejected' }, title: 'Reject organic certificate', label: 'Reject certificate', description: 'The farmer sees this reason.', danger: true, required: true })
                }
              >
                Reject organic
              </Button>
            </>
          )}
        </div>
      </footer>

      <ReasonDialog
        open={!!pending}
        title={pending?.title ?? ''}
        description={pending?.description}
        confirmLabel={pending?.label ?? 'Confirm'}
        danger={pending?.danger}
        required={pending?.required}
        onClose={() => setPending(null)}
        onConfirm={async (note) => {
          await adminService.decide(f.id, { ...pending!.body, note: note || undefined });
          setDone(`${pending?.label}: saved.`);
          onDecided();
        }}
      />
    </article>
  );
}
