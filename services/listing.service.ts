import { api } from '@/lib/api';
import type { Unit } from '@/types';

export type ListingAction = 'submit' | 'publish' | 'pause' | 'archive' | 'restore';

export interface Batch {
  id: string;
  code: string;
  harvestDate?: string;
  processedDate?: string;
  expiryDate?: string;
  sellableUntil?: string | null;
  quantity: number;
  storage?: string;
  notes?: string;
  organicClaim: boolean;
  state: string;
  reason?: string;
  qualityMode: 'self' | 'review';
  onSale: boolean;
  createdAt: string;
}

export interface ListingDetails {
  id?: string;
  state: string;
  reason?: string;
  version: number;
  activeBatch: string | null;
  actions: { action: ListingAction; label: string }[];
  batches: Batch[];
  history: { action: string; from: string; to: string; reason?: string; actor: { role: string; name?: string }; at: string }[];
}

export interface BatchPayload {
  harvestDate?: string;
  processedDate?: string;
  expiryDate?: string;
  quantity: number;
  addToStock?: boolean;
  storage?: string;
  notes?: string;
  organicClaim?: boolean;
}

export interface DraftPayload {
  farm?: string;
  product: string;
  price: number;
  unit: Unit;
  packSizeGrams?: number;
  minOrderQty?: number;
  packaging?: string;
  description?: string;
  images?: string[];
  /** Phone location for photos taken in the app (geotag check). */
  photoDevice?: import('@/services/upload.service').DeviceFix[];
}

const key = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9_-]/g, '');

export const listingService = {
  details: (id: string) => api<ListingDetails>(`/listings/${id}`),
  createDraft: (body: DraftPayload) => api<ListingDetails & { id: string }>('/listings', { method: 'POST', body }),
  act: (id: string, action: ListingAction) => api<ListingDetails>(`/listings/${id}/${action}`, { method: 'POST', headers: { 'Idempotency-Key': key() } }),
};

export const batchService = {
  create: (listing: string, body: BatchPayload) => api<{ id: string }>('/batches', { method: 'POST', body: { listing, ...body }, headers: { 'Idempotency-Key': key() } }),
  update: (id: string, body: Partial<BatchPayload>) => api<{ id: string }>(`/batches/${id}`, { method: 'PATCH', body }),
};
