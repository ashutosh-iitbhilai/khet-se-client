import { api } from '@/lib/api';
import type { AuthResponse, User } from '@/types';

export interface RegisterPayload {
  name: string;
  phone: string;
  email: string;
  password: string;
  role: 'customer' | 'farmer' | 'delivery';
  /** Code emailed by registerCode, proving the address. */
  code?: string;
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
  otpRequest: (email: string) => api<OtpSent>('/auth/otp/request', { method: 'POST', body: { email } }),
  otpVerify: (email: string, code: string) =>
    api<AuthResponse | { needsSignup: true; signupToken: string; email: string }>('/auth/otp/verify', { method: 'POST', body: { email, code } }),
  otpSignup: (body: { signupToken: string; name: string; role: 'customer' | 'farmer'; phone?: string }) =>
    api<AuthResponse>('/auth/otp/signup', { method: 'POST', body }),
  /** Registering with a password: a code to confirm the email first. */
  registerCode: (email: string) => api<OtpSent>('/auth/otp/register/request', { method: 'POST', body: { email } }),
  otpResetRequest: (email: string) => api<OtpSent>('/auth/otp/reset/request', { method: 'POST', body: { email } }),
  otpReset: (email: string, code: string, password: string) => api<AuthResponse>('/auth/otp/reset', { method: 'POST', body: { email, code, password } }),
  forgotPassword: (identifier: string) => api<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { identifier } }),
  resetPassword: (token: string, password: string) => api<{ message: string }>('/auth/reset-password', { method: 'POST', body: { token, password } }),
};
