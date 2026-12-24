'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bell,
  ChevronDown,
  Compass,
  Clapperboard,
  MapPin,
  PlusCircle,
  Search,
  ShieldCheck,
  Ticket,
  UserRound,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { triggerHaptic } from '@/lib/haptics'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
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
  { href: '/', label: 'Reels' },
  { href: '/events', label: 'Explore' },
  { href: '/clubs', label: 'Clubs' },
  { href: '/host', label: 'Host' },
  { href: '/promoter', label: 'Promoters' },
] as const

export const MOBILE_TABS = [
  { href: '/', label: 'Reels', Icon: Clapperboard },
  { href: '/events', label: 'Explore', Icon: Compass },
  { href: '/account/tickets', label: 'Tickets', Icon: Ticket },
  { href: '/host', label: 'Host', Icon: PlusCircle },
  { href: '/account/bookings', label: 'Profile', Icon: UserRound },
] as const

export function MobileBottomTabBar({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--border-bright)] bg-[#0A0A0B]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {MOBILE_TABS.map(({ href, label, Icon }) => {
        const isReels = href === '/' && (pathname === '/' || pathname.startsWith('/reels'))
        const isDiscover =
          href === '/events' &&
          (pathname === '/discover' ||
            pathname === '/events' ||
            pathname.startsWith('/event') ||
            pathname.startsWith('/clubs'))
        const isHost =
          href === '/host' &&
          (pathname.startsWith('/host') ||
            (pathname === '/club' || pathname.startsWith('/club/')) ||
            pathname.startsWith('/promoter') ||
            pathname.startsWith('/admin') ||
            pathname.startsWith('/create'))
        const isTickets =
          href === '/account/tickets' &&
          (pathname.startsWith('/account/tickets') || pathname === '/tickets')
        const isProfile =
          href === '/account/bookings' &&
          (pathname.startsWith('/account/bookings') ||
            pathname.startsWith('/account/favorites') ||
            pathname.startsWith('/account/following') ||
            pathname === '/profile' ||
            pathname.startsWith('/auth'))
        const active = isReels || isDiscover || isHost || isTickets || isProfile

        return (
          <Link
            key={href}
            href={href}
            onClick={() => triggerHaptic('tap')}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold tracking-normal transition-colors',
              active ? 'text-[var(--orange)]' : 'text-[var(--fg-muted)]'
            )}
          >
            {active ? (
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-4 h-[3px] rounded-b-full bg-[var(--orange)]"
              />
            ) : null}
            <Icon
              aria-hidden="true"
              className={cn('size-5 transition-transform duration-150', active && 'scale-110')}
              strokeWidth={active ? 2.4 : 1.8}
            />
            <span>{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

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
  const pathname = usePathname() || '/'
  const router = useRouter()

  const [query, setQuery] = useState('')
  const [area, setArea] = useState(selectedArea)
  const [role, setRole] = useState(currentRole || user?.role || 'attendee')
  const [locationSheetOpen, setLocationSheetOpen] = useState(false)
  const [notifSheetOpen, setNotifSheetOpen] = useState(false)
  const [roleMenuOpen, setRoleMenuOpen] = useState(false)
  const [items, setItems] = useState<HeaderNotification[]>(notifications)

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
      if (roleRef.current && !roleRef.current.contains(target)) setRoleMenuOpen(false)
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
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
    setLocationSheetOpen(false)
    if (onSearchSubmit) {
      onSearchSubmit(trimmed)
      return
    }
    const params = new URLSearchParams()
    if (trimmed) params.set('q', trimmed)
    if (area && area !== 'All Mumbai') params.set('area', area)
    const qs = params.toString()
    router.push(qs ? `/events?${qs}` : '/events')
  }

  function handleAreaSelect(nextArea: string) {
    triggerHaptic('tap')
    setArea(nextArea)
    setLocationSheetOpen(false)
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
      // Cookie fallback already recorded
    }
    // Remount user-specific client state when switching demo identities.
    window.location.reload()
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

  const shortArea = area === 'All Mumbai' ? 'Mumbai' : area.split(' ')[0]

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[#0A0A0B]/95 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3 lg:gap-6">
            <BrandLogo showCity />
            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {DESKTOP_NAV.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href === '/events' && (pathname === '/discover' || pathname.startsWith('/event'))) ||
                  (item.href === '/' && pathname.startsWith('/reels')) ||
                  (item.href !== '/events' && item.href !== '/' && pathname.startsWith(item.href))
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-[44px] items-center rounded-[var(--radius-card)] px-3 text-sm font-semibold transition-colors',
                      active
                        ? 'bg-[var(--bg-raised)] text-[var(--orange)]'
                        : 'text-[var(--fg-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]'
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
                className="min-h-[44px] w-48 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] pr-9 pl-9 text-base text-[var(--fg)] placeholder:text-[var(--fg-muted)]/60 transition-colors focus:w-60 focus:border-[var(--orange)]"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1 inline-flex size-9 items-center justify-center rounded-[var(--radius-card)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              ) : null}
            </form>

            {/* Location + Search chip (opens bottom sheet on phone/tablet, or area select on desktop) */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap')
                setLocationSheetOpen(true)
              }}
              aria-label={`Selected area: ${area}. Tap to change neighbourhood or search`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-bold tracking-wide text-[var(--fg)] uppercase transition-colors hover:border-[var(--acid)] sm:gap-1.5 sm:px-3 sm:text-xs"
            >
              <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-[var(--orange)]" />
              <span className="max-w-[58px] truncate font-mono sm:max-w-[84px]">{shortArea}</span>
              <ChevronDown aria-hidden="true" className="size-3 text-[var(--fg-muted)]" />
            </button>

            {/* Notifications trigger -> bottom sheet on mobile */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap')
                setNotifSheetOpen(true)
              }}
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
              className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] transition-colors hover:border-[var(--border-bright)] hover:text-[var(--fg)]"
            >
              <Bell aria-hidden="true" className="size-4" />
              {unreadCount > 0 ? (
                <span className="num absolute top-1.5 right-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[var(--orange)] px-1 text-[10px] font-bold leading-4 text-[var(--ink)]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              ) : null}
            </button>

            {/* Demo role switcher pill (desktop) */}
            {demoMode ? (
              <div ref={roleRef} className="relative hidden lg:block">
                <button
                  type="button"
                  onClick={() => setRoleMenuOpen((v) => !v)}
                  aria-expanded={roleMenuOpen}
                  aria-label="Switch demo role"
                  className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-pill)] border border-[var(--acid)]/50 bg-[var(--acid)]/10 px-3 font-mono text-xs font-semibold text-[var(--acid)] transition-colors hover:border-[var(--acid)]"
                >
                  <ShieldCheck aria-hidden="true" className="size-3.5" />
                  <span>Demo: {roleLabel}</span>
                  <ChevronDown aria-hidden="true" className="size-3.5" />
                </button>
                {roleMenuOpen ? (
                  <div
                    role="menu"
                    aria-label="Demo role options"
                    className="absolute right-0 mt-2 w-52 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-flyer)]"
                  >
                    <p className="px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--fg-muted)] uppercase">
                      Switch Demo Role
                    </p>
                    {DEMO_ROLES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={role === opt.value}
                        onClick={() => handleRoleSwitch(opt.value)}
                        className={cn(
                          'flex min-h-[40px] w-full items-center justify-between rounded-[4px] px-2.5 text-left text-sm transition-colors',
                          role === opt.value
                            ? 'bg-[var(--bg-raised)] font-semibold text-[var(--fg)]'
                            : 'text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]'
                        )}
                      >
                        <span>{opt.label}</span>
                        {role === opt.value ? (
                          <Badge variant="acid" className="px-1.5 py-0 text-[10px]">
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
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] pr-1.5 pl-1 transition-colors hover:border-[var(--orange)] xl:pr-3"
              >
                <Avatar src={demoMode ? null : effectiveUser.avatar} name={effectiveUser.name} size="sm" />
                <span className="hidden max-w-28 truncate text-sm font-semibold text-[var(--fg)] xl:inline">
                  {effectiveUser.name}
                </span>
              </Link>
            ) : (
              <Link
                href="/auth"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-3.5 text-sm font-bold text-[var(--ink)] shadow-[3px_3px_0_#000] transition-colors hover:bg-[#FF7442]"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Location + Quick Search Bottom Sheet */}
      <Sheet open={locationSheetOpen} onOpenChange={setLocationSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Pick Mumbai Hood</SheetTitle>
            <SheetDescription>
              Jump straight to flyers in Bandra, Lower Parel, Worli, Juhu, or search any artist &amp; club.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--fg-muted)]"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search DJs, clubs, house parties..."
                aria-label="Search Mumbai events and clubs"
                className="min-h-[48px] w-full rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] pr-3 pl-10 text-base text-[var(--fg)] placeholder:text-[var(--fg-muted)]/60"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-4 text-sm font-bold text-[var(--ink)] shadow-[3px_3px_0_#000]"
            >
              Go
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
            {MUMBAI_AREAS.map((item) => {
              const selected = area === item
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => handleAreaSelect(item)}
                  className={cn(
                    'flex min-h-[46px] items-center justify-between rounded-[var(--radius-card)] border px-3 text-left text-sm font-semibold transition-colors',
                    selected
                      ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)] shadow-[3px_3px_0_#000]'
                      : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--orange)]'
                  )}
                >
                  <span className="truncate">{item}</span>
                  {selected ? <MapPin aria-hidden="true" className="size-4 shrink-0" /> : null}
                </button>
              )
            })}
          </div>
        </SheetContent>
      </Sheet>

      {/* Notifications Bottom Sheet */}
      <Sheet open={notifSheetOpen} onOpenChange={setNotifSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <div className="flex items-center justify-between gap-3">
              <SheetTitle>Alerts &amp; Drops</SheetTitle>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="min-h-[44px] px-2 font-mono text-xs font-bold text-[var(--acid)] uppercase hover:underline"
                >
                  Mark all read
                </button>
              ) : null}
            </div>
            <SheetDescription>
              Guestlist approvals, ticket confirmations, and door updates.
            </SheetDescription>
          </SheetHeader>

          <div className="grid max-h-[55dvh] gap-2 overflow-y-auto pb-2">
            {items.length > 0 ? (
              items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href || '/account/tickets'}
                  onClick={() => setNotifSheetOpen(false)}
                  className={cn(
                    'grid gap-1 rounded-[var(--radius-card)] border p-3.5 transition-colors',
                    !item.read
                      ? 'border-[var(--orange)]/60 bg-[var(--orange)]/10'
                      : 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--border-bright)]'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--fg)]">{item.title}</span>
                    {!item.read ? (
                      <span className="size-2 shrink-0 rounded-full bg-[var(--orange)]" />
                    ) : null}
                  </div>
                  {item.body ? (
                    <span className="text-sm text-[var(--fg-muted)]">{item.body}</span>
                  ) : null}
                </Link>
              ))
            ) : (
              <p className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-bright)] py-8 text-center text-sm text-[var(--fg-muted)]">
                No recent alerts. Ticket drops and RSVP approvals land here.
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <MobileBottomTabBar pathname={pathname} />
    </>
  )
}
