import Link from 'next/link'
import { BrandLogo } from './BrandMark'
import { Badge } from '@/components/ui/badge'

export interface SiteFooterProps {
  demoMode?: boolean
}

const EXPLORE_LINKS = [
  { href: '/', label: 'Reels' },
  { href: '/events', label: 'All Events' },
  { href: '/clubs', label: 'Mumbai Clubs' },
  { href: '/events?category=house_party', label: 'House Parties' },
  { href: '/promoter', label: 'Promoter Desk' },
]

const AREA_LINKS = [
  { href: '/events?area=Bandra+West', label: 'Bandra West' },
  { href: '/events?area=Lower+Parel', label: 'Lower Parel' },
  { href: '/events?area=Juhu', label: 'Juhu' },
  { href: '/events?area=Worli', label: 'Worli' },
  { href: '/events?area=Andheri', label: 'Andheri' },
]

const WORKSPACE_LINKS = [
  { href: '/host', label: 'Host Studio' },
  { href: '/club', label: 'Club Portal' },
  { href: '/account/tickets', label: 'My Tickets' },
  { href: '/auth', label: 'Sign In' },
]

export function SiteFooter({ demoMode = false }: SiteFooterProps) {
  return (
    <footer className="border-t border-[var(--line)] bg-[var(--bg)] pb-24 text-[var(--fg-muted)] md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div className="space-y-3">
            <BrandLogo showCity />
            <p className="max-w-xs text-sm leading-relaxed text-[var(--fg-muted)]">
              Mumbai club nights, VIP tables, and vetted house parties. Private street addresses stay
              sealed until your pass clears.
            </p>
            {demoMode ? (
              <div className="pt-1">
                <Badge variant="acid">Demo Mode · Sample Mumbai Catalog</Badge>
              </div>
            ) : null}
          </div>

          <div>
            <h3 className="font-mono text-xs font-bold tracking-wider text-[var(--fg)] uppercase">
              Discover
            </h3>
            <ul className="mt-3 grid gap-1">
              {EXPLORE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-[44px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--orange)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-xs font-bold tracking-wider text-[var(--fg)] uppercase">
              Neighbourhoods
            </h3>
            <ul className="mt-3 grid gap-1">
              {AREA_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-[44px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--orange)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-xs font-bold tracking-wider text-[var(--fg)] uppercase">
              Account &amp; Host
            </h3>
            <ul className="mt-3 grid gap-1">
              {WORKSPACE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-[44px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--orange)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/terms"
                  className="inline-flex min-h-[44px] items-center text-sm text-[var(--fg-muted)] transition-colors hover:text-[var(--orange)]"
                >
                  House Rules &amp; Refunds
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-[var(--line)] pt-5 font-mono text-xs text-[var(--fg-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} dwn2night Mumbai</p>
          <p>IST (Asia/Kolkata) · INR ₹</p>
        </div>
      </div>
    </footer>
  )
}
