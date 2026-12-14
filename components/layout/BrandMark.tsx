import Link from 'next/link'
import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-[4px] border-2 border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)] shadow-[2px_2px_0_#0A0A0B] sm:size-7',
        className
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-3.5 sm:size-4">
        <path
          d="M16.5 6.5a6.5 6.5 0 1 0 1 9.5"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="15.5" cy="9.5" r="2" fill="currentColor" />
      </svg>
    </span>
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
        'inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--radius-card)] px-0.5 text-[var(--fg)] transition-opacity hover:opacity-90 sm:gap-2',
        className
      )}
    >
      <BrandMark />
      <span className="font-glitch-mark text-[17px] tracking-normal text-[var(--fg)] lowercase sm:text-[21px]">
        afterhours
      </span>
      {showCity ? (
        <span className="hidden rounded-[var(--radius-pill)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--acid)] uppercase sm:inline-flex">
          BOM
        </span>
      ) : null}
    </Link>
  )
}
