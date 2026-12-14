import type { ComponentProps } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'inverted' | 'destructive' | 'acid'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  fullWidth?: boolean
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--orange)] border-2 border-[var(--ink)] text-[var(--ink)] font-bold shadow-[4px_4px_0_#0A0A0B] hover:bg-[#FF7442] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[2px_2px_0_#0A0A0B]',
  acid:
    'bg-[var(--acid)] border-2 border-[var(--ink)] text-[var(--ink)] font-bold shadow-[4px_4px_0_#0A0A0B] hover:bg-[#F2FF70] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[2px_2px_0_#0A0A0B]',
  outline:
    'bg-[var(--bg-elevated)] border border-[var(--border-bright)] text-[var(--fg)] hover:bg-[var(--bg-raised)] hover:border-[var(--fg)] active:bg-[var(--bg-raised)]',
  ghost:
    'bg-transparent border border-transparent text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]',
  inverted:
    'bg-[var(--paper)] border-2 border-[var(--ink)] text-[var(--ink)] font-bold shadow-[4px_4px_0_#FF5B1F] hover:bg-[#FFFFFF] active:translate-x-[1px] active:translate-y-[1px]',
  destructive:
    'bg-[#FF3355]/20 border border-[#FF3355]/60 text-[#FF8CA0] hover:bg-[#FF3355]/30',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 text-sm gap-1.5 rounded-[var(--radius-card)]',
  md: 'min-h-[44px] px-4 text-[15px] gap-2 rounded-[var(--radius-card)]',
  lg: 'min-h-[50px] px-6 text-base gap-2.5 rounded-[var(--radius-card)]',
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
        'inline-flex items-center justify-center font-semibold whitespace-nowrap transition-[transform,background-color,box-shadow,border-color] duration-150 disabled:opacity-50 disabled:shadow-none',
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
