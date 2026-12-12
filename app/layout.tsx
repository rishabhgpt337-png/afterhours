import type { Metadata, Viewport } from 'next'
import { DM_Sans, JetBrains_Mono, Space_Grotesk } from 'next/font/google'
import { AppProviders } from '@/components/providers'
import { AppChrome } from '@/components/layout/AppChrome'
import type { HeaderNotification, HeaderUser } from '@/components/layout/SiteHeader'
import { viewer } from '@/lib/auth'
import { database } from '@/lib/db'
import type { NotificationItem } from '@/lib/types'
import './globals.css'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
})

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
})

const baseUrl =
  process.env.APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3100')

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: 'Afterhours — Mumbai Nightlife, Clubs, House Parties & Tickets',
    template: '%s · Afterhours Mumbai',
  },
  description:
    'Discover Mumbai club nights, VIP tables, vetted house parties, rooftop sundowners, and live DJ sets with instant QR ticketing.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon-192.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const dbUrl = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ''
  ).trim()
  const isDemoMode =
    process.env.DEMO_MODE === 'true' ||
    (process.env.NODE_ENV === 'development' && !dbUrl && process.env.DEMO_MODE !== 'false')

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
      className={`${spaceGrotesk.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[var(--bg)] font-sans text-[var(--fg)] antialiased selection:bg-[var(--accent-soft)] selection:text-[var(--fg)]">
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
