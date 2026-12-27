import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type DeltaTone = 'positive' | 'negative' | 'neutral'

export interface StatCardProps extends ComponentProps<'div'> {
  label: string
  value: string | number
  unit?: string
  delta?: string | null
  deltaWindow?: string
  deltaTone?: DeltaTone
  lead?: boolean
  bordered?: boolean
}

const deltaToneClasses: Record<DeltaTone, string> = {
  positive: 'text-[var(--success)]',
  negative: 'text-[#FF8CA0]',
  neutral: 'text-[var(--fg-muted)]',
}

export function StatCard({
  label,
  value,
  unit,
  delta,
  deltaWindow,
  deltaTone = 'neutral',
  lead = false,
  bordered = true,
  className,
  ...props
}: StatCardProps) {
  return (
    <div
      data-slot="stat-card"
      className={cn(
        'flex flex-col justify-between gap-1.5 p-4 sm:p-5',
        bordered && 'rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] shadow-[4px_4px_0_rgba(0,0,0,0.45)]',
        className
      )}
      {...props}
    >
      <span className="font-mono text-[11px] font-semibold tracking-wider text-[var(--fg-muted)] uppercase">
        {label}
      </span>
      <div className="flex items-baseline gap-1.5">
        <span
          className={cn(
            'num font-bold tracking-tight text-[var(--fg)]',
            lead ? 'text-[28px] leading-none text-[var(--acid)]' : 'text-2xl leading-none'
          )}
        >
          {value}
        </span>
        {unit ? <span className="font-mono text-xs text-[var(--fg-muted)]">{unit}</span> : null}
      </div>
      {delta ? (
        <p className="text-xs leading-snug text-[var(--fg-muted)]">
          <span className={cn('num font-medium', deltaToneClasses[deltaTone])}>{delta}</span>
          {deltaWindow ? <span className="ml-1 text-[var(--fg-muted)]">{deltaWindow}</span> : null}
        </p>
      ) : null}
    </div>
  )
}

export function StatStrip({
  children,
  className,
  columns = 4,
}: {
  children: ReactNode
  className?: string
  columns?: 2 | 3 | 4
}) {
  const colClass =
    columns === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'

  return (
    <div
      data-slot="stat-strip"
      className={cn(
        'grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--line)] shadow-[4px_4px_0_rgba(0,0,0,0.45)]',
        colClass,
        className
      )}
    >
      {children}
    </div>
  )
}
