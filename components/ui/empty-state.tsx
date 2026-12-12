import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface EmptyStateProps extends ComponentProps<'div'> {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  children,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--border-bright)] bg-[var(--bg-elevated)] px-6 py-10 text-center',
        className
      )}
      {...props}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className="mb-3 flex size-10 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-raised)] text-[var(--fg-muted)]"
        >
          {icon}
        </div>
      ) : null}
      <h3 className="font-display text-base font-semibold text-[var(--fg)]">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--fg-muted)]">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  )
}
