import { api, apiPage } from '@/lib/api';
import type { DeliveryJob, DeliveryOffers, PartnerOverview, PartnerProfile, Vehicle } from '@/types';

export interface LiveLocation {
  lat: number;
  lng: number;
  accuracyM?: number;
}

export interface PartnerProfileInput {
  vehicle?: Vehicle;
  base?: { lng: number; lat: number; label?: string } | null;
}

export const deliveryService = {
  profile: () => api<{ profile: PartnerProfile }>('/delivery/profile'),
  updateProfile: (body: PartnerProfileInput) => api<{ profile: PartnerProfile }>('/delivery/profile', { method: 'PUT', body }),
  overview: () => api<PartnerOverview>('/delivery/overview'),
  available: (page = 1) => apiPage<DeliveryJob>('/delivery/jobs/available', { query: { page, limit: 20 } }),
  /** The team's deliveries in progress or finished; `onlyMine` limits to the viewer's. */
  mine: (view: 'active' | 'completed', page = 1, onlyMine = false) =>
    apiPage<DeliveryJob>('/delivery/jobs', { query: { view, page, limit: 20, mine: onlyMine || undefined } }),
  /** Go online (with the phone's location) or offline. */
  presence: (online: boolean, location?: LiveLocation) => api<{ profile: PartnerProfile }>('/delivery/presence', { method: 'PUT', body: { online, location } }),
  /** Live location while online. */
  location: (loc: LiveLocation) => api<{ profile: PartnerProfile }>('/delivery/location', { method: 'POST', body: loc }),
  offers: () => api<DeliveryOffers>('/delivery/offers'),
  skip: (id: string) => api<{ skipped: boolean }>(`/delivery/jobs/${id}/skip`, { method: 'POST' }),
  accept: (id: string) => api<{ job: DeliveryJob }>(`/delivery/jobs/${id}/accept`, { method: 'POST' }),
  release: (id: string) => api<{ released: boolean }>(`/delivery/jobs/${id}/release`, { method: 'POST' }),
  pickUp: (id: string) => api<{ job: DeliveryJob }>(`/delivery/jobs/${id}/pickup`, { method: 'POST' }),
  deliver: (id: string, code: string) => api<{ job: DeliveryJob }>(`/delivery/jobs/${id}/deliver`, { method: 'POST', body: { code } }),
};
