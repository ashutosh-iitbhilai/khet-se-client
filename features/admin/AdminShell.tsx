'use client';

import type { ReactNode } from 'react';
import { BadgeCheck, ChartColumn, LayoutDashboard, Mail, Package, ReceiptIndianRupee, ScrollText, ShoppingBag, ShoppingCart, Sprout, Truck, Users } from 'lucide-react';
import { DashboardShell, type NavItem } from '@/components/layout/DashboardShell';

const NAV: NavItem[] = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/analytics', label: 'Analytics', icon: ChartColumn },
  { href: '/admin/verification', label: 'Farmer Verification', icon: BadgeCheck },
  { href: '/admin/users', label: 'People', icon: Users },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/deliveries', label: 'Deliveries', icon: Truck },
  { href: '/admin/payments', label: 'Transactions', icon: ReceiptIndianRupee },
  { href: '/admin/audit', label: 'Audit Trail', icon: ScrollText },
  { href: '/admin/emails', label: 'Email Log', icon: Mail },
  // The same admin account can also sell and shop.
  { href: '/farmer', label: 'Sell (my farm)', icon: Sprout },
  { href: '/account', label: 'My orders', icon: Package },
  { href: '/products', label: 'Shop', icon: ShoppingCart },
];

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <DashboardShell label="Admin" nav={NAV}>
      {children}
    </DashboardShell>
  );
}
