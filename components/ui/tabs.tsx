'use client'

import type { ComponentProps } from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

export function Tabs({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn('flex flex-col gap-4', className)}
      {...props}
    />
  )
}

export interface TabsListProps extends ComponentProps<typeof TabsPrimitive.List> {
  variant?: 'underline' | 'pill'
}

export function TabsList({
  className,
  variant = 'underline',
  ...props
}: TabsListProps) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(
        'group/tabs flex items-center overflow-x-auto',
        variant === 'underline'
          ? 'gap-1 border-b border-[var(--border)]'
          : 'w-fit max-w-full gap-1 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-1',
        className
      )}
      {...props}
    />
  )
}

export function TabsTrigger({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'relative inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 px-3.5 text-sm font-semibold whitespace-nowrap text-[var(--fg-muted)] transition-colors duration-150 hover:text-[var(--fg)] disabled:pointer-events-none disabled:opacity-50',
        'group-data-[variant=underline]/tabs:data-[state=active]:text-[var(--fg)] group-data-[variant=underline]/tabs:after:absolute group-data-[variant=underline]/tabs:after:inset-x-2 group-data-[variant=underline]/tabs:after:bottom-0 group-data-[variant=underline]/tabs:after:h-0.5 group-data-[variant=underline]/tabs:after:bg-[var(--orange)] group-data-[variant=underline]/tabs:after:opacity-0 group-data-[variant=underline]/tabs:data-[state=active]:after:opacity-100',
        'group-data-[variant=pill]/tabs:min-h-[40px] group-data-[variant=pill]/tabs:rounded-[4px] group-data-[variant=pill]/tabs:data-[state=active]:bg-[var(--orange)] group-data-[variant=pill]/tabs:data-[state=active]:text-[var(--ink)]',
        className
      )}
      {...props}
    />
  )
}

export function TabsContent({
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('outline-none', className)}
      {...props}
    />
  )
}
