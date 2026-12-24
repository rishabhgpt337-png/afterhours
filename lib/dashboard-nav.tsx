import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  Gift,
  Plus,
  ShieldCheck,
} from 'lucide-react'
import type { DashboardNavItem } from '@/components/layout/DashboardShell'

export function getHostNavItems(pendingCount = 0): DashboardNavItem[] {
  return [
    {
      href: '/host',
      label: 'Overview',
      icon: <CalendarDays className="size-4" strokeWidth={1.5} />,
    },
    { href: '/host/analytics', label: 'Analytics', icon: <BarChart3 className="size-4" strokeWidth={1.5} /> },
    { href: '/host/safety', label: 'Host verification', icon: <Gift className="size-4" /> },
    { href: '/host/rewards', label: 'Rewards', icon: <Gift className="size-4" strokeWidth={1.5} /> },
    {
      href: '/host/events/new',
      label: 'Create Event',
      icon: <Plus className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/host/approvals',
      label: 'Requests',
      icon: <ClipboardCheck className="size-4" strokeWidth={1.5} />,
      badgeCount: pendingCount,
      badgeLabel: 'pending requests',
    },
  ]
}

export function getClubNavItems(vipPendingCount = 0): DashboardNavItem[] {
  return [
    {
      href: '/club',
      label: 'Overview',
      icon: <Building2 className="size-4" strokeWidth={1.5} />,
      badgeCount: vipPendingCount,
      badgeLabel: 'pending VIP requests',
    },
    {
      href: '/club/analytics',
      label: 'Analytics',
      icon: <BarChart3 className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/club/payouts',
      label: 'Payouts & Staff',
      icon: <CreditCard className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/club/onboarding',
      label: 'Venue & KYC',
      icon: <ShieldCheck className="size-4" strokeWidth={1.5} />,
    },
  ]
}
