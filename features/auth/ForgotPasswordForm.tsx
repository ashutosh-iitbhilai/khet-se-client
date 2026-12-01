'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useFetch } from '@/hooks/useFetch';
import { cn } from '@/lib/utils';
import { authService } from '@/services/auth.service';
import type { User } from '@/types';
import { homeForRole, useAuth } from './AuthProvider';
import { OtpResetForm } from './OtpResetForm';
import { applyServerErrors } from './applyServerErrors';
import { forgotPasswordSchema, type ForgotPasswordValues } from './schemas';

/**
 * Forgot password. With SMS available, the default is a code by SMS (works for mobile-only
 * accounts too); the email link stays as the second option.
 */
export function ForgotPasswordForm() {
  const router = useRouter();
  const { updateUser } = useAuth();
  const providers = useFetch(['config', 'auth-providers'], () => authService.providers());
  const otpOn = providers.data?.otp === true;
  const [mode, setMode] = useState<'otp' | 'email'>('otp');
  const shown = otpOn ? mode : 'email';
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { identifier: '' },
  });

  const onSubmit = async ({ identifier }: ForgotPasswordValues) => {
    setFormError(null);
    try {
      await authService.forgotPassword(identifier);
      setSentTo(identifier.trim());
    } catch (err) {
      setFormError(applyServerErrors(err, setError, ['identifier']));
    }
  };

  const onReset = (user: User) => {
    updateUser(user);
    router.push(homeForRole(user.role));
    router.refresh();
  };

  if (sentTo) {
    return (
      <div>
        <MailCheck className="h-10 w-10 text-leaf" aria-hidden />
        <h1 className="mt-4 text-3xl font-semibold">Check your email</h1>
        <p className="mt-3 text-sm leading-relaxed text-soil-muted">
          If <strong className="text-soil">{sentTo}</strong> belongs to a Khet Se account with an email address, we’ve emailed a link to choose a new password.
          The link works once and expires in 30 minutes.
        </p>
        <p className="mt-3 text-sm text-soil-muted">
          Nothing arrived after a few minutes? Check spam, or try again. Signed up with only a mobile number? Go back and use “Code by SMS” instead.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setSentTo(null)}>
            Try again
          </Button>
          <Button asChild>
            <Link href="/login">Back to log in</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link href="/login" className="inline-flex items-center gap-1.5 text-sm text-soil-muted hover:text-leaf">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to log in
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">Forgot your password?</h1>
      <p className="mt-2 text-sm text-soil-muted">
        {shown === 'otp'
          ? 'We’ll send a code to your mobile number. Enter it with a new password.'
          : 'Enter your mobile number or email. We’ll email a reset link to the address on your account.'}
      </p>

      {otpOn && (
        <div className="mt-8 grid grid-cols-2 border border-line" role="tablist" aria-label="Reset method">
          {(
            [
              ['otp', 'Code by SMS'],
              ['email', 'Email link'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={shown === value}
              onClick={() => {
                setMode(value);
                setFormError(null);
              }}
              className={cn('py-2.5 text-sm font-medium', shown === value ? 'bg-leaf text-white' : 'bg-white text-soil hover:bg-cream')}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {shown === 'otp' ? (
        <div className="mt-6">
          <OtpResetForm onDone={onReset} />
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
          {formError && <Alert>{formError}</Alert>}
          <FormField id="identifier" label="Mobile number or email" error={errors.identifier?.message}>
            <Input
              id="identifier"
              type="text"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              placeholder="98765 43210 or you@example.com"
              invalid={!!errors.identifier}
              {...register('identifier')}
            />
          </FormField>
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </div>
  );
}
