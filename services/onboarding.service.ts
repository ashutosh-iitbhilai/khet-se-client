import { compressImage } from '@/lib/compressImage';
import { api } from '@/lib/api';

// ─── Form definitions (served by the API; the same rules validate on both sides) ──────────

export type FieldType = 'text' | 'textarea' | 'number' | 'date' | 'boolean' | 'select' | 'multiselect' | 'document';

export interface FieldDef {
  name: string;
  type: FieldType;
  label: string;
  hint?: string;
  required?: boolean;
  min?: number;
  max?: number;
  pattern?: string;
  patternMessage?: string;
  options?: { value: string; label: string }[];
  future?: boolean;
  past?: boolean;
  showIf?: { field: string; equals: string | number | boolean };
}

export interface StepDef {
  id: string;
  title: string;
  description?: string;
  fields: FieldDef[];
}

export interface FormDefinition {
  id: string;
  version: number;
  steps: StepDef[];
}

// ─── Onboarding ──────────────────────────────────────────────────────────────

export type OnboardingState = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'APPROVED' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED' | 'WITHDRAWN';
export type FarmState = 'PENDING' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'VERIFIED' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
export type CertificateState = 'NOT_SUBMITTED' | 'SUBMITTED' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'VERIFIED' | 'REJECTED' | 'EXPIRED' | 'REVOKED';

export interface StepStatus {
  id: string;
  title: string;
  values: Record<string, unknown>;
  complete: boolean;
  missing: { field: string; message: string }[];
}

export interface OnboardingView {
  application: {
    id: string;
    reference: string;
    state: OnboardingState;
    version: number;
    reason?: string;
    editable: boolean;
    submittedAt?: string;
    steps: StepStatus[];
    readyToSubmit: boolean;
    actions: { action: string; label: string }[];
  };
  nextStep: string;
  farms: { id: string; name: string; state: FarmState; reason?: string }[];
  certificate: { id?: string; state: CertificateState; reason?: string; validUntil?: string };
  history: { action: string; from: string; to: string; reason?: string; actor: { role: string; name?: string }; at: string }[];
  form: FormDefinition;
}

/** A random key so a retried submission is never applied twice. */
const idempotencyKey = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9_-]/g, '');

export const onboardingService = {
  me: () => api<OnboardingView>('/onboarding/me'),
  saveStep: (appId: string, step: string, values: Record<string, unknown>, mode: 'draft' | 'complete') =>
    api<OnboardingView>(`/onboarding/${appId}/steps/${step}`, { method: 'PATCH', query: { mode }, body: values }),
  submit: (appId: string, expectedVersion: number) =>
    api<OnboardingView>(`/onboarding/${appId}/submit`, { method: 'POST', body: { expectedVersion }, headers: { 'Idempotency-Key': idempotencyKey() } }),
  withdraw: (appId: string, expectedVersion: number) =>
    api<OnboardingView>(`/onboarding/${appId}/withdraw`, { method: 'POST', body: { expectedVersion }, headers: { 'Idempotency-Key': idempotencyKey() } }),
  resubmitFarm: (farmId: string) => api<OnboardingView>(`/onboarding/farms/${farmId}/resubmit`, { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey() } }),
  saveCertificate: (values: Record<string, unknown>) => api<OnboardingView>('/certificates/organic', { method: 'PUT', body: values, headers: { 'Idempotency-Key': idempotencyKey() } }),
  removeCertificate: () => api<OnboardingView>('/certificates/organic', { method: 'DELETE' }),
};

// ─── Private documents ───────────────────────────────────────────────────────

export type DocumentKind = 'identity' | 'certificate' | 'farm-photo' | 'product-photo' | 'inspection-photo' | 'other';

interface SignedParams {
  uploadUrl: string;
  apiKey: string;
  signature: string;
  maxBytes: number;
  [param: string]: string | number;
}

export const documentService = {
  config: () => api<{ enabled: boolean; maxBytes: number; formats: string[] }>('/documents/config'),

  /** Private upload: browser → storage directly, then the API verifies and records it. Returns the document id. */
  async upload(original: File, kind: DocumentKind): Promise<string> {
    // A camera photo of an ID or certificate is made smaller but kept sharp enough to read; PDFs are sent as they are.
    const file = await compressImage(original, { maxSide: 2560, quality: 0.88 });
    const { uploadUrl, apiKey, signature, maxBytes, ...signed } = await api<SignedParams>('/documents/sign', { method: 'POST', body: { kind } });
    if (file.size > maxBytes) throw new Error(`Files must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller`);
    const form = new FormData();
    form.append('file', file);
    form.append('api_key', apiKey);
    form.append('signature', signature);
    for (const [k, v] of Object.entries(signed)) form.append(k, String(v));
    const res = await fetch(uploadUrl, { method: 'POST', body: form });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.public_id) throw new Error(json?.error?.message ?? 'Upload failed. Please try again.');
    const doc = await api<{ id: string }>('/documents', {
      method: 'POST',
      body: { kind, upload: { public_id: json.public_id, version: json.version, signature: json.signature, format: json.format, bytes: json.bytes, etag: json.etag, type: json.type } },
    });
    return doc.id;
  },

  /** A short-lived link to open a document. */
  url: (id: string) => api<{ url: string }>(`/documents/${id}/url`),
};
