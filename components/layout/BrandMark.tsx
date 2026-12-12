import Link from 'next/link'
import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={cn('size-6 shrink-0 text-[var(--accent)]', className)}
    >
      <circle cx="14" cy="14" r="11" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M17.5 7.5A7.2 7.2 0 0 0 11 19.8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M10.5 14h7M14 10.5v7"
        stroke="var(--fg)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function BrandLogo({
  href = '/',
  className,
  showCity = false,
}: {
  href?: string
  className?: string
  showCity?: boolean
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-sm)] px-1 text-[var(--fg)] transition-opacity hover:opacity-90',
        className
      )}
    >
      <BrandMark />
      <span className="font-display text-lg font-semibold tracking-tight lowercase">
        afterhours
      </span>
      {showCity ? (
        <span className="hidden rounded-[var(--radius-full)] border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)] sm:inline-flex">
          Mumbai
        </span>
      ) : null}
    </Link>
  )
}
