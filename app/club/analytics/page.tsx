import Link from 'next/link'
import { ClubAnalyticsClient } from '@/components/club/ClubAnalyticsClient'
import { getClubNavItems } from '@/lib/dashboard-nav'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { getSessionUser } from '@/lib/auth'
import { getClubWorkspaceData } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function ClubAnalyticsPage() {
  const user = await getSessionUser()
  if (!user) {
    return (
      <DashboardShell
        workspace="club"
        title="Club Analytics"
        navItems={getClubNavItems(0)}
        demoMode={demo}
      >
        <EmptyState
          title="Sign in required"
          description="Open Club Portal to view analytics for your Mumbai venues."
          action={
            <Link href="/club">
              <Button variant="inverted">Open Club Portal</Button>
            </Link>
          }
        />
      </DashboardShell>
    )
  }

  const data = await getClubWorkspaceData(user.id, user.role === 'admin')
  if (data.clubs.length === 0) {
    return (
      <DashboardShell
        workspace="club"
        title="Club Analytics"
        navItems={getClubNavItems(0)}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demo}
      >
        <EmptyState
          title="No venue data yet"
          description="Register a club or switch to the Club Owner Demo Persona to inspect analytics."
          action={
            <Link href="/club">
              <Button variant="inverted">Go to Club Portal</Button>
            </Link>
          }
        />
      </DashboardShell>
    )
  }

  return (
    <ClubAnalyticsClient
      user={user}
      demoMode={demo}
      clubs={data.clubs}
      events={data.events}
      salesSeries={data.analytics.salesSeries}
      eventRevenue={data.analytics.eventRevenue}
      tierSplit={data.analytics.tierSplit}
      funnel={data.analytics.funnel}
    />
  )
}
