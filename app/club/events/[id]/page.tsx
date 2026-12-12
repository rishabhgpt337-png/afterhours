import Link from 'next/link'
import { ClubEventManageClient } from '@/components/club/ClubEventManageClient'
import { getClubNavItems } from '@/lib/dashboard-nav'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { getSessionUser } from '@/lib/auth'
import { getClubWorkspaceData, getManagedEventDetail } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function ClubEventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const user = await getSessionUser()

  if (!user) {
    return (
      <DashboardShell
        workspace="club"
        title="Club Event"
        navItems={getClubNavItems(0)}
        demoMode={demo}
      >
        <EmptyState
          title="Sign in required"
          description="Sign in as a club owner or manager to manage this event."
          action={
            <Link href="/club">
              <Button variant="inverted">Open Club Portal</Button>
            </Link>
          }
        />
      </DashboardShell>
    )
  }

  const [detail, clubData] = await Promise.all([
    getManagedEventDetail(id, user.id, user.role === 'admin'),
    getClubWorkspaceData(user.id, user.role === 'admin'),
  ])

  if (!detail) {
    return (
      <DashboardShell
        workspace="club"
        title="Event Not Found"
        navItems={getClubNavItems(0)}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demo}
      >
        <EmptyState
          title="Event unavailable"
          description="This club event does not exist or belongs to another venue."
          action={
            <Link href="/club">
              <Button variant="inverted">Back to Club Portal</Button>
            </Link>
          }
        />
      </DashboardShell>
    )
  }

  const clubs = clubData.clubs.map((c) => ({
    id: c.id,
    name: c.name,
    area: c.area,
    address: c.address,
  }))

  return (
    <ClubEventManageClient
      user={user}
      demoMode={demo}
      detail={detail}
      clubs={clubs}
    />
  )
}
