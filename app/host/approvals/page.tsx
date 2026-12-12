import { HostOverviewClient } from '@/components/host/HostOverviewClient'
import { getSessionUser } from '@/lib/auth'
import { getHostOverviewData } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function HostApprovalsPage() {
  const user = await getSessionUser()
  const data = user
    ? await getHostOverviewData(user.id)
    : { events: [], pendingApprovalsList: [], subscription: null }

  return (
    <HostOverviewClient
      user={user}
      demoMode={demo}
      events={data.events}
      pendingApprovals={data.pendingApprovalsList}
    />
  )
}
