'use client';

import type { ReactNode } from 'react';
import { Bell, Bike, History, Shield, UserRound } from 'lucide-react';
import { DashboardShell, type NavItem } from '@/components/layout/DashboardShell';
import { useAuth } from '@/features/auth/AuthProvider';

const NAV: NavItem[] = [
  { href: '/delivery', label: 'Deliveries', icon: Bike, exact: true },
  { href: '/delivery/history', label: 'History & earnings', icon: History },
  { href: '/delivery/profile', label: 'Profile & vehicle', icon: UserRound },
  { href: '/delivery/notifications', label: 'Notifications', icon: Bell },
];

/** Delivery partner area. An admin opening it gets a way back to the admin panel. */
export function PartnerShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const nav = user?.role === 'admin' ? [...NAV, { href: '/admin', label: 'Back to admin', icon: Shield }] : NAV;
  return (
    <DashboardShell label="Delivery partner" nav={nav}>
      {children}
    </DashboardShell>
  );
}
