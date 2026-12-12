'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bell,
  ChevronDown,
  Compass,
  MapPin,
  PlusCircle,
  Search,
  ShieldCheck,
  Ticket,
  UserRound,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { MUMBAI_AREAS as LIB_MUMBAI_AREAS } from '@/lib/types'
import { BrandLogo } from './BrandMark'

export const MUMBAI_AREAS = ['All Mumbai', ...LIB_MUMBAI_AREAS] as const

export const DEMO_ROLES = [
  { id: 'demo-attendee', value: 'attendee', label: 'Attendee', displayName: 'Aarav Mehta' },
  { id: 'demo-host', value: 'host', label: 'House Host', displayName: 'Ananya Verma' },
  { id: 'demo-club-owner', value: 'club_owner', label: 'Club Owner', displayName: 'Vikramaditya Oberoi' },
  { id: 'demo-promoter', value: 'promoter', label: 'Promoter', displayName: 'Kabir Malhotra' },
  { id: 'demo-staff', value: 'staff', label: 'Door Staff', displayName: 'Rohan Sawant' },
  { id: 'demo-admin', value: 'admin', label: 'Admin', displayName: 'Siddharth Rao' },
] as const

const DEMO_COOKIE_NAME = 'ah_demo_user'

export interface HeaderNotification {
  id: string
  title: string
  body?: string
  href?: string
  read: boolean
  createdAt?: string
}

export interface HeaderUser {
  id: string
  name: string
  email?: string
  avatar?: string | null
  role: string
}

export interface SiteHeaderProps {
  user?: HeaderUser | null
  demoMode?: boolean
  currentRole?: string
  notifications?: HeaderNotification[]
  selectedArea?: string
  onAreaChange?: (area: string) => void
  onRoleChange?: (role: string) => void
  onSearchSubmit?: (query: string) => void
}

const DESKTOP_NAV = [
  { href: '/events', label: 'Events' },
  { href: '/clubs', label: 'Clubs' },
  { href: '/host', label: 'Host' },
  { href: '/promoter', label: 'Promoters' },
] as const

const MOBILE_TABS = [
  { href: '/events', label: 'Discover', Icon: Compass },
  { href: '/account/tickets', label: 'Tickets', Icon: Ticket },
  { href: '/host', label: 'Host', Icon: PlusCircle },
  { href: '/account/bookings', label: 'Profile', Icon: UserRound },
] as const

