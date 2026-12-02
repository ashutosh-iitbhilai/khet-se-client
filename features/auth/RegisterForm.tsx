'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Bike, MailCheck, ShoppingBasket, Tractor } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Alert } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { ApiError } from '@/lib/api';
import { authService } from '@/services/auth.service';
import { homeForRole, useAuth } from './AuthProvider';
import { normalizePhone, registerSchema, type RegisterValues } from './schemas';
import { applyServerErrors } from './applyServerErrors';
import { GoogleButton } from './GoogleButton';

/** After the details: the code emailed to the address, which the account is created with. */
type Confirm = { values: RegisterValues; sentTo: string; devCode?: string };

const ROLE_OPTIONS = [
  { value: 'customer', label: 'I want to buy', hint: 'Fresh produce delivered', icon: ShoppingBasket },
  { value: 'farmer', label: 'I am a farmer', hint: 'Sell my harvest', icon: Tractor },
  { value: 'delivery', label: 'I deliver', hint: 'Earn by delivering', icon: Bike },
] as const;

export function RegisterForm() {
  const { register: signUp } = useAuth();
  const router = useRouter();
  const requested = useSearchParams().get('role');
  const initialRole = requested === 'farmer' || requested === 'delivery' ? requested : 'customer';
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: initialRole, name: '', email: '', phone: '', password: '' },
  });
  const role = watch('role');

  const clean = (values: RegisterValues) => ({ ...values, phone: normalizePhone(values.phone), email: values.email.trim().toLowerCase() });

  const create = async (values: RegisterValues, code?: string) => {
    const user = await signUp({ ...clean(values), code });
    router.push(homeForRole(user.role));
    router.refresh();
  };

  // Step 1: details checked, then a code is emailed to the address.
  const onSubmit = async (values: RegisterValues) => {
    setFormError(null);
    try {
      const r = await authService.registerCode(clean(values).email);
      setConfirm({ values, sentTo: r.sentTo, devCode: r.devCode });
    } catch (err) {
      // Email can't be sent from this deployment: the server then creates accounts without a code.
      if (err instanceof ApiError && err.code === 'OTP_UNAVAILABLE') {
        try {
          return await create(values);
        } catch (e) {
          return setFormError(applyServerErrors(e, setError, ['name', 'email', 'phone', 'password', 'role']));
        }
      }
      // Asked again within 30 s: the code already sent still works.
      if (err instanceof ApiError && err.code === 'OTP_TOO_SOON') return setConfirm({ values, sentTo: clean(values).email });
      setFormError(applyServerErrors(err, setError, ['name', 'email', 'phone', 'password', 'role']));
    }
  };

  if (confirm) {
    return (
      <ConfirmEmail
        confirm={confirm}
        onBack={(err) => {
          setConfirm(null);
          if (err) setFormError(applyServerErrors(err, setError, ['name', 'email', 'phone', 'password', 'role']));
        }}
        onCode={(code) => create(confirm.values, code)}
      />
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold">Create your account</h1>
      <p className="mt-2 text-sm text-soil-muted">Join Khet Se — it takes less than a minute.</p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
        {formError && <Alert>{formError}</Alert>}

        <fieldset>
          <legend className="mb-2 text-sm font-medium">How will you use Khet Se?</legend>
          <div className="grid grid-cols-3 gap-2 sm:gap-3" role="radiogroup">
            {ROLE_OPTIONS.map(({ value, label, hint, icon: Icon }) => {
              const active = role === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setValue('role', value, { shouldValidate: true })}
                  className={cn(
                    'flex flex-col items-start gap-2 border p-3 text-left transition-colors sm:p-4',
                    active ? 'border-leaf bg-sprout' : 'border-line hover:border-leaf/60',
                  )}
                >
                  <Icon className={cn('h-5 w-5', active ? 'text-leaf' : 'text-soil-muted')} aria-hidden />
                  <span className="text-sm font-semibold">{label}</span>
                  <span className="text-xs text-soil-muted">{hint}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {role !== 'delivery' && <GoogleButton role={role} label={role === 'farmer' ? 'Sign up as a farmer with Google' : 'Sign up with Google'} />}
        {role === 'delivery' && (
          <p className="border-l-4 border-turmeric bg-amber-50 px-3 py-2 text-xs">
            After you sign up, the Khet Se team checks your details and approves you. Then go online in the app to get delivery offers near you.
          </p>
        )}

        <FormField id="name" label={role === 'customer' ? 'Full name' : 'Your full name'} error={errors.name?.message}>
          <Input id="name" autoComplete="name" invalid={!!errors.name} {...register('name')} />
        </FormField>

        <FormField id="email" label="Email" error={errors.email?.message} hint="Login codes and password resets are sent here.">
          <Input id="email" type="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" invalid={!!errors.email} {...register('email')} />
        </FormField>

        <FormField
          id="phone"
          label="Mobile number"
          error={errors.phone?.message}
          hint={
            role === 'farmer'
              ? 'Customers and our team reach you on it. You can also log in with it.'
              : role === 'delivery'
                ? 'Farmers and customers call you on it during a delivery. You can also log in with it.'
                : 'For delivery calls and updates. You can also log in with it.'
          }
        >
          <div className="flex">
            <span className="flex items-center border border-r-0 border-line bg-cream px-3 text-sm text-soil-muted">
              +91
            </span>
            <Input
              id="phone"
              type="tel"
              inputMode="numeric"
              maxLength={17}
              autoComplete="tel-national"
              placeholder="98765 43210"
              invalid={!!errors.phone}
              {...register('phone')}
            />
          </div>
        </FormField>

        <FormField
          id="password"
          label="Password"
          error={errors.password?.message}
          hint="At least 8 characters with a letter and a number."
        >
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            invalid={!!errors.password}
            {...register('password')}
          />
        </FormField>

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {role === 'farmer' ? 'Continue as farmer' : role === 'delivery' ? 'Continue as delivery partner' : 'Continue'}
        </Button>
      </form>

      <p className="mt-3 text-center text-xs text-soil-muted">Next, we email you a code to confirm the address.</p>

      <p className="mt-6 text-center text-sm text-soil-muted">
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-leaf hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}

const DETAIL_FIELDS = ['name', 'email', 'phone', 'password', 'role'];

/** Step 2: the 6-digit code from the email. A taken email or number sends the person back to fix it. */
function ConfirmEmail({ confirm, onBack, onCode }: { confirm: Confirm; onBack: (err?: unknown) => void; onCode: (code: string) => Promise<void> }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devCode, setDevCode] = useState(confirm.devCode);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(30);
  const ref = useRef<HTMLInputElement>(null);
  const email = confirm.values.email.trim().toLowerCase();

  useEffect(() => ref.current?.focus(), []);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const submit = async () => {
    setError(null);
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from the email');
    setBusy(true);
    try {
      await onCode(code);
    } catch (err) {
      setBusy(false);
      // Wrong details (email or number taken, invalid field): back to the form, showing the error there.
      if (err instanceof ApiError && err.details?.some((d) => DETAIL_FIELDS.includes(d.field))) return onBack(err);
      if (err instanceof ApiError && ['EMAIL_TAKEN', 'PHONE_TAKEN'].includes(err.code)) return onBack(err);
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
      if (err instanceof ApiError && (err.code === 'OTP_LOCKED' || err.code === 'OTP_EXPIRED')) setResendIn(0);
    }
  };

  const resend = async () => {
    setError(null);
    setNotice(null);
    try {
      const r = await authService.registerCode(email);
      setDevCode(r.devCode);
      setResendIn(r.resendInSeconds);
      setCode('');
      setNotice(`A new code was sent to ${r.sentTo}.`);
    } catch (err) {
      const retry = err instanceof ApiError && err.code === 'OTP_TOO_SOON' ? (err.details as unknown as { retryAfter?: number } | undefined)?.retryAfter : undefined;
      if (retry) setResendIn(retry);
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    }
  };

  return (
    <div>
      <button type="button" onClick={() => onBack()} className="mb-4 inline-flex items-center gap-1.5 text-sm text-soil-muted hover:text-leaf">
        <ArrowLeft className="h-4 w-4" /> Edit details
      </button>
      <MailCheck className="h-8 w-8 text-leaf" aria-hidden />
      <h1 className="mt-3 text-3xl font-semibold">Confirm your email</h1>
      <p className="mt-2 text-sm text-soil-muted">
        We sent a 6-digit code to <strong className="text-soil">{email}</strong>. Enter it to create your {confirm.values.role === 'farmer' ? 'farmer ' : confirm.values.role === 'delivery' ? 'delivery partner ' : ''}account.
      </p>

      <form
        noValidate
        className="mt-8 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {error && <Alert>{error}</Alert>}
        {notice && !error && <Alert tone="success">{notice}</Alert>}
        {devCode && (
          <Alert tone="success">
            Development mode: email is not set up, so no message was sent. Your code is <strong className="tracking-widest">{devCode}</strong>
          </Alert>
        )}
        <FormField id="signup-code" label="6-digit code" hint="The email can take a minute or two; check Spam and Promotions too. A code works for 10 minutes.">
          <Input
            id="signup-code"
            ref={ref}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="tracking-[0.5em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </FormField>
        <div className="-mt-3 text-right text-sm">
          {resendIn > 0 ? (
            <span className="text-soil-muted">Resend code in {resendIn}s</span>
          ) : (
            <button type="button" className="font-medium text-leaf hover:underline" onClick={() => void resend()}>
              Resend code
            </button>
          )}
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {confirm.values.role === 'farmer' ? 'Create farmer account' : confirm.values.role === 'delivery' ? 'Create delivery partner account' : 'Create account'}
        </Button>
      </form>
    </div>
  );
}
