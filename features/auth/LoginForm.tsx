'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Alert } from '@/components/ui/alert';
import { homeForRole, useAuth } from './AuthProvider';
import { loginSchema, type LoginValues } from './schemas';
import { applyServerErrors } from './applyServerErrors';
import { GoogleButton, SIGN_IN_ERRORS } from './GoogleButton';
import { OtpLoginForm } from './OtpLoginForm';
import { useFetch } from '@/hooks/useFetch';
import { authService } from '@/services/auth.service';
import { cn } from '@/lib/utils';
import type { User } from '@/types';

export function LoginForm() {
  const { login, updateUser } = useAuth();
  const providers = useFetch(['config', 'auth-providers'], () => authService.providers());
  const otpOn = providers.data?.otp === true;
  const [mode, setMode] = useState<'otp' | 'password' | null>(null);
  const shown = mode ?? (otpOn ? 'otp' : 'password');
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const errorCode = params.get('error');
  const [formError, setFormError] = useState<string | null>(errorCode ? (SIGN_IN_ERRORS[errorCode] ?? SIGN_IN_ERRORS.google_failed!) : null);
  const reset = params.get('reset') === '1';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { identifier: '', password: '' } });

  const goOn = (user: User) => {
    // Only follow same-site relative redirects, and only into an area this account can open
    // (a customer who just signed up must not land on the farmer dashboard they were bounced from).
    const home = homeForRole(user.role);
    const area = next?.match(/^\/(farmer|admin|delivery)(\/|$)/)?.[1];
    const allowed = next?.startsWith('/') && !next.startsWith('//') && (!area || home === `/${area}` || user.role === 'admin');
    router.push(allowed ? next! : home);
    router.refresh();
  };
  const onOtpSignedIn = (user: User) => {
    updateUser(user);
    goOn(user);
  };

  const onSubmit = async (values: LoginValues) => {
    setFormError(null);
    try {
      goOn(await login(values));
    } catch (err) {
      setFormError(applyServerErrors(err, setError, ['identifier', 'password']));
    }
  };

  return (
    <div>
      <h1 className="text-3xl font-semibold">Welcome back</h1>
      <p className="mt-2 text-sm text-soil-muted">Log in to order fresh produce or manage your farm.</p>

      {otpOn && (
        <div className="mt-8 grid grid-cols-2 border border-line" role="tablist" aria-label="Login method">
          {(
            [
              ['otp', 'Code by email'],
              ['password', 'Password'],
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
          {formError && (
            <div className="mb-5">
              <Alert>{formError}</Alert>
            </div>
          )}
          <OtpLoginForm onSignedIn={onOtpSignedIn} />
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
          {reset && !formError && <Alert tone="success">Your password has been changed. Log in with the new one.</Alert>}
          {formError && <Alert>{formError}</Alert>}

          <FormField id="identifier" label="Mobile number or email" error={errors.identifier?.message}>
            <Input
              id="identifier"
              type="text"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="98765 43210 or you@example.com"
              invalid={!!errors.identifier}
              aria-describedby={errors.identifier ? 'identifier-error' : undefined}
              {...register('identifier')}
            />
          </FormField>

          <FormField id="password" label="Password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              invalid={!!errors.password}
              aria-describedby={errors.password ? 'password-error' : undefined}
              {...register('password')}
            />
          </FormField>
          <div className="-mt-3 text-right">
            <Link href="/forgot-password" className="text-sm font-medium text-leaf hover:underline">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Log in
          </Button>
        </form>
      )}

      <GoogleButton next={next} />

      <p className="mt-6 text-center text-sm text-soil-muted">
        New to Khet Se?{' '}
        <Link href="/register" className="font-semibold text-leaf hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
