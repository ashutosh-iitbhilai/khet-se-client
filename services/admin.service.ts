import { api, apiPage, apiPageWithSummary, type Paginated } from '@/lib/api';
import type { GroupStatus, Order, OrderStatus, PaymentStatus, UserRole, VerificationStatus } from '@/types';

export interface AdminOverview {
  users: { customers: number; farmers: number; admins: number; suspended: number };
  verification: { profilesPending: number; organicPending: number };
  orders: { today: number; last7Days: number; groups: Partial<Record<GroupStatus, number>> };
  money: { deliveredLast30Days: number; ordersDeliveredLast30Days: number; codToCollect: number; refundsOutstanding: number; refundsOutstandingOrders: number };
  deliveries: { open: number; assigned: number; onTheWay: number };
  recentOrders: { id: string; orderNumber: string; customer: string; total: number; status: OrderStatus; paymentMethod: 'cod' | 'online'; paymentStatus: PaymentStatus; createdAt: string }[];
}

export interface FarmPhotoCheck {
  url: string;
  status: 'at_farm' | 'away' | 'no_location';
  source?: 'photo' | 'device';
  lat?: number;
  lng?: number;
  distanceM?: number;
  takenAt?: string;
}

export interface DemandCell { lat: number; lng: number; orders: number; value: number; customers: number; area: string }
export interface WarehouseSpot {
  lat: number;
  lng: number;
  area: string;
  orders: number;
  share: number;
  ordersPerDay: number;
  value: number;
  avgKm: number;
  farthestKm: number;
  withinCoverKm: number;
  farmsNearby: number;
}
export interface WarehouseOption { count: number; spots: WarehouseSpot[]; avgKm: number; withinCoverKm: number }
type Active = { customers: number; farmers: number };
export interface AdminAnalytics {
  range: { days: number; from: string; to: string };
  customers: { total: number; newInRange: number; ordering: number; repeat: number; active: { day: Active; week: Active; month: Active } };
  orders: { count: number; value: number; average: number; perDay: number; peakDay: { day: string; orders: number } | null };
  areas: { pincode: string; city: string; orders: number; share: number; customers: number; value: number; lat: number; lng: number }[];
  cells: DemandCell[];
  warehouses: { coverKm: number; supplyKm: number; options: WarehouseOption[] };
  series: { day: string; orders: number; value: number; buyers: number; newCustomers: number }[];
  workload: {
    open: { pending: number; accepted: number; packed: number; out_for_delivery: number };
    openTotal: number;
    /** Rows Monday…Sunday, columns 0–23 h (India time). */
    hours: number[][];
    acceptHours: number | null;
    deliverHours: number | null;
    busyFarms: { farm: string; open: number; waiting: number }[];
  };
}

export interface AdminUserRow {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: UserRole;
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt?: string;
  farmer?: { id: string; profileStatus: VerificationStatus; organicStatus: VerificationStatus };
}

export interface AdminAction { id: string; action: string; note?: string; by?: string; at: string; details?: Record<string, unknown> }

export interface OrganicCert { status: VerificationStatus; certificateNumber?: string; issuer?: string; documentUrl?: string; validUntil?: string; reviewNote?: string; reviewedAt?: string }

export interface AdminUserDetail extends Omit<AdminUserRow, 'farmer'> {
  actions: AdminAction[];
  customer?: {
    orders: { id: string; orderNumber: string; grandTotal: number; status: OrderStatus; paymentStatus: PaymentStatus; createdAt: string }[];
    addresses: { label: string; line1: string; landmark?: string; city: string; pincode: string }[];
    totals: { orders: number; spent: number };
  };
  partner?: {
    approved: boolean; approvedAt?: string | null; vehicle: string; online: boolean; lastSeenAt?: string;
    location: { lng: number; lat: number } | null; activeJobs: number; delivered: number; earned: number; cashCollected: number; km: number;
  };
  farmer?: {
    id: string; bio?: string; experienceYears?: number; practices: string[]; profileStatus: VerificationStatus; profileReviewNote?: string;
    organicCertification: OrganicCert; ratingAvg: number; ratingCount: number; activeListings: number;
    farms: { id: string; name: string; village?: string; district?: string; deliveryRadiusKm: number; isActive: boolean; deliveryAvailable: boolean; location: { lng: number; lat: number } }[];
    sales: Partial<Record<GroupStatus, { groups: number; total: number }>>;
  };
}

/** Farmer onboarding states (server: modules/farmer-onboarding/definitions.ts). */
export type OnboardingState = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'APPROVED' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED' | 'WITHDRAWN';
export type FarmState = 'PENDING' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'VERIFIED' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';

export interface VerificationItem {
  id: string;
  user: { id: string; name: string; phone?: string; email?: string; joined: string };
  bio?: string; experienceYears?: number; practices: string[];
  onboardingState: OnboardingState;
  profileStatus: VerificationStatus; profileReviewNote?: string;
  organicCertification: OrganicCert;
  application?: {
    reference?: string; submittedAt?: string; address?: string; district?: string; pincode?: string; idType?: string; idLast4?: string;
    identityDocument?: { id: string; format?: string; viewUrl?: string };
  };
  farms: {
    id: string; name: string; village?: string; district?: string; deliveryRadiusKm: number;
    images: string[]; location?: { lng: number; lat: number }; state?: FarmState; reason?: string;
    /** Where each photo was taken: its GPS tag ("photo") or the phone's location when taken in the app ("device"). */
    photoChecks?: FarmPhotoCheck[];
  }[];
  activeListings: number;
  /** Possible duplicate person or land (another farmer nearby, same ID digits). */
  warnings: string[];
  waitingSince: string;
}

