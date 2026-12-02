'use client';

import { useAuth } from '@/features/auth/AuthProvider';
import { AccountDetailsForm } from '@/features/account/AccountDetailsForm';
import { SignOutEverywhere } from '@/features/account/SignOutEverywhere';
import { StartSelling } from '@/features/account/StartSelling';

export default function ProfilePage() {
  const { user } = useAuth();
  return (
    <div className="max-w-xl space-y-6">
      <section className="border border-line bg-white p-6 sm:p-8">
        <AccountDetailsForm />
      </section>
      {user?.role === 'customer' && (
        <section className="border border-line bg-white p-6 sm:p-8">
          <StartSelling />
        </section>
      )}
      <section className="border border-line bg-white p-6 sm:p-8">
        <SignOutEverywhere />
      </section>
    </div>
  );
}
