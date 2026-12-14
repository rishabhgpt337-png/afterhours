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
        'rounded-[var(--radius-card)] border border-[var(--border-bright)] transition-transform duration-150',
        raised ? 'bg-[var(--bg-raised)]' : 'bg-[var(--bg-elevated)]',
        interactive && 'active:translate-y-[-2px] hover:-translate-y-0.5 hover:border-[var(--fg)]',
        glowOnHover && 'hover:shadow-[var(--shadow-flyer)]',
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
        'rounded-[var(--radius-card)] border border-[var(--border)] p-4 sm:p-5',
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
      className={cn('flex flex-col gap-1.5 p-4 pb-0 sm:p-5 sm:pb-0', className)}
      {...props}
    />
  )
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      data-slot="card-title"
      className={cn('font-poster text-xl text-[var(--fg)]', className)}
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
      className={cn('p-4 sm:p-5', className)}
      {...props}
    />
  )
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 sm:px-5', className)}
      {...props}
    />
  )
}
