'use client';

import type { ReactNode } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { Boxes, CheckCheck, ClipboardCheck, Inbox, LayoutDashboard, Package, PlusSquare, Settings, Tractor, Shield } from 'lucide-react';
import { DashboardShell, type NavItem } from '@/components/layout/DashboardShell';

export { PageHeader } from '@/components/layout/DashboardShell';

const NAV: NavItem[] = [
  { href: '/farmer', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/farmer/products', label: 'My Products', icon: Package, exact: true },
  { href: '/farmer/products/new', label: 'Add Product', icon: PlusSquare, exact: true },
  { href: '/farmer/inventory', label: 'Inventory', icon: Boxes },
  { href: '/farmer/orders', label: 'Incoming Orders', icon: Inbox, exact: true },
  { href: '/farmer/orders/completed', label: 'Completed Orders', icon: CheckCheck },
  { href: '/farmer/onboarding', label: 'Verification', icon: ClipboardCheck },
  { href: '/farmer/farm', label: 'Farm Profile', icon: Tractor },
  { href: '/farmer/settings', label: 'Account Settings', icon: Settings },
];

// Product edit pages (/farmer/products/<id>) highlight "My Products".
const fallback = (pathname: string) => (pathname.startsWith('/farmer/products/') ? '/farmer/products' : undefined);

export function FarmerShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // An admin selling with the same account gets a way back to the admin panel.
  const nav = user?.role === 'admin' ? [...NAV, { href: '/admin', label: 'Back to admin', icon: Shield }] : NAV;
  return (
    <DashboardShell label="Farmer" nav={nav} fallbackActive={fallback}>
      {children}
    </DashboardShell>
  );
}