export function SiteHeader({
  user = null,
  demoMode = false,
  currentRole,
  notifications = [],
  selectedArea = 'All Mumbai',
  onAreaChange,
  onRoleChange,
  onSearchSubmit,
}: SiteHeaderProps) {
  const pathname = usePathname()
  const router = useRouter()

  const [query, setQuery] = useState('')
  const [area, setArea] = useState(selectedArea)
  const [role, setRole] = useState(currentRole || user?.role || 'attendee')
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [roleMenuOpen, setRoleMenuOpen] = useState(false)
  const [items, setItems] = useState<HeaderNotification[]>(notifications)

  const notifRef = useRef<HTMLDivElement>(null)
  const roleRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setArea(selectedArea)
  }, [selectedArea])

  useEffect(() => {
    setItems(notifications)
  }, [notifications])

  useEffect(() => {
    if (currentRole) setRole(currentRole)
    else if (user?.role) setRole(user.role)
    else if (demoMode && typeof document !== 'undefined') {
      const match = document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${DEMO_COOKIE_NAME}=`))
      const personaId = match ? decodeURIComponent(match.split('=')[1] || '') : ''
      const persona = DEMO_ROLES.find((r) => r.id === personaId)
      if (persona) setRole(persona.value)
    }
  }, [currentRole, user?.role, demoMode])

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false)
      if (roleRef.current && !roleRef.current.contains(target)) setRoleMenuOpen(false)
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setNotifOpen(false)
        setRoleMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [])

  const unreadCount = items.filter((item) => !item.read).length
  const activePersona = DEMO_ROLES.find((r) => r.value === role) ?? DEMO_ROLES[0]
  const roleLabel = activePersona.label
  const effectiveUser: HeaderUser | null =
    user ??
    (demoMode
      ? {
          id: activePersona.id,
          name: activePersona.displayName,
          role: activePersona.value,
        }
      : null)

  function handleSearch(e: FormEvent) {
    e.preventDefault()
    const trimmed = query.trim()
    if (onSearchSubmit) {
      onSearchSubmit(trimmed)
      return
    }
    const params = new URLSearchParams()
    if (trimmed) params.set('q', trimmed)
    if (area && area !== 'All Mumbai') params.set('area', area)
    const qs = params.toString()
    router.push(qs ? `/events?${qs}` : '/events')
    setMobileSearchOpen(false)
  }

  function handleAreaSelect(nextArea: string) {
    setArea(nextArea)
    if (onAreaChange) {
      onAreaChange(nextArea)
      return
    }
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (nextArea !== 'All Mumbai') params.set('area', nextArea)
    const qs = params.toString()
    router.push(qs ? `/events?${qs}` : '/events')
  }

  async function handleRoleSwitch(nextRole: string) {
    const persona = DEMO_ROLES.find((r) => r.value === nextRole) ?? DEMO_ROLES[0]
    setRole(persona.value)
    setRoleMenuOpen(false)
    if (typeof document !== 'undefined') {
      document.cookie = `${DEMO_COOKIE_NAME}=${encodeURIComponent(persona.id)}; path=/; max-age=604800; SameSite=Lax`
    }
    if (onRoleChange) {
      onRoleChange(persona.value)
      return
    }
    try {
      await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch-demo-role', role: persona.value }),
      })
    } catch {
      // Cookie fallback already recorded for demo switcher
    }
    router.refresh()
  }

  async function markAllRead() {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })))
    try {
      await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark-notifications-read' }),
      })
    } catch {
      // Optimistic state retained
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 lg:gap-6">
            <BrandLogo showCity />
            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {DESKTOP_NAV.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href === '/events' && (pathname === '/' || pathname.startsWith('/event'))) ||
                  (item.href !== '/events' && pathname.startsWith(item.href))
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] px-3 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[var(--bg-raised)] text-[var(--fg)]'
                        : 'text-[var(--fg-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]'
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Desktop live search */}
            <form onSubmit={handleSearch} className="relative hidden items-center lg:flex">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 size-4 text-[var(--fg-muted)]"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Mumbai..."
                aria-label="Search Mumbai events and clubs"
                className="min-h-[44px] w-48 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] pr-9 pl-9 text-sm text-[var(--fg)] placeholder:text-[var(--fg-muted)]/60 transition-colors hover:border-[var(--border-bright)] focus:w-60 focus:border-[var(--accent)]"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1 inline-flex size-9 items-center justify-center rounded-[var(--radius-sm)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              ) : null}
            </form>

            {/* Mobile search trigger */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-expanded={mobileSearchOpen}
              aria-label="Toggle search"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] transition-colors hover:border-[var(--border-bright)] hover:text-[var(--fg)] lg:hidden"
            >
              {mobileSearchOpen ? (
                <X aria-hidden="true" className="size-4" />
              ) : (
                <Search aria-hidden="true" className="size-4" />
              )}
            </button>

            {/* Mumbai area selector */}
            <div className="relative hidden lg:flex">
              <MapPin
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--accent)]"
              />
              <select
                aria-label="Select Mumbai neighbourhood"
                value={area}
                onChange={(e) => handleAreaSelect(e.target.value)}
                className="min-h-[44px] appearance-none rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] py-2 pr-8 pl-9 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--border-bright)]"
              >
                {MUMBAI_AREAS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-[var(--fg-muted)]"
              />
            </div>

            {/* Notifications popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-expanded={notifOpen}
                aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
                className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] transition-colors hover:border-[var(--border-bright)] hover:text-[var(--fg)]"
              >
                <Bell aria-hidden="true" className="size-4" />
                {unreadCount > 0 ? (
                  <span className="num absolute top-1.5 right-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold leading-4 text-[var(--fg)]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div
                  role="dialog"
                  aria-label="Recent notifications"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-[var(--radius-md)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-3 shadow-[0_18px_48px_oklch(0_0_0/0.7)]"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                    <span className="text-sm font-semibold text-[var(--fg)]">Notifications</span>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="min-h-[32px] px-2 text-xs font-medium text-[var(--accent-glow)] hover:underline"
                      >
                        Mark all read
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-2 grid max-h-72 gap-1 overflow-y-auto">
                    {items.length > 0 ? (
                      items.map((item) => (
                        <Link
                          key={item.id}
                          href={item.href || '/account/tickets'}
                          onClick={() => setNotifOpen(false)}
                          className={cn(
                            'grid gap-0.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-raised)]',
                            !item.read && 'bg-[var(--accent-soft)]'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--fg)]">{item.title}</span>
                            {!item.read ? (
                              <span className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                            ) : null}
                          </div>
                          {item.body ? (
                            <span className="text-xs text-[var(--fg-muted)]">{item.body}</span>
                          ) : null}
                        </Link>
                      ))
                    ) : (
                      <p className="py-6 text-center text-xs text-[var(--fg-muted)]">
                        No recent alerts. Ticket drops and RSVP approvals show up here.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Demo role switcher pill */}
            {demoMode ? (
              <div ref={roleRef} className="relative hidden lg:block">
                <button
                  type="button"
                  onClick={() => setRoleMenuOpen((v) => !v)}
                  aria-expanded={roleMenuOpen}
                  aria-label="Switch demo role"
                  className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-full)] border border-[color-mix(in_oklch,var(--accent)_40%,var(--border))] bg-[var(--accent-soft)] px-3 text-xs font-medium text-[oklch(0.88_0.14_295)] transition-colors hover:border-[var(--accent)]"
                >
                  <ShieldCheck aria-hidden="true" className="size-3.5" />
                  <span>Demo: {roleLabel}</span>
                  <ChevronDown aria-hidden="true" className="size-3.5" />
                </button>
                {roleMenuOpen ? (
                  <div
                    role="menu"
                    aria-label="Demo role options"
                    className="absolute right-0 mt-2 w-48 rounded-[var(--radius-md)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-1.5 shadow-[0_18px_48px_oklch(0_0_0/0.7)]"
                  >
                    <p className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--fg-muted)]">
                      Preview workspace role
                    </p>
                    {DEMO_ROLES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={role === opt.value}
                        onClick={() => handleRoleSwitch(opt.value)}
                        className={cn(
                          'flex min-h-[40px] w-full items-center justify-between rounded-[var(--radius-sm)] px-2.5 text-left text-sm transition-colors',
                          role === opt.value
                            ? 'bg-[var(--bg-raised)] font-medium text-[var(--fg)]'
                            : 'text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]'
                        )}
                      >
                        <span>{opt.label}</span>
                        {role === opt.value ? (
                          <Badge variant="accent" className="px-1.5 py-0 text-[10px]">
                            Active
                          </Badge>
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* User Avatar / Sign in */}
            {effectiveUser ? (
              <Link
                href="/account/bookings"
                aria-label={`Account for ${effectiveUser.name}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-full)] border border-[var(--border)] bg-[var(--bg-elevated)] pr-3 pl-1 transition-colors hover:border-[var(--border-bright)]"
              >
                <Avatar src={effectiveUser.avatar} name={effectiveUser.name} size="sm" />
                <span className="hidden max-w-28 truncate text-sm font-medium text-[var(--fg)] xl:inline">
                  {effectiveUser.name}
                </span>
              </Link>
            ) : (
              <Link
                href="/auth"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--accent-glow)]"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>

        {/* Expandable mobile / tablet search & area bar */}
        {mobileSearchOpen ? (
          <div className="border-t border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 lg:hidden">
            <form onSubmit={handleSearch} className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <div className="relative flex items-center">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 size-4 text-[var(--fg-muted)]"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search events, clubs, DJs..."
                  aria-label="Search Mumbai events and clubs"
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] pr-3 pl-9 text-sm text-[var(--fg)] placeholder:text-[var(--fg-muted)]/60"
                />
              </div>
              <select
                aria-label="Select Mumbai neighbourhood"
                value={area}
                onChange={(e) => handleAreaSelect(e.target.value)}
                className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 text-sm text-[var(--fg)] sm:hidden"
              >
                {MUMBAI_AREAS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)]"
              >
                Search
              </button>
            </form>
          </div>
        ) : null}
      </header>

      {/* Mobile fixed bottom tab bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[var(--border)] bg-[var(--bg)] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {MOBILE_TABS.map(({ href, label, Icon }) => {
          const active =
            pathname === href ||
            (href === '/events' && (pathname === '/' || pathname.startsWith('/event'))) ||
            (href !== '/events' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors',
                active ? 'text-[var(--fg)]' : 'text-[var(--fg-muted)]'
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn('size-5', active && 'text-[var(--accent)]')}
                strokeWidth={1.75}
              />
              <span>{label}</span>
            </Link>
          )
        })}
      </nav>
    </>
  )
}
