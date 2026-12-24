import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/dm-sans'
import { AppProviders } from '@/components/providers'
import { AppChrome } from '@/components/layout/AppChrome'
import type { HeaderNotification, HeaderUser } from '@/components/layout/SiteHeader'
import { viewer } from '@/lib/auth'
import { database, demo as isDemoMode } from '@/lib/db'
import type { NotificationItem } from '@/lib/types'
import './globals.css'

const baseUrl =
  process.env.APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3100')

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: 'dwn2night — Mumbai nightlife, events & tickets',
    template: '%s · dwn2night Mumbai',
  },
  description:
    'Discover Mumbai events through real attendee videos, find your next night out, and book your passes.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon-192.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#08080A',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let headerUser: HeaderUser | null = null
  let headerNotifications: HeaderNotification[] = []

  try {
    const profile = await viewer()
    if (profile) {
      headerUser = {
        id: profile.id,
        name: profile.display_name,
        avatar: profile.avatar,
        role: profile.role,
      }
      const db = await database()
      const rows = await db.query<NotificationItem>(
        `SELECT id, title, body, link, read_at, created_at
         FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 10`,
        [profile.id]
      )
      headerNotifications = rows.map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
        href: row.link ?? undefined,
        read: Boolean(row.read_at),
        createdAt: row.created_at,
      }))
    }
  } catch {
    // Keep layout resilient if DB/cookies are unavailable during static build or cold boot
  }

  return (
    <html
      lang="en"
      className="dark"
    >
      <body className="min-h-screen bg-[var(--bg)] font-sans text-base text-[var(--fg)] antialiased selection:bg-[var(--orange)] selection:text-[var(--ink)]">

        <AppProviders>
          <AppChrome
            demoMode={isDemoMode}
            user={headerUser}
            notifications={headerNotifications}
          >
            {children}
          </AppChrome>
        </AppProviders>
      </body>
    </html>
  )
}
