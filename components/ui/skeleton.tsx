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
        'bg-[var(--bg-raised)]',
        variant === 'block' && 'rounded-[var(--radius-md)]',
        variant === 'line' && 'h-4 rounded-[4px]',
        variant === 'circle' && 'rounded-full',
        className
      )}
      {...props}
    />
  )
}
