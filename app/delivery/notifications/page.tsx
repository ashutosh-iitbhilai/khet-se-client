'use client';

import { PageHeader } from '@/components/layout/DashboardShell';
import { NotificationList } from '@/features/notifications/NotificationList';

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" description="Updates about your deliveries and your account." />
      <NotificationList />
    </>
  );
}
