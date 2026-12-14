import { cn } from '@/lib/utils'

const DEFAULT_ITEMS = [
  'TONIGHT IN MUMBAI',
  'BANDRA WEST',
  'LOWER PAREL',
  'WORLI',
  'JUHU',
  'WAREHOUSE TECHNO',
  'HOUSE PARTIES',
  'INSTANT QR PASSES',
]

export function MarqueeTicker({
  items = DEFAULT_ITEMS,
  tone = 'acid',
  className,
}: {
  items?: string[]
  tone?: 'acid' | 'orange' | 'dark'
  className?: string
}) {
  const toneClasses =
    tone === 'orange'
      ? 'bg-[var(--orange)] text-[var(--ink)] border-y-2 border-[var(--ink)]'
      : tone === 'dark'
        ? 'bg-[var(--bg-elevated)] text-[var(--acid)] border-y border-[var(--border-bright)]'
        : 'bg-[var(--acid)] text-[var(--ink)] border-y-2 border-[var(--ink)]'

  const line = items.map((item) => `${item}  //  `).join('')

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative w-full overflow-hidden py-2 font-mono text-xs font-bold tracking-widest uppercase select-none',
        toneClasses,
        className
      )}
    >
      <div className="marquee-track whitespace-nowrap">
        <span className="pr-4">{line}</span>
        <span className="pr-4">{line}</span>
      </div>
    </div>
  )
}
