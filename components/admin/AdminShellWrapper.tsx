'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Building2,
  CalendarDays,
  Flag,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react'
import { DashboardShell, type DashboardNavItem, type DashboardUser } from '@/components/layout/DashboardShell'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import type { AdminQueueCounts } from './admin-types'

export interface AdminShellWrapperProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  queues: AdminQueueCounts
  user?: DashboardUser | null
  demoMode?: boolean
  authorized?: boolean
  children: ReactNode
}

export function AdminShellWrapper({
  title,
  subtitle,
  actions,
  queues,
  user,
  demoMode = false,
  authorized = true,
  children,
}: AdminShellWrapperProps) {
  const router = useRouter()
  const [switching, setSwitching] = useState(false)

  const navItems: DashboardNavItem[] = [
    {
      href: '/admin',
      label: 'Overview',
      icon: <LayoutDashboard className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/admin/users',
      label: 'Users',
      icon: <Users className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/admin/clubs',
      label: 'Clubs & Hosts',
      icon: <Building2 className="size-4" strokeWidth={1.5} />,
      badgeCount: queues.pendingClubs + queues.pendingHosts,
      badgeLabel: 'pending verifications',
    },
    {
      href: '/admin/events',
      label: 'Events',
      icon: <CalendarDays className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/admin/finance',
      label: 'Finance',
      icon: <Wallet className="size-4" strokeWidth={1.5} />,
      badgeCount: queues.pendingPayouts,
      badgeLabel: 'pending payouts',
    },
    {
      href: '/admin/reports',
      label: 'Reports',
      icon: <Flag className="size-4" strokeWidth={1.5} />,
      badgeCount: queues.openReports,
      badgeLabel: 'open reports',
    },
    {
      href: '/admin/settings',
      label: 'Settings',
      icon: <Settings className="size-4" strokeWidth={1.5} />,
    },
  ]

  async function switchToDemoAdmin() {
    setSwitching(true)
    try {
      if (typeof document !== 'undefined') {
        document.cookie = 'ah_demo_user=demo-admin; path=/; max-age=604800; SameSite=Lax'
      }
      await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch-demo-role', role: 'admin' }),
      }).catch(() => {})
      router.refresh()
    } finally {
      setSwitching(false)
    }
  }

  return (
    <DashboardShell
      workspace="admin"
      title={title}
      subtitle={subtitle}
      navItems={navItems}
      actions={authorized ? actions : undefined}
      user={user}
      demoMode={demoMode}
    >
      {authorized ? (
        children
      ) : (
        <Panel className="w-full">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-[var(--warning)]" strokeWidth={1.5} />
            <div className="space-y-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--fg)]">
                  Administrator role required
                </h2>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  You are currently viewing Demo Mode as{' '}
                  <span className="font-medium text-[var(--fg)]">
                    {user?.name || 'Guest'} ({user?.role || 'attendee'})
                  </span>
                  . Switch to the seeded platform administrator persona to inspect queues, payouts, and live fee settings.
                </p>
              </div>
              <Button variant="inverted" loading={switching} onClick={switchToDemoAdmin}>
                Switch to Admin (Siddharth Rao)
              </Button>
            </div>
          </div>
        </Panel>
      )}
    </DashboardShell>
  )
}
