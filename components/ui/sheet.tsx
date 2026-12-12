'use client'

import type { ComponentProps } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Sheet = DialogPrimitive.Root
export const SheetTrigger = DialogPrimitive.Trigger
export const SheetClose = DialogPrimitive.Close
export const SheetPortal = DialogPrimitive.Portal

export type SheetSide = 'right' | 'left' | 'bottom'

const sideClasses: Record<SheetSide, string> = {
  right:
    'inset-y-0 right-0 h-full w-[min(100vw,24rem)] border-l rounded-l-[var(--radius-lg)]',
  left:
    'inset-y-0 left-0 h-full w-[min(100vw,20rem)] border-r rounded-r-[var(--radius-lg)]',
  bottom:
    'inset-x-0 bottom-0 max-h-[88dvh] w-full border-t rounded-t-[var(--radius-lg)] pb-[max(1.25rem,env(safe-area-inset-bottom))]',
}

export interface SheetContentProps extends ComponentProps<typeof DialogPrimitive.Content> {
  side?: SheetSide
  showClose?: boolean
}

export function SheetContent({
  className,
  children,
  side = 'right',
  showClose = true,
  ...props
}: SheetContentProps) {
  return (
    <SheetPortal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[oklch(0_0_0/0.76)] transition-opacity duration-150" />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          'fixed z-50 flex flex-col gap-4 overflow-y-auto border-[var(--border-bright)] bg-[var(--bg-elevated)] p-5 text-[var(--fg)] shadow-[0_24px_64px_oklch(0_0_0/0.75)] outline-none',
          sideClasses[side],
          className
        )}
        {...props}
      >
        {children}
        {showClose ? (
          <DialogPrimitive.Close
            aria-label="Close panel"
            className="absolute top-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]"
          >
            <X aria-hidden="true" className="size-4" />
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Content>
    </SheetPortal>
  )
}

export function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1 pr-10 text-left', className)}
      {...props}
    />
  )
}

export function SheetTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      className={cn('font-display text-lg font-semibold leading-snug text-[var(--fg)]', className)}
      {...props}
    />
  )
}

export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-sm leading-relaxed text-[var(--fg-muted)]', className)}
      {...props}
    />
  )
}
