import { getAdminUsers } from '@/app/api/admin/admin-queries'
import { AdminShellWrapper } from '@/components/admin/AdminShellWrapper'
import { AdminUsersClient } from '@/components/admin/AdminUsersClient'
import { getAdminPageContext } from '@/components/admin/admin-server'

export const dynamic = 'force-dynamic'

export default async function AdminUsersPage() {
  const ctx = await getAdminPageContext()
  const usersRes = ctx.authorized ? await getAdminUsers(ctx.db, { limit: 100, page: 1 }) : null

  return (
    <AdminShellWrapper
      title="Users"
      subtitle="Search, verify, suspend, and manage platform roles across all seeded and live profiles."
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
      {usersRes && ctx.authorized ? (
        <AdminUsersClient users={usersRes.users} currentAdminId={ctx.user.id} />
      ) : null}
    </AdminShellWrapper>
  )
}
