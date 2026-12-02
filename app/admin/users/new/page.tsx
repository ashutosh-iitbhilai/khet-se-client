'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Bike, CheckCircle2, ShoppingBasket, Sprout } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/layout/DashboardShell';
import { applyServerErrors } from '@/features/auth/applyServerErrors';
import { normalizePhone } from '@/features/auth/schemas';
import { cn } from '@/lib/utils';
import { adminService } from '@/services/admin.service';

const schema = z.object({
  role: z.enum(['customer', 'farmer', 'delivery']),
  name: z.string().trim().min(2, 'Name is too short').max(80),
  email: z.string().trim().min(1, 'Enter their email').email('Enter a valid email'),
  phone: z
    .string()
    .trim()
    .min(1, 'Enter their mobile number')
    .refine((v) => /^[6-9]\d{9}$/.test(normalizePhone(v)), 'Enter a valid 10-digit mobile number'),
});
type Values = z.infer<typeof schema>;

const ROLES = [
  { value: 'farmer' as const, label: 'Farmer', hint: 'Sells produce. Completes verification after logging in.', icon: Sprout },
  { value: 'customer' as const, label: 'Customer', hint: 'Orders produce.', icon: ShoppingBasket },
  { value: 'delivery' as const, label: 'Delivery partner', hint: 'Delivers orders. Approved straight away.', icon: Bike },
];

type Created = { id: string; name: string; email: string; role: 'customer' | 'farmer' | 'delivery'; welcomeEmailSent: boolean };

/** An admin makes a farmer or customer account for someone who can't sign up themselves. */
export default function NewAccountPage() {
  const [created, setCreated] = useState<Created | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { role: 'farmer', name: '', email: '', phone: '' } });
  const role = watch('role');

  const onSubmit = async (v: Values) => {
    setFormError(null);
    try {
      const r = await adminService.createUser({ name: v.name.trim(), email: v.email.trim().toLowerCase(), phone: normalizePhone(v.phone), role: v.role });
      setCreated({ id: r.user.id, name: r.user.name, email: r.user.email, role: v.role, welcomeEmailSent: r.welcomeEmailSent });
    } catch (err) {
      setFormError(applyServerErrors(err, setError, ['name', 'email', 'phone', 'role']));
    }
  };

  const back = (
    <Link href="/admin/users" className="mb-4 inline-flex items-center gap-1.5 text-sm text-soil-muted hover:text-leaf">
      <ArrowLeft className="h-4 w-4" aria-hidden /> People
    </Link>
  );

  if (created) {
    return (
      <>
        {back}
        <div className="max-w-2xl border border-line bg-white p-6">
          <CheckCircle2 className="h-8 w-8 text-leaf" aria-hidden />
          <h1 className="mt-3 text-2xl font-semibold">
            {created.role === 'farmer' ? 'Farmer' : created.role === 'delivery' ? 'Delivery partner' : 'Customer'} account created for {created.name}
          </h1>
          <p className="mt-2 text-sm text-soil-muted">
            They log in at the login page with <strong className="text-soil">Code by email</strong> using {created.email}. To use a password, they choose “Forgot
            password”.
            {created.role === 'farmer' && ' After logging in, they complete their farm details and verification.'}
          </p>
          <div className="mt-4">
            {created.welcomeEmailSent ? (
              <Alert tone="success">A welcome email with these steps was sent to {created.email}.</Alert>
            ) : (
              <Alert>The welcome email could not be sent yet. It will be retried automatically (see Email Log); you can also tell them how to log in.</Alert>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href={`/admin/users/${created.id}`}>Open account</Link>
            </Button>
            <Button
              onClick={() => {
                reset({ role: created.role, name: '', email: '', phone: '' });
                setCreated(null);
              }}
            >
              Create another
            </Button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {back}
      <PageHeader title="New account" description="For farmers, customers or delivery partners who can’t sign up themselves. Admin accounts are made from the server only." />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-2xl space-y-5 border border-line bg-white p-6">
        {formError && <Alert>{formError}</Alert>}
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Account type</legend>
          <div className="grid grid-cols-3 gap-2 sm:gap-3" role="radiogroup" aria-label="Account type">
            {ROLES.map(({ value, label, hint, icon: Icon }) => {
              const active = role === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setValue('role', value)}
                  className={cn('flex flex-col items-start gap-2 border p-3 text-left sm:p-4', active ? 'border-leaf bg-sprout' : 'border-line hover:border-leaf/60')}
                >
                  <Icon className={cn('h-5 w-5', active ? 'text-leaf' : 'text-soil-muted')} aria-hidden />
                  <span className="text-sm font-semibold">{label}</span>
                  <span className="text-xs text-soil-muted">{hint}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <FormField id="name" label="Full name" error={errors.name?.message}>
          <Input id="name" autoComplete="off" invalid={!!errors.name} {...register('name')} />
        </FormField>
        <FormField id="email" label="Email" error={errors.email?.message} hint="Login codes and the welcome email go here.">
          <Input id="email" type="email" autoComplete="off" autoCapitalize="none" placeholder="name@example.com" invalid={!!errors.email} {...register('email')} />
        </FormField>
        <FormField id="phone" label="Mobile number" error={errors.phone?.message}>
          <div className="flex">
            <span className="flex items-center border border-r-0 border-line bg-cream px-3 text-sm text-soil-muted">+91</span>
            <Input id="phone" type="tel" inputMode="numeric" maxLength={17} autoComplete="off" placeholder="98765 43210" invalid={!!errors.phone} {...register('phone')} />
          </div>
        </FormField>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </>
  );
}
