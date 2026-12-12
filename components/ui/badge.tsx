import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type BadgeVariant =
  | 'default'
  | 'accent'
  | 'success'
  | 'warning'
  | 'destructive'
  | 'info'
  | 'outline'

export interface BadgeProps extends ComponentProps<'span'> {
  variant?: BadgeVariant
}

const variantClasses: Record<BadgeVariant, string> = {
  default:
    'bg-[var(--bg-raised)] text-[var(--fg-muted)] border-[var(--border)]',
  accent:
    'bg-[var(--accent-soft)] text-[oklch(0.84_0.18_295)] border-[color-mix(in_oklch,var(--accent)_35%,transparent)]',
  success:
    'bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[oklch(0.80_0.16_145)] border-[color-mix(in_oklch,var(--success)_35%,transparent)]',
  warning:
    'bg-[color-mix(in_oklch,var(--warning)_14%,transparent)] text-[oklch(0.86_0.14_85)] border-[color-mix(in_oklch,var(--warning)_35%,transparent)]',
  destructive:
    'bg-[color-mix(in_oklch,var(--destructive)_15%,transparent)] text-[oklch(0.82_0.16_25)] border-[color-mix(in_oklch,var(--destructive)_35%,transparent)]',
  info:
    'bg-[color-mix(in_oklch,var(--info)_15%,transparent)] text-[oklch(0.82_0.14_250)] border-[color-mix(in_oklch,var(--info)_35%,transparent)]',
  outline:
    'bg-transparent text-[var(--fg-muted)] border-[var(--border-bright)]',
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[var(--radius-full)] border px-2.5 py-0.5 text-xs font-medium leading-5 whitespace-nowrap',
        variantClasses[variant],
        className
      )}
      {...props}
    />
  )
}
