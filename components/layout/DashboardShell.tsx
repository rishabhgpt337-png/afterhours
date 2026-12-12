'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ChevronDown,
  Megaphone,
  Menu,
  Shield,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { BrandLogo } from './BrandMark'

export type DashboardWorkspace = 'host' | 'club' | 'promoter' | 'admin'

export interface DashboardNavItem {
  href: string
  label: string
  icon?: ReactNode
  badgeCount?: number
  badgeLabel?: string
}

export interface DashboardUser {
  name: string
  email?: string
  avatar?: string | null
  role?: string
}

export interface DashboardShellProps {
  workspace: DashboardWorkspace
  title: string
  subtitle?: string
  navItems: DashboardNavItem[]
  actions?: ReactNode
  user?: DashboardUser | null
  demoMode?: boolean
  children: ReactNode
}

const WORKSPACES: Array<{
  id: DashboardWorkspace
  label: string
  href: string
  Icon: typeof CalendarDays
}> = [
  { id: 'host', label: 'Host studio', href: '/host', Icon: CalendarDays },
  { id: 'club', label: 'Club portal', href: '/club', Icon: Building2 },
  { id: 'promoter', label: 'Promoter desk', href: '/promoter', Icon: Megaphone },
  { id: 'admin', label: 'Admin console', href: '/admin', Icon: Shield },
]

export function DashboardShell({
  workspace,
  title,
  subtitle,
  navItems,
  actions,
  user,
  demoMode = false,
  children,
}: DashboardShellProps) {
  const pathname = usePathname()
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const currentWs = WORKSPACES.find((w) => w.id === workspace) ?? WORKSPACES[0]

  const sidebarBody = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      <div className="px-3 pt-4 pb-3">
        <BrandLogo href="/" />
      </div>

      {/* Workspace switcher */}
      <div className="relative px-3 pb-4">
        <button
          type="button"
          onClick={() => setSwitcherOpen((v) => !v)}
          aria-expanded={switcherOpen}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--border-bright)]"
        >
          <span className="flex items-center gap-2 truncate">
            <currentWs.Icon aria-hidden="true" className="size-4 text-[var(--fg-muted)]" strokeWidth={1.5} />
            <span className="truncate">{currentWs.label}</span>
          </span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-[var(--fg-muted)]" />
        </button>

        {switcherOpen ? (
          <div className="mt-1.5 grid gap-0.5 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-1">
            {WORKSPACES.map(({ id, label, href, Icon }) => (
              <Link
                key={id}
                href={href}
                onClick={() => {
                  setSwitcherOpen(false)
                  onNavigate?.()
                }}
                className={cn(
                  'flex min-h-[40px] items-center gap-2.5 rounded-[6px] px-2.5 text-sm transition-colors',
                  id === workspace
                    ? 'bg-[var(--bg-raised)] font-medium text-[var(--fg)]'
                    : 'text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]'
                )}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
                <span>{label}</span>
              </Link>
            ))}
            <div className="my-1 border-t border-[var(--border)]" />
            <Link
              href="/events"
              onClick={() => {
                setSwitcherOpen(false)
                onNavigate?.()
              }}
              className="flex min-h-[40px] items-center gap-2.5 rounded-[6px] px-2.5 text-sm text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]"
            >
              <ArrowLeft aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
              <span>Back to Afterhours</span>
            </Link>
          </div>
        ) : null}
      </div>

      {/* Navigation items */}
      <nav aria-label="Workspace navigation" className="grid gap-1 px-3">
        {navItems.map((item) => {
          const exactRoot = item.href === `/${workspace}`
          const active = exactRoot
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`)
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[44px] items-center justify-between gap-2.5 rounded-[var(--radius-sm)] px-3 text-sm transition-colors',
                active
                  ? 'bg-[var(--bg-raised)] font-medium text-[var(--fg)]'
                  : 'text-[var(--fg-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]'
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {item.icon ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'shrink-0',
                      active ? 'text-[var(--fg)]' : 'text-[var(--fg-muted)]'
                    )}
                  >
                    {item.icon}
                  </span>
                ) : null}
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badgeCount === 'number' && item.badgeCount > 0 ? (
                <span
                  aria-label={item.badgeLabel ? `${item.badgeCount} ${item.badgeLabel}` : undefined}
                  className="num rounded-[var(--radius-full)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg)]"
                >
                  {item.badgeCount}
                </span>
              ) : null}
            </Link>
          )
        })}
      </nav>

      {/* Sidebar footer */}
      <div className="mt-auto grid gap-3 border-t border-[var(--border)] p-3">
        {demoMode ? (
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <span className="flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
              <Sparkles aria-hidden="true" className="size-3.5 text-[var(--warning)]" />
              <span>Demo data</span>
            </span>
            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
              Sandbox
            </Badge>
          </div>
        ) : null}

        {user ? (
          <div className="flex items-center gap-2.5 px-1">
            <Avatar src={user.avatar} name={user.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[var(--fg)]">{user.name}</p>
              <p className="truncate text-xs text-[var(--fg-muted)]">
                {user.role || currentWs.label}
              </p>
            </div>
          </div>
        ) : (
          <Link
            href="/events"
            onClick={onNavigate}
            className="flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] px-2 text-sm text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>Back to Afterhours</span>
          </Link>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop 232px sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-[232px] md:flex-col md:border-r md:border-[var(--border)] md:bg-[var(--bg)]">
        {sidebarBody()}
      </aside>

      {/* Mobile 48px top bar + slide-over navigation sheet */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-[var(--border)] bg-[var(--bg)] px-3 md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open workspace navigation"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--fg)] hover:bg-[var(--bg-elevated)]"
              >
                <Menu aria-hidden="true" className="size-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[260px] bg-[var(--bg)] p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>{currentWs.label} navigation</SheetTitle>
              </SheetHeader>
              {sidebarBody(() => setMobileOpen(false))}
            </SheetContent>
          </Sheet>
          <span className="truncate text-sm font-semibold text-[var(--fg)]">{title}</span>
        </div>

        <div className="flex items-center gap-2">
          {demoMode ? (
            <Badge variant="warning" className="text-[11px]">
              Demo data
            </Badge>
          ) : null}
        </div>
      </header>

      {/* Workspace main canvas */}
      <div className="md:pl-[232px]">
        <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--fg)]">
                  {title}
                </h1>
                {demoMode ? (
                  <Badge variant="warning" className="hidden md:inline-flex">
                    Demo data
                  </Badge>
                ) : null}
              </div>
              {subtitle ? (
                <p className="mt-1 text-sm text-[var(--fg-muted)]">{subtitle}</p>
              ) : null}
            </div>
            {actions ? (
              <div className="flex flex-wrap items-center gap-2">{actions}</div>
            ) : null}
          </div>

          <div className="pt-6">{children}</div>
        </div>
      </div>
    </div>
  )
}
