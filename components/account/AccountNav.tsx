'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Heart, ReceiptText, Ticket, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

const ACCOUNT_TABS = [
  { href: '/account/tickets', label: 'Tickets', Icon: Ticket },
  { href: '/account/bookings', label: 'Profile', Icon: ReceiptText },
  { href: '/account/favorites', label: 'Saved', Icon: Heart },
  { href: '/account/following', label: 'Following', Icon: Users },
] as const

export function AccountNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Account navigation"
      className="mb-5 flex items-center gap-2 overflow-x-auto border-b border-[var(--line)] pb-3"
    >
      {ACCOUNT_TABS.map(({ href, label, Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[var(--radius-card)] border-2 px-3.5 text-xs font-bold uppercase transition-colors',
              active
                ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)] shadow-[3px_3px_0_#000]'
                : 'border-[var(--border-bright)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            <span>{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
