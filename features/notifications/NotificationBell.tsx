'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import { useFetch } from '@/hooks/useFetch';
import { notificationService } from '@/services/notification.service';
import type { User } from '@/types';
import { cn } from '@/lib/utils';

/** Where each role reads its notifications (inside its own layout). */
export function notificationsPath(role: User['role']) {
  if (role === 'farmer') return '/farmer/notifications';
  if (role === 'admin') return '/admin/notifications';
  if (role === 'delivery') return '/delivery/notifications';
  return '/account/notifications';
}

/** Unread count, refreshed every 15 seconds and after any change that can create a notification. */
export function useUnreadCount() {
  const { user } = useAuth();
  const q = useFetch(['notifications', 'count'], () => notificationService.unreadCount(), { enabled: !!user, refetchInterval: 15_000 });
  return user ? (q.data?.unread ?? 0) : 0;
}

export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span className={cn('flex h-[18px] min-w-[18px] items-center justify-center bg-turmeric px-1 text-[10px] font-bold text-white', className)}>
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** Bell icon with the unread count, for top bars. */
export function NotificationBell({ className }: { className?: string }) {
  const { user } = useAuth();
  const count = useUnreadCount();
  if (!user) return null;
  return (
    <Link
      href={notificationsPath(user.role)}
      className={cn('relative p-2.5 text-soil hover:text-leaf', className)}
      aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
    >
      <Bell className="h-5 w-5" />
      <UnreadBadge count={count} className="absolute right-0.5 top-0.5" />
    </Link>
  );
}
