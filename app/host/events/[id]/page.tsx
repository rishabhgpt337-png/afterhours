import Link from 'next/link'
import { HostEventManageClient } from '@/components/host/HostEventManageClient'
import { getHostNavItems } from '@/lib/dashboard-nav'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { getSessionUser } from '@/lib/auth'
import { getClubWorkspaceData, getManagedEventDetail } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function HostEventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const user = await getSessionUser()

  if (!user) {
    return (
      <DashboardShell
        workspace="host"
        title="Event Management"
        navItems={getHostNavItems(0)}
        demoMode={demo}
      >
        <EmptyState
          title="Sign in required"
          description="Sign in as the event host or switch to the Demo Host persona."
          action={
            <Link href="/host">
              <Button variant="inverted">Open Host Studio</Button>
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
        workspace="host"
        title="Event Not Found"
        navItems={getHostNavItems(0)}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demo}
      >
        <EmptyState
          title="Event unavailable"
          description="This event does not exist or belongs to another organizer."
          action={
            <Link href="/host">
              <Button variant="inverted">Back to Host Studio</Button>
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
    <HostEventManageClient
      user={user}
      demoMode={demo}
      detail={detail}
      clubs={clubs}
    />
  )
}
