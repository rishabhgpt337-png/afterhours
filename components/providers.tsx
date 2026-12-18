'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import Lenis from 'lenis'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/ui/toast'

function LenisScrollManager() {
  const pathname = usePathname()
  const lenisRef = useRef<Lenis | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1.0,
      prevent: (node) => {
        if (!node) return false
        return Boolean(
          node.closest(
            '[data-lenis-prevent], [data-slot="sheet-content"], [data-slot="dialog-content"], .snap-rail'
          )
        )
      },
    })

    lenisRef.current = lenis

    let rafId = 0
    function raf(time: number) {
      lenis.raf(time)
      rafId = requestAnimationFrame(raf)
    }
    rafId = requestAnimationFrame(raf)

    // Pause Lenis automatically when Radix Dialog/Sheet locks body scroll
    const syncScrollLock = () => {
      const locked =
        document.body.hasAttribute('data-scroll-locked') ||
        document.body.style.overflow === 'hidden'
      if (locked) lenis.stop()
      else lenis.start()
    }
    const observer = new MutationObserver(syncScrollLock)
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-scroll-locked', 'style'],
    })

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  // Reset scroll cleanly to top on route navigation
  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true })
    } else if (typeof window !== 'undefined') {
      window.scrollTo(0, 0)
    }
  }, [pathname])

  return null
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  )

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <LenisScrollManager />
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  )
}
