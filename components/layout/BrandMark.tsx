import Link from 'next/link'
import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FF0088] text-[#08080A] ring-1 ring-white/15 sm:size-8',
        className
      )}
    >
      <span className="font-sans text-[12px] font-extrabold tracking-tighter">d2n*</span>
    </span>
  )
}

export function BrandSparkle({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="currentColor"
      className={cn('inline-block size-3 shrink-0 text-[#FF0088]', className)}
    >
      <path d="M8 0.5L9.4 6.6L15.5 8L9.4 9.4L8 15.5L6.6 9.4L0.5 8L6.6 6.6L8 0.5Z" />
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
        'group inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[var(--radius-card)] px-0.5 text-[var(--fg)] transition-opacity hover:opacity-90',
        className
      )}
    >
      <span className="relative inline-flex items-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        >
          <BrandMark className="size-8 opacity-0 sm:size-9" />
        </span>
        <span className="relative z-10 inline-flex items-start font-sans text-[18px] font-bold tracking-[-0.04em] text-[#FF0088] lowercase sm:text-[21px]">
          <span>dwn2night</span>
          <BrandSparkle className="-mt-0.5 ml-0.5 size-2.5 sm:size-3" />
        </span>
      </span>
      {showCity ? (
        <span className="hidden rounded-[var(--radius-pill)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--acid)] uppercase sm:inline-flex">
          BOM
        </span>
      ) : null}
    </Link>
  )
}
