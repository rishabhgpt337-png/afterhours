import Link from 'next/link'
import { BrandLogo } from './BrandMark'
import { Badge } from '@/components/ui/badge'

export interface SiteFooterProps {
  demoMode?: boolean
}

const EXPLORE_LINKS = [
  { href: '/events', label: 'Upcoming Events' },
  { href: '/clubs', label: 'Verified Clubs' },
  { href: '/events?category=house_party', label: 'House Parties' },
  { href: '/promoter', label: 'Promoters' },
]

const AREA_LINKS = [
  { href: '/events?area=Bandra+West', label: 'Bandra West' },
  { href: '/events?area=Lower+Parel', label: 'Lower Parel' },
  { href: '/events?area=Juhu', label: 'Juhu' },
  { href: '/events?area=Worli', label: 'Worli' },
  { href: '/events?area=Andheri', label: 'Andheri' },
]

const WORKSPACE_LINKS = [
  { href: '/host', label: 'Host Dashboard' },
  { href: '/club', label: 'Club Partner Portal' },
  { href: '/promoter', label: 'Promoter Network' },
  { href: '/account/tickets', label: 'My Tickets' },
]

const POLICY_LINKS = [
  { href: '/terms', label: 'Terms & House Rules' },
  { href: '/terms#refunds', label: 'Refund Policy' },
  { href: '/account/bookings', label: 'Order History' },
  { href: '/auth', label: 'Sign In' },
]

export function SiteFooter({ demoMode = false }: SiteFooterProps) {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div className="space-y-4">
            <BrandLogo showCity />
            <p className="max-w-xs text-sm leading-relaxed text-[var(--fg-muted)]">
              Curated club nights, VIP tables, and vetted house parties across Mumbai. Exact private
              addresses stay protected until pass confirmation.
            </p>
            {demoMode ? (
              <div className="pt-1">
                <Badge variant="warning">Demo mode · Sample Mumbai catalog &amp; test INR flow</Badge>
              </div>
            ) : null}
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">Discover</h3>
            <ul className="mt-3 grid gap-1.5">
              {EXPLORE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-[36px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">Mumbai Areas</h3>
            <ul className="mt-3 grid gap-1.5">
              {AREA_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-[36px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">Workspaces</h3>
            <ul className="mt-3 grid gap-1.5">
              {WORKSPACE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-[36px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">Support</h3>
            <ul className="mt-3 grid gap-1.5">
              {POLICY_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-[36px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-[var(--border)] pt-6 text-xs text-[var(--fg-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} Afterhours Mumbai. All rights reserved.</p>
          <p>All schedules shown in IST (Asia/Kolkata).</p>
        </div>
      </div>
    </footer>
  )
}
