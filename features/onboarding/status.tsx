import { Badge, type BadgeTone } from '@/components/ui/badge';

/** Plain-language names for workflow states (onboarding, farm and certificate). */
export const ONBOARDING_LABELS: Record<string, string> = {
  DRAFT: 'Not submitted yet',
  SUBMITTED: 'Waiting for review',
  UNDER_REVIEW: 'Being reviewed',
  ACTION_REQUIRED: 'Needs your attention',
  APPROVED: 'Approved',
  ACTIVE: 'Live',
  REJECTED: 'Not approved',
  SUSPENDED: 'Suspended',
  WITHDRAWN: 'Withdrawn',
  PENDING: 'Waiting for review',
  VERIFIED: 'Verified',
  NOT_SUBMITTED: 'Not added',
  EXPIRED: 'Expired',
  REVOKED: 'Revoked',
};

const TONES: Record<string, BadgeTone> = {
  ACTIVE: 'green',
  APPROVED: 'green',
  VERIFIED: 'green',
  SUBMITTED: 'amber',
  UNDER_REVIEW: 'amber',
  PENDING: 'amber',
  ACTION_REQUIRED: 'red',
  REJECTED: 'red',
  SUSPENDED: 'red',
  EXPIRED: 'red',
  REVOKED: 'red',
};

/** A farm waiting in an application that has not been submitted is not under review yet. */
export const farmDisplayState = (farmState: string, appState: string) =>
  farmState === 'PENDING' && ['DRAFT', 'WITHDRAWN'].includes(appState) ? 'DRAFT' : farmState;

export function StateBadge({ state }: { state: string }) {
  return <Badge tone={TONES[state] ?? 'neutral'}>{ONBOARDING_LABELS[state] ?? state}</Badge>;
}
