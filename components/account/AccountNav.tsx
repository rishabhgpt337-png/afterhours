'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Heart, ReceiptText, Ticket, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

const ACCOUNT_TABS = [
  { href: '/account/tickets', label: 'My Tickets', Icon: Ticket },
  { href: '/account/bookings', label: 'Bookings & Profile', Icon: ReceiptText },
  { href: '/account/favorites', label: 'Saved Events', Icon: Heart },
  { href: '/account/following', label: 'Following', Icon: Users },
] as const

export function AccountNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Account navigation"
      className="mb-6 flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border)] pb-3"
    >
      {ACCOUNT_TABS.map(({ href, label, Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[var(--radius-sm)] border px-3.5 text-sm font-medium transition-colors',
              active
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                : 'border-transparent bg-transparent text-[var(--fg-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]'
            )}
          >
            <Icon
              aria-hidden="true"
              className={cn('size-4', active ? 'text-[var(--accent-glow)]' : 'text-[var(--fg-muted)]')}
            />
            <span>{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
