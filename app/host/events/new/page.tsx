import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { EventEditorForm } from '@/components/host/EventEditorForm'
import { getHostNavItems } from '@/lib/dashboard-nav'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { getSessionUser } from '@/lib/auth'
import { getClubWorkspaceData } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function NewHostEventPage() {
  const user = await getSessionUser()
  const canHost = user ? ['host', 'club_owner', 'admin'].includes(user.role) : false

  const clubsData = canHost && user ? await getClubWorkspaceData(user.id, user.role === 'admin') : null
  const clubs = (clubsData?.clubs ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    area: c.area,
    address: c.address,
  }))

  return (
    <DashboardShell
      workspace="host"
      title="Create Event"
      subtitle="Publish a Mumbai club night, private house party, or rooftop sundowner."
      navItems={getHostNavItems(0)}
      user={user ? { name: user.display_name, avatar: user.avatar, role: user.role } : null}
      demoMode={demo}
      actions={
        <Link href="/host">
          <Button size="sm" variant="outline">
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Back to Studio
          </Button>
        </Link>
      }
    >
      {!user || !canHost ? (
        <EmptyState
          title="Host access required"
          description="Activate a Host Studio plan or switch to the House Host demo persona first."
          action={
            <Link href="/host">
              <Button variant="inverted">Go to Host Studio</Button>
            </Link>
          }
        />
      ) : (
        <EventEditorForm clubs={clubs} redirectBase="/host" />
      )}
    </DashboardShell>
  )
}
