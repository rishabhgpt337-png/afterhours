'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastVariant = 'default' | 'success' | 'warning' | 'destructive' | 'info'

export interface ToastInput {
  title: string
  description?: string
  variant?: ToastVariant
  duration?: number
}

export interface ToastItem extends ToastInput {
  id: string
  variant: ToastVariant
}

interface ToastContextValue {
  toasts: ToastItem[]
  toast: (input: ToastInput) => string
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const variantStyles: Record<ToastVariant, string> = {
  default: 'border-[var(--border-bright)] bg-[var(--bg-elevated)] text-[var(--fg)]',
  success: 'border-[color-mix(in_oklch,var(--success)_45%,transparent)] bg-[var(--bg-elevated)] text-[var(--fg)]',
  warning: 'border-[color-mix(in_oklch,var(--warning)_45%,transparent)] bg-[var(--bg-elevated)] text-[var(--fg)]',
  destructive: 'border-[color-mix(in_oklch,var(--destructive)_45%,transparent)] bg-[var(--bg-elevated)] text-[var(--fg)]',
  info: 'border-[color-mix(in_oklch,var(--info)_45%,transparent)] bg-[var(--bg-elevated)] text-[var(--fg)]',
}

const variantIcons: Record<ToastVariant, typeof Info> = {
  default: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  destructive: AlertCircle,
  info: Info,
}

const variantIconColor: Record<ToastVariant, string> = {
  default: 'text-[var(--fg-muted)]',
  success: 'text-[var(--success)]',
  warning: 'text-[var(--warning)]',
  destructive: 'text-[var(--destructive)]',
  info: 'text-[var(--info)]',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    ({ title, description, variant = 'default', duration = 4500 }: ToastInput) => {
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

      setToasts((prev) => [...prev.slice(-4), { id, title, description, variant, duration }])

      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration)
        timers.current.set(id, timer)
      }
      return id
    },
    [dismiss]
  )

  useEffect(() => {
    const activeTimers = timers.current
    return () => {
      for (const timer of activeTimers.values()) clearTimeout(timer)
      activeTimers.clear()
    }
  }, [])

  const value = useMemo(() => ({ toasts, toast, dismiss }), [toasts, toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions text"
        className="pointer-events-none fixed right-4 bottom-20 z-[80] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 md:bottom-4"
      >
        {toasts.map((item) => {
          const Icon = variantIcons[item.variant]
          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-[var(--radius-md)] border p-3.5 shadow-[0_12px_32px_oklch(0_0_0/0.6)]',
                variantStyles[item.variant]
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn('mt-0.5 size-4 shrink-0', variantIconColor[item.variant])}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-[var(--fg)]">{item.title}</p>
                {item.description ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                    {item.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="-m-1.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}
