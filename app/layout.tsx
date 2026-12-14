import type { Metadata, Viewport } from 'next'
import { Anek_Latin, Anton, JetBrains_Mono, Rubik_Glitch } from 'next/font/google'
import { AppProviders } from '@/components/providers'
import { AppChrome } from '@/components/layout/AppChrome'
import type { HeaderNotification, HeaderUser } from '@/components/layout/SiteHeader'
import { viewer } from '@/lib/auth'
import { database, demo as isDemoMode } from '@/lib/db'
import type { NotificationItem } from '@/lib/types'
import './globals.css'

const anton = Anton({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-display',
  display: 'swap',
})

const rubikGlitch = Rubik_Glitch({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-glitch',
  display: 'swap',
})

const anekLatin = Anek_Latin({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
})

const baseUrl =
  process.env.APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3100')

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: 'afterhours — Mumbai Nightlife, Club Flyers, House Parties & QR Passes',
    template: '%s · afterhours Mumbai',
  },
  description:
    'Bootleg Mumbai nightlife discovery & instant QR ticketing. Club nights, VIP tables, vetted Bandra & Worli house parties, and warehouse techno.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon-192.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#0A0A0B',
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
      className={`${anton.variable} ${rubikGlitch.variable} ${anekLatin.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[var(--bg)] font-sans text-base text-[var(--fg)] antialiased selection:bg-[var(--orange)] selection:text-[var(--ink)]">
        <div aria-hidden="true" className="ah-grain" />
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
