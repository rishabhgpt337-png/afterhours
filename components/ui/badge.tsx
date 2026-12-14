import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type BadgeVariant =
  | 'default'
  | 'accent'
  | 'acid'
  | 'pink'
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
    'bg-[var(--bg-raised)] text-[var(--fg-muted)] border-[var(--border-bright)]',
  accent:
    'bg-[var(--orange)] text-[var(--ink)] border-[var(--ink)] font-bold',
  acid:
    'bg-[var(--acid)] text-[var(--ink)] border-[var(--ink)] font-bold',
  pink:
    'bg-[var(--pink)] text-white border-[var(--ink)] font-bold',
  success:
    'bg-[#28E070]/15 text-[#62F59A] border-[#28E070]/45',
  warning:
    'bg-[var(--acid)]/15 text-[var(--acid)] border-[var(--acid)]/45',
  destructive:
    'bg-[#FF3355]/20 text-[#FF8CA0] border-[#FF3355]/50',
  info:
    'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/45',
  outline:
    'bg-transparent text-[var(--fg-muted)] border-[var(--border-bright)]',
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-0.5 font-mono text-[11px] font-semibold leading-5 tracking-wide uppercase whitespace-nowrap',
        variantClasses[variant],
        className
      )}
      {...props}
    />
  )
}
