import { api } from '@/lib/api';
import type { AuthResponse, User } from '@/types';

export interface RegisterPayload {
  name: string;
  phone: string;
  email?: string;
  password: string;
  role: 'customer' | 'farmer';
}

export interface LoginPayload {
  /** Mobile number (any common format) or email. */
  identifier: string;
  password: string;
}

/** `devCode` only in development without an SMS provider. */
export type OtpSent = { sentTo: string; expiresInSeconds: number; resendInSeconds: number; length: number; devCode?: string };

export const authService = {
  register: (body: RegisterPayload) => api<AuthResponse>('/auth/register', { method: 'POST', body }),
  login: (body: LoginPayload) => api<AuthResponse>('/auth/login', { method: 'POST', body }),
  logout: () => api<null>('/auth/logout', { method: 'POST' }),
  /** Ends every session of this account (all devices). */
  logoutAll: () => api<{ sessionsEnded: number }>('/auth/logout-all', { method: 'POST' }),
  me: () => api<{ user: User }>('/auth/me'),
  /** Which sign-in options are switched on for this deployment. */
  providers: () => api<{ google: boolean; passwordReset: boolean; otp?: boolean }>('/auth/providers'),
  /** Login with a code by SMS. New numbers get a sign-up token instead of a session. */
  otpRequest: (phone: string) =>
    api<OtpSent>('/auth/otp/request', { method: 'POST', body: { phone } }),
  otpVerify: (phone: string, code: string) =>
    api<AuthResponse | { needsSignup: true; signupToken: string; phone: string }>('/auth/otp/verify', { method: 'POST', body: { phone, code } }),
  otpSignup: (body: { signupToken: string; name: string; role: 'customer' | 'farmer'; email?: string }) =>
    api<AuthResponse>('/auth/otp/signup', { method: 'POST', body }),
  otpResetRequest: (phone: string) =>
    api<OtpSent>('/auth/otp/reset/request', { method: 'POST', body: { phone } }),
  otpReset: (phone: string, code: string, password: string) => api<AuthResponse>('/auth/otp/reset', { method: 'POST', body: { phone, code, password } }),
  forgotPassword: (identifier: string) => api<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { identifier } }),
  resetPassword: (token: string, password: string) =>
    api<{ message: string }>('/auth/reset-password', { method: 'POST', body: { token, password } }),
};
