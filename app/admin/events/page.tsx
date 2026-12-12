import { getAdminEvents } from '@/app/api/admin/admin-queries'
import { AdminEventsClient } from '@/components/admin/AdminEventsClient'
import { AdminShellWrapper } from '@/components/admin/AdminShellWrapper'
import { getAdminPageContext } from '@/components/admin/admin-server'

export const dynamic = 'force-dynamic'

export default async function AdminEventsPage() {
  const ctx = await getAdminPageContext()
  const events = ctx.authorized ? await getAdminEvents(ctx.db) : []

  return (
    <AdminShellWrapper
      title="Events"
      subtitle="Moderate club nights, house parties, and festivals across Mumbai."
      queues={ctx.queues}
      demoMode={ctx.demoMode}
      authorized={ctx.authorized}
      user={
        ctx.user
          ? {
              name: ctx.user.display_name,
              avatar: ctx.user.avatar,
              role: ctx.user.role,
            }
          : null
      }
    >
      {ctx.authorized ? <AdminEventsClient events={events} /> : null}
    </AdminShellWrapper>
  )
}
