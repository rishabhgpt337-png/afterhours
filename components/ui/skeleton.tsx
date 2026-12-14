import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export interface SkeletonProps extends ComponentProps<'div'> {
  variant?: 'block' | 'line' | 'circle'
}

export function Skeleton({
  className,
  variant = 'block',
  ...props
}: SkeletonProps) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        'skeleton-shimmer border border-[var(--line)]',
        variant === 'block' && 'rounded-[var(--radius-card)]',
        variant === 'line' && 'h-4 rounded-[4px]',
        variant === 'circle' && 'rounded-full',
        className
      )}
      {...props}
    />
  )
}
