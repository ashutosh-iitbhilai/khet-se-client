'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Alert } from '@/components/ui/alert';
import { ApiError } from '@/lib/api';
import { authService } from '@/services/auth.service';
import type { User } from '@/types';
import { resetPasswordSchema } from './schemas';

type Step = { at: 'email' } | { at: 'code'; sentTo: string; devCode?: string };

const message = (err: unknown) => (err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');

/**
 * Forgot password with a code sent by email: email → code + new password. On success
 * every other device is signed out and this one is signed in.
 */
export function OtpResetForm({ onDone }: { onDone: (user: User) => void }) {
  const [step, setStep] = useState<Step>({ at: 'email' });
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    code?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const address = email.trim().toLowerCase();

  const send = async () => {
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setError('Enter a valid email');
    setBusy(true);
    try {
      const r = await authService.otpResetRequest(address);
      setStep({ at: 'code', sentTo: r.sentTo, devCode: r.devCode });
      setCode('');
      setResendIn(r.resendInSeconds);
      setTimeout(() => codeRef.current?.focus(), 0);
    } catch (err) {
      const retry =
        err instanceof ApiError && err.code === 'OTP_TOO_SOON' ? (err.details as unknown as { retryAfter?: number } | undefined)?.retryAfter : undefined;
      if (retry) setResendIn(retry);
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setError(null);
    const errs: typeof fieldErrors = {};
    if (!/^\d{6}$/.test(code)) errs.code = 'Enter the 6-digit code';
    const pw = resetPasswordSchema.safeParse({ password, confirm });
    if (!pw.success) for (const i of pw.error.issues) errs[i.path[0] as 'password' | 'confirm'] ??= i.message;
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await authService.otpReset(address, code, password);
      onDone(r.user);
    } catch (err) {
      setError(message(err));
      if (err instanceof ApiError && (err.code === 'OTP_LOCKED' || err.code === 'OTP_EXPIRED')) setResendIn(0);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void (step.at === 'email' ? send() : reset());
      }}
    >
      {error && <Alert>{error}</Alert>}
      <FormField id="reset-email" label="Email on your account">
        <Input
          id="reset-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={step.at === 'code'}
          autoFocus
        />
      </FormField>

      {step.at === 'code' && (
        <>
          {step.devCode && (
            <Alert tone="success">
              Development mode: email is not set up, so no message was sent. Your code is <strong className="tracking-widest">{step.devCode}</strong>
            </Alert>
          )}
          <div className="-mt-3 flex items-center justify-between text-sm">
            <span className="text-soil-muted">If this email has an account, a code was sent to {step.sentTo}.</span>
            <button
              type="button"
              className="shrink-0 pl-3 font-medium text-leaf hover:underline"
              onClick={() => {
                setStep({ at: 'email' });
                setError(null);
              }}
            >
              Change email
            </button>
          </div>
          <p className="-mt-3 text-xs text-soil-muted">
            The email can take a minute or two; check Spam and Promotions too. If you asked again, the code from any of your last emails works for 10 minutes.
          </p>
          <FormField id="reset-code" label="6-digit code" error={fieldErrors.code}>
            <Input
              id="reset-code"
              ref={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="tracking-[0.5em]"
              invalid={!!fieldErrors.code}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </FormField>
          <div className="-mt-3 text-right text-sm">
            {resendIn > 0 ? (
              <span className="text-soil-muted">Resend code in {resendIn}s</span>
            ) : (
              <button type="button" className="font-medium text-leaf hover:underline" onClick={() => void send()} disabled={busy}>
                Resend code
              </button>
            )}
          </div>
          <FormField id="reset-password" label="New password" error={fieldErrors.password} hint="At least 8 characters with a letter and a number.">
            <Input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              invalid={!!fieldErrors.password}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
          <FormField id="reset-confirm" label="Confirm new password" error={fieldErrors.confirm}>
            <Input
              id="reset-confirm"
              type="password"
              autoComplete="new-password"
              invalid={!!fieldErrors.confirm}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </FormField>
        </>
      )}

      <Button type="submit" size="lg" className="w-full" loading={busy}>
        {step.at === 'email' ? 'Send code' : 'Set new password'}
      </Button>
      {step.at === 'code' && <p className="text-center text-xs text-soil-muted">You will be signed out on all other devices.</p>}
    </form>
  );
}
