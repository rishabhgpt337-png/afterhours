import { getAdminAuditLogs, getAdminReports } from '@/app/api/admin/admin-queries'
import { AdminReportsClient } from '@/components/admin/AdminReportsClient'
import { AdminShellWrapper } from '@/components/admin/AdminShellWrapper'
import { getAdminPageContext } from '@/components/admin/admin-server'

export const dynamic = 'force-dynamic'

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const [ctx, sp] = await Promise.all([getAdminPageContext(), searchParams])
  const [reports, auditLogs] = ctx.authorized
    ? await Promise.all([getAdminReports(ctx.db), getAdminAuditLogs(ctx.db, 80)])
    : [[], []]

  const initialTab = sp.tab === 'audit' ? 'audit' : 'reports'

  return (
    <AdminShellWrapper
      title="Reports"
      subtitle="Trust & safety moderation queue and immutable platform audit trail."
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
      {ctx.authorized ? (
        <AdminReportsClient reports={reports} auditLogs={auditLogs} initialTab={initialTab} />
      ) : null}
    </AdminShellWrapper>
  )
}
