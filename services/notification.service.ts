import { api, apiPage } from '@/lib/api';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  readAt: string | null;
  createdAt: string;
}

export const notificationService = {
  list: (page = 1, unreadOnly = false) => apiPage<AppNotification>(`/notifications?page=${page}&limit=20${unreadOnly ? '&unread=true' : ''}`),
  unreadCount: () => api<{ unread: number }>('/notifications/unread-count'),
  markRead: (id: string) => api<AppNotification>(`/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => api<{ updated: number }>('/notifications/read-all', { method: 'POST' }),
};
