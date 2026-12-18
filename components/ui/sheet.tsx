'use client'

import { useRef, useState, type ComponentProps, type TouchEvent } from 'react'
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
    'inset-y-0 right-0 h-full w-[min(100vw,24rem)] border-l-2 rounded-l-[var(--radius-card)]',
  left:
    'inset-y-0 left-0 h-full w-[min(100vw,20rem)] border-r-2 rounded-r-[var(--radius-card)]',
  bottom:
    'inset-x-0 bottom-0 max-h-[90dvh] w-full border-t-2 rounded-t-[14px] pb-[max(1.25rem,env(safe-area-inset-bottom))] ah-sheet-enter',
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
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const startYRef = useRef<number | null>(null)
  const startTimeRef = useRef<number>(0)
  const [dragY, setDragY] = useState(0)
  const [dragging, setDragging] = useState(false)

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    if (side !== 'bottom') return
    startYRef.current = e.touches[0]?.clientY ?? null
    startTimeRef.current = Date.now()
    setDragging(true)
  }

  function handleTouchMove(e: TouchEvent<HTMLDivElement>) {
    if (side !== 'bottom' || startYRef.current === null) return
    const currentY = e.touches[0]?.clientY ?? startYRef.current
    const delta = Math.max(0, currentY - startYRef.current)
    setDragY(delta)
  }

  function handleTouchEnd() {
    if (side !== 'bottom' || startYRef.current === null) return
    const elapsed = Math.max(1, Date.now() - startTimeRef.current)
    const velocity = dragY / elapsed
    const shouldClose = dragY > 88 || (dragY > 36 && velocity > 0.45)
    startYRef.current = null
    setDragging(false)
    setDragY(0)
    if (shouldClose) {
      closeBtnRef.current?.click()
    }
  }

  return (
    <SheetPortal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80 transition-opacity duration-150" />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        data-lenis-prevent=""
        style={
          side === 'bottom' && dragY > 0
            ? {
                transform: `translateY(${dragY}px)`,
                transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.22, 1.15, 0.36, 1)',
              }
            : undefined
        }
        className={cn(
          'fixed z-50 flex flex-col gap-4 overflow-y-auto border-[var(--border-bright)] bg-[var(--bg-elevated)] p-5 text-[var(--fg)] shadow-[0_-8px_0_rgba(0,0,0,0.65)] outline-none',
          side === 'bottom' && 'pt-2',
          sideClasses[side],
          className
        )}
        {...props}
      >
        {side === 'bottom' ? (
          <div
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            aria-hidden="true"
            className="-mx-5 -mt-1 flex h-11 shrink-0 cursor-grab items-center justify-center touch-none select-none active:cursor-grabbing"
          >
            <span className="h-1.5 w-12 rounded-full bg-[var(--fg-muted)]/60" />
          </div>
        ) : null}

        {children}

        <DialogPrimitive.Close
          ref={closeBtnRef}
          aria-label="Close panel"
          className={cn(
            'absolute top-2.5 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border border-transparent text-[var(--fg-muted)] transition-colors hover:border-[var(--border-bright)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]',
            !showClose && 'sr-only'
          )}
        >
          <X aria-hidden="true" className="size-5" />
        </DialogPrimitive.Close>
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
      className={cn('font-poster text-2xl tracking-tight text-[var(--fg)]', className)}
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
