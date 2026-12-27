'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { MobileBottomTabBar, SiteHeader, type HeaderNotification, type HeaderUser } from './SiteHeader'
import { SiteFooter } from './SiteFooter'

function isDashboardRoute(pathname: string): boolean {
  return (
    pathname === '/host' ||
    pathname.startsWith('/host/') ||
    pathname === '/club' ||
    pathname.startsWith('/club/') ||
    pathname === '/promoter' ||
    pathname.startsWith('/promoter/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  )
}

export function AppChrome({
  children,
  demoMode = false,
  user = null,
  notifications = [],
}: {
  children: ReactNode
  demoMode?: boolean
  user?: HeaderUser | null
  notifications?: HeaderNotification[]
}) {
  const pathname = usePathname() || '/'
  const isDashboard = isDashboardRoute(pathname)
  const isReels = pathname === '/' || pathname.startsWith('/reels')

  if (pathname === '/auth') return <>{children}</>

  if (isDashboard) {
    return (
      <>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <div id="main-content" tabIndex={-1} className="min-h-dvh pb-[calc(5.5rem+env(safe-area-inset-bottom))] outline-none md:pb-0">
          {children}
        </div>
        <MobileBottomTabBar pathname={pathname} />
      </>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--fg)]">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteHeader demoMode={demoMode} user={user} notifications={notifications} />
      <div id="main-content" tabIndex={-1} className={isReels ? "flex-1 outline-none" : "flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none md:pb-0"}>
        {children}
      </div>
      {!isReels && <SiteFooter demoMode={demoMode} />}
    </div>
  )
}
