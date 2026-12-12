import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export interface CardProps extends ComponentProps<'div'> {
  raised?: boolean
  interactive?: boolean
  glowOnHover?: boolean
}

export function Card({
  className,
  raised = false,
  interactive = false,
  glowOnHover = false,
  ...props
}: CardProps) {
  return (
    <div
      data-slot="card"
      className={cn(
        'rounded-[var(--radius-lg)] border border-[var(--border)] transition-all duration-200',
        raised ? 'bg-[var(--bg-raised)]' : 'bg-[var(--bg-elevated)]',
        interactive && 'hover:-translate-y-0.5 hover:border-[var(--border-bright)]',
        glowOnHover && 'hover:border-[color-mix(in_oklch,var(--accent)_55%,var(--border-bright))] hover:shadow-[var(--glow-sm)]',
        className
      )}
      {...props}
    />
  )
}

export function Panel({
  className,
  raised = false,
  ...props
}: ComponentProps<'div'> & { raised?: boolean }) {
  return (
    <div
      data-slot="panel"
      className={cn(
        'rounded-[var(--radius-md)] border border-[var(--border)] p-5',
        raised ? 'bg-[var(--bg-raised)]' : 'bg-[var(--bg-elevated)]',
        className
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn('flex flex-col gap-1.5 p-5 pb-0', className)}
      {...props}
    />
  )
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      data-slot="card-title"
      className={cn('font-display text-lg font-semibold leading-snug text-[var(--fg)]', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      data-slot="card-description"
      className={cn('text-sm leading-relaxed text-[var(--fg-muted)]', className)}
      {...props}
    />
  )
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-content"
      className={cn('p-5', className)}
      {...props}
    />
  )
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3.5', className)}
      {...props}
    />
  )
}
