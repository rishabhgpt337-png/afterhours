import type { ComponentProps } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'inverted' | 'destructive'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  fullWidth?: boolean
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[oklch(0.50_0.27_295)] border border-[var(--accent)] text-[var(--fg)] hover:bg-[var(--accent)] hover:border-[var(--accent-glow)] active:bg-[var(--accent-dim)]',
  outline:
    'bg-transparent border border-[var(--border-bright)] text-[var(--fg)] hover:bg-[var(--bg-raised)] hover:border-[var(--fg-muted)]',
  ghost:
    'bg-transparent border border-transparent text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]',
  inverted:
    'bg-[var(--fg)] border border-[var(--fg)] text-[var(--bg)] hover:bg-[oklch(0.90_0_0)]',
  destructive:
    'bg-[color-mix(in_oklch,var(--destructive)_16%,transparent)] border border-[color-mix(in_oklch,var(--destructive)_45%,transparent)] text-[oklch(0.82_0.16_25)] hover:bg-[color-mix(in_oklch,var(--destructive)_24%,transparent)]',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 text-xs gap-1.5 rounded-[var(--radius-sm)]',
  md: 'min-h-[44px] px-4 text-sm gap-2 rounded-[var(--radius-sm)]',
  lg: 'min-h-[48px] px-6 text-base gap-2.5 rounded-[var(--radius-md)]',
}

export function Button({
  className,
  variant = 'outline',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      data-slot="button"
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-50',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {loading ? <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" /> : null}
      {children}
    </button>
  )
}
