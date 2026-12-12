import { getAdminClubs, getAdminHosts } from '@/app/api/admin/admin-queries'
import { AdminClubsClient } from '@/components/admin/AdminClubsClient'
import { AdminShellWrapper } from '@/components/admin/AdminShellWrapper'
import { getAdminPageContext } from '@/components/admin/admin-server'

export const dynamic = 'force-dynamic'

export default async function AdminClubsPage() {
  const ctx = await getAdminPageContext()
  const [clubs, hosts] = ctx.authorized
    ? await Promise.all([getAdminClubs(ctx.db), getAdminHosts(ctx.db)])
    : [[], []]

  return (
    <AdminShellWrapper
      title="Clubs & Hosts"
      subtitle="Verify Mumbai venues, approve house-party hosts, and manage club commission overrides."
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
      {ctx.authorized ? <AdminClubsClient clubs={clubs} hosts={hosts} /> : null}
    </AdminShellWrapper>
  )
}
