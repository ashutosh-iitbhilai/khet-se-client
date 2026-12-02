'use client';

import { useEffect, useRef, useState } from 'react';
import { ShoppingBasket, Sprout } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Alert } from '@/components/ui/alert';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { authService } from '@/services/auth.service';
import type { User } from '@/types';
import { normalizePhone } from './schemas';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Step = { at: 'email' } | { at: 'code'; sentTo: string; length: number; devCode?: string } | { at: 'signup'; signupToken: string };

const ROLES = [
  { value: 'customer' as const, label: 'Buy produce', hint: 'Order from farms near you', icon: ShoppingBasket },
  { value: 'farmer' as const, label: 'Sell my produce', hint: 'List your farm and harvest', icon: Sprout },
];

const message = (err: unknown) => (err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');

/**
 * Login with a code sent by email. An address without an account is asked for a name, what they
 * want to do and (optionally) a mobile number, and the account is created — so the same screen
 * is login and sign-up.
 */
export function OtpLoginForm({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [step, setStep] = useState<Step>({ at: 'email' });
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'customer' | 'farmer'>('customer');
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
    if (!EMAIL.test(address)) return setError('Enter a valid email');
    setBusy(true);
    try {
      const r = await authService.otpRequest(address);
      setStep({ at: 'code', sentTo: r.sentTo, length: r.length, devCode: r.devCode });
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

  const verify = async (value = code) => {
    setError(null);
    if (!/^\d{6}$/.test(value)) return setError('Enter the 6-digit code');
    setBusy(true);
    try {
      const r = await authService.otpVerify(address, value);
      if ('needsSignup' in r) setStep({ at: 'signup', signupToken: r.signupToken });
      else onSignedIn(r.user);
    } catch (err) {
      setError(message(err));
      if (err instanceof ApiError && (err.code === 'OTP_LOCKED' || err.code === 'OTP_EXPIRED')) setResendIn(0);
    } finally {
      setBusy(false);
    }
  };

  const signup = async () => {
    if (step.at !== 'signup') return;
    setError(null);
    if (name.trim().length < 2) return setError('Enter your name');
    const mobile = normalizePhone(phone);
    if (phone.trim() && !/^[6-9]\d{9}$/.test(mobile)) return setError('Enter a valid 10-digit mobile number, or leave it empty');
    setBusy(true);
    try {
      const r = await authService.otpSignup({ signupToken: step.signupToken, name: name.trim(), role, phone: phone.trim() ? mobile : undefined });
      onSignedIn(r.user);
    } catch (err) {
      setError(message(err));
      if (err instanceof ApiError && err.code === 'SIGNUP_EXPIRED') setStep({ at: 'email' });
    } finally {
      setBusy(false);
    }
  };

  if (step.at === 'signup') {
    return (
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void signup();
        }}
      >
        <Alert tone="success">Email verified. You are new here, so tell us a little about you.</Alert>
        {error && <Alert>{error}</Alert>}
        <FormField id="otp-name" label="Your name">
          <Input id="otp-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </FormField>
        <FormField id="otp-signup-phone" label="Mobile number (optional)" hint="Used only for delivery calls about your orders.">
          <Input
            id="otp-signup-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </FormField>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">How will you use Khet Se?</legend>
          <div className="grid grid-cols-2 gap-2 sm:gap-3" role="radiogroup">
            {ROLES.map(({ value, label, hint, icon: Icon }) => {
              const active = role === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRole(value)}
                  className={cn(
                    'flex flex-col items-start gap-2 border p-3 text-left sm:p-4',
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
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Create account
        </Button>
      </form>
    );
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void (step.at === 'email' ? send() : verify());
      }}
    >
      {error && <Alert>{error}</Alert>}
      <FormField id="otp-email" label="Email">
        <Input
          id="otp-email"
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
            <span className="text-soil-muted">Code sent to {step.sentTo}.</span>
            <button
              type="button"
              className="font-medium text-leaf hover:underline"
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
          <FormField id="otp-code" label="6-digit code">
            <Input
              id="otp-code"
              ref={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="tracking-[0.5em]"
              value={code}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                setCode(v);
                if (v.length === 6) void verify(v);
              }}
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
        </>
      )}

      <Button type="submit" size="lg" className="w-full" loading={busy}>
        {step.at === 'email' ? 'Send code' : 'Verify and continue'}
      </Button>
      {step.at === 'email' && (
        <p className="text-center text-xs text-soil-muted">New to Khet Se? Enter your email. We will create your account after the code.</p>
      )}
    </form>
  );
}
