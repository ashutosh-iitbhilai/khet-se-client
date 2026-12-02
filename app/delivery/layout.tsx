import type { Metadata } from 'next';
import { RequireRole } from '@/features/auth/RequireRole';
import { PartnerShell } from '@/features/delivery/PartnerShell';

export const metadata: Metadata = { title: { default: 'Deliveries', template: '%s · Delivery · Khet Se' } };

export default function DeliveryLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="delivery">
      <PartnerShell>{children}</PartnerShell>
    </RequireRole>
  );
}
