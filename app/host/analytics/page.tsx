import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { database, demo } from '@/lib/db'
import { getHostAnalytics } from '@/lib/host-analytics'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { getHostNavItems } from '@/lib/dashboard-nav'
import { HostAnalyticsView } from '@/components/host/analytics/HostAnalyticsView'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Host Analytics' }

export default async function HostAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getSessionUser()
  if (!user) redirect('/auth?next=/host/analytics')
  const raw = (await searchParams).event
  const eventId = typeof raw === 'string' ? raw.trim() || null : null
  const allowed = !user.suspended && ['host','club_owner','admin'].includes(user.role)
  const data = allowed ? await getHostAnalytics(await database(), user.id, eventId) : null
  return (
    <DashboardShell workspace="host" title="Analytics" subtitle="Know what brings people in."
      navItems={getHostNavItems()} user={{ name: user.display_name, avatar: user.avatar, role: user.role }} demoMode={demo}>
      {data ? <HostAnalyticsView data={data} selectedEvent={eventId} demoMode={demo} /> :
        <section className="rounded-2xl border border-white/10 px-6 py-10">
          <h2 className="text-xl font-semibold">Analytics unavailable</h2>
          <p className="mt-2 text-sm text-[var(--fg-muted)]">Sign in with the organizer account for an event you own.</p>
          <Link href="/host" className="mt-4 inline-flex min-h-11 items-center text-[var(--accent)]">Return to host studio</Link>
        </section>}
    </DashboardShell>
  )
}

