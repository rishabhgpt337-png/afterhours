import { getAdminFinancePayload } from '@/app/api/admin/admin-queries'
import { AdminFinanceClient } from '@/components/admin/AdminFinanceClient'
import { AdminShellWrapper } from '@/components/admin/AdminShellWrapper'
import { getAdminPageContext } from '@/components/admin/admin-server'

export const dynamic = 'force-dynamic'

export default async function AdminFinancePage() {
  const ctx = await getAdminPageContext()
  const payload = ctx.authorized ? await getAdminFinancePayload(ctx.db) : null

  return (
    <AdminShellWrapper
      title="Finance"
      subtitle="GMV, commission revenue, club SaaS MRR, payout releases, and admin refunds."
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
      {payload ? <AdminFinanceClient data={payload} /> : null}
    </AdminShellWrapper>
  )
}
