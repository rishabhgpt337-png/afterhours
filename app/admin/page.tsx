import Link from 'next/link'
import { getAdminOverviewPayload } from '@/app/api/admin/admin-queries'
import { AdminOverviewClient } from '@/components/admin/AdminOverviewClient'
import { AdminShellWrapper } from '@/components/admin/AdminShellWrapper'
import { getAdminPageContext } from '@/components/admin/admin-server'
import { Button } from '@/components/ui/button'

export const dynamic = 'force-dynamic'

export default async function AdminOverviewPage() {
  const ctx = await getAdminPageContext()

  const payload = ctx.authorized ? await getAdminOverviewPayload(ctx.db) : null

  return (
    <AdminShellWrapper
      title="Overview"
      subtitle="Mumbai marketplace health, revenue, and moderation queues."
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
      actions={
        <Link href="/admin/settings">
          <Button variant="inverted" size="sm">
            Fee settings
          </Button>
        </Link>
      }
    >
      {payload ? <AdminOverviewClient data={payload} /> : null}
    </AdminShellWrapper>
  )
}
