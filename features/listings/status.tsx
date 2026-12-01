import { Badge, type BadgeTone } from '@/components/ui/badge';

/** Plain-language names for listing and batch states, as a farmer reads them. */
export const LISTING_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  VALIDATING: 'Being checked',
  QUALITY_REVIEW: 'Quality check',
  APPROVED: 'Approved',
  PUBLISHED: 'On sale',
  ACTION_REQUIRED: 'Needs attention',
  REJECTED: 'Not approved',
  PAUSED: 'Paused',
  EXPIRED: 'Expired',
  ARCHIVED: 'Archived',
  NOT_INSPECTED: 'Not checked',
  UNDER_REVIEW: 'Being reviewed',
  REINSPECTION_REQUIRED: 'Re-check needed',
};

const TONES: Record<string, BadgeTone> = {
  PUBLISHED: 'green',
  APPROVED: 'green',
  SUBMITTED: 'amber',
  VALIDATING: 'amber',
  QUALITY_REVIEW: 'amber',
  UNDER_REVIEW: 'amber',
  REINSPECTION_REQUIRED: 'amber',
  ACTION_REQUIRED: 'red',
  REJECTED: 'red',
  EXPIRED: 'red',
};

/** What the farmer should do next, per listing state. */
export const LISTING_NEXT: Record<string, string> = {
  DRAFT: 'Add a harvest and submit it for sale.',
  SUBMITTED: 'We are checking your listing.',
  VALIDATING: 'We are checking your listing.',
  QUALITY_REVIEW: 'Waiting for a harvest batch to pass its quality check.',
  APPROVED: 'Approved. Put it on sale when you are ready.',
  PUBLISHED: 'Customers nearby can buy this now.',
  ACTION_REQUIRED: 'Something needs fixing before it can go on sale. Read the note below.',
  REJECTED: 'Not approved. Read the note, correct it and submit again.',
  PAUSED: 'Paused: customers cannot see it. Publish to sell again.',
  EXPIRED: 'Every harvest is past its date. Add a new harvest to sell again.',
  ARCHIVED: 'Archived. Restore it to sell again.',
};

export function ListingStateBadge({ state }: { state?: string }) {
  const s = state ?? 'PUBLISHED';
  return <Badge tone={TONES[s] ?? 'neutral'}>{LISTING_LABELS[s] ?? s}</Badge>;
}
