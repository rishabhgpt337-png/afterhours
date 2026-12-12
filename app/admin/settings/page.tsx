import { getAdminSettingsConfig } from '@/app/api/admin/admin-queries'
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient'
import { AdminShellWrapper } from '@/components/admin/AdminShellWrapper'
import { getAdminPageContext } from '@/components/admin/admin-server'

export const dynamic = 'force-dynamic'

export default async function AdminSettingsPage() {
  const ctx = await getAdminPageContext()
  const config = ctx.authorized ? await getAdminSettingsConfig(ctx.db) : null

  return (
    <AdminShellWrapper
      title="Settings"
      subtitle="Configure marketplace commission rates, gateway pass-through, club SaaS pricing, and payout holds."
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
      {config ? <AdminSettingsClient config={config} /> : null}
    </AdminShellWrapper>
  )
}