export interface EmailLogRow {
  id: string; kind: string; to: string; subject: string; provider: string; providerId?: string;
  status: 'sent' | 'failed' | 'logged'; error?: string; at: string;
}
export interface EmailLogSummary {
  last24h: Partial<Record<'sent' | 'failed' | 'logged', number>>;
  queue: { channel: string; status: string; count: number }[];
  queueFailures: { id: string; template: string; to: string; attempts: number; error?: string; at: string }[];
}

export type VerificationDecision = {
  profile?: 'verified' | 'info' | 'rejected' | 'suspended';
  farm?: { id: string; decision: 'verified' | 'info' | 'rejected' };
  organic?: 'verified' | 'rejected';
  note?: string;
};

export interface AdminOrderRow {
  id: string; orderNumber: string;
  customer: { id: string; name: string; phone: string; city: string };
  farms: { name: string; status: GroupStatus; total: number; deliveryMode?: 'self' | 'partner' }[];
  total: number; status: OrderStatus; paymentMethod: 'cod' | 'online'; paymentStatus: PaymentStatus; refundOutstanding: number; createdAt: string;
}

export interface AdminOrderDetail {
  order: Order;
  refundOutstanding: number;
  refundsSettled: { amount: number; reference?: string; note?: string; at: string }[];
  customer: { id: string; name: string; phone?: string; email?: string; status: string } | null;
  payments: { id: string; provider: 'cod' | 'razorpay'; amount: number; status: string; providerPaymentId?: string; paidAt?: string; createdAt: string }[];
  deliveries: { group: string; mode: 'self' | 'partner'; status: string; partner?: string; partnerPhone?: string; codAmount?: number; deliveredAt?: string }[];
  actions: AdminAction[];
}

export interface PaymentRow { id: string; orderId: string; orderNumber?: string; customer?: string; provider: 'cod' | 'razorpay'; amount: number; status: string; providerPaymentId?: string; paidAt?: string; createdAt: string }
export interface AuditRow { id: string; action: string; target: string; targetType: 'user' | 'farmer' | 'order'; targetId: string; note?: string; details?: Record<string, unknown>; by?: string; at: string }

type Q = Record<string, string | number | boolean | undefined>;

export const adminService = {
  overview: () => api<AdminOverview>('/admin/overview'),
  users: (query: Q) => apiPage<AdminUserRow>('/admin/users', { query }),
  user: (id: string) => api<{ user: AdminUserDetail }>(`/admin/users/${id}`),
  createUser: (body: { name: string; email: string; phone: string; role: 'customer' | 'farmer' | 'delivery' }) =>
    api<{ user: { id: string; name: string; email: string; phone: string; role: UserRole }; welcomeEmailSent: boolean }>('/admin/users', { method: 'POST', body }),
  analytics: (days: number) => api<AdminAnalytics>('/admin/analytics', { query: { days } }),
  emails: (query: { status?: string; q?: string; page?: number }) =>
    apiPageWithSummary<EmailLogRow, EmailLogSummary>('/admin/emails', { query: { ...query, limit: 30 } }),
  /** Approve a delivery partner (offers start reaching them) or withdraw the approval. */
  setPartnerApproval: (id: string, approved: boolean, note?: string) => api<{ id: string; approved: boolean }>(`/admin/users/${id}/delivery-partner`, { method: 'PATCH', body: { approved, note } }),
  setStatus: (id: string, status: 'active' | 'suspended', reason: string) => api(`/admin/users/${id}/status`, { method: 'PATCH', body: { status, reason } }),
  verification: (kind: 'all' | 'profile' | 'organic' | 'closed', page = 1) => apiPage<VerificationItem>('/admin/verification', { query: { kind, page, limit: 20 } }),
  decide: (farmerId: string, body: VerificationDecision) =>
    api(`/admin/farmers/${farmerId}/verification`, { method: 'POST', body }),
  orders: (query: Q) => apiPage<AdminOrderRow>('/admin/orders', { query }),
  order: (id: string) => api<AdminOrderDetail>(`/admin/orders/${id}`),
  cancelGroup: (id: string, groupId: string, note: string) => api<AdminOrderDetail>(`/admin/orders/${id}/groups/${groupId}/cancel`, { method: 'POST', body: { note } }),
  recordRefund: (id: string, body: { amount: number; reference?: string; note?: string }) => api<AdminOrderDetail>(`/admin/orders/${id}/refunds`, { method: 'POST', body }),
  payments: (query: Q) => apiPage<PaymentRow>('/admin/payments', { query }) as Promise<Paginated<PaymentRow> & { meta: { totals?: { provider: string; status: string; amount: number; count: number }[] } }>,
  audit: (page = 1) => apiPage<AuditRow>('/admin/audit', { query: { page, limit: 30 } }),
};
