'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sprout } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthProvider';
import { userService } from '@/services/farmer.service';

/**
 * A customer turns this account into a farmer account (same email and mobile). Farmers can't
 * shop, so it asks for confirmation and the server refuses while orders are still open.
 */
export function StartSelling() {
  const router = useRouter();
  const { updateUser } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setError(null);
    setBusy(true);
    try {
      const r = await userService.startSelling();
      updateUser(r.user);
      router.push('/farmer/onboarding');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className="flex items-center gap-2 font-sans text-base font-semibold">
        <Sprout className="h-5 w-5 text-leaf" aria-hidden /> Sell your produce on Khet Se
      </h2>
      <p className="mt-1 text-sm text-soil-muted">Grow food? Turn this account into a farmer account with the same email and mobile number, then complete farmer verification.</p>
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {!confirming ? (
        <Button className="mt-4" variant="outline" onClick={() => setConfirming(true)}>
          Start selling
        </Button>
      ) : (
        <div className="mt-4 border border-turmeric/40 bg-amber-50 p-4 text-sm">
          <p className="font-semibold">Before you switch</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-soil-muted">
            <li>This account becomes a farmer account. Farmer accounts can’t order produce, and your past orders won’t be shown here any more.</li>
            <li>Orders still on their way must be delivered or cancelled first.</li>
            <li>You’ll be signed out on other devices.</li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={go} loading={busy}>
              Yes, make this a farmer account
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
