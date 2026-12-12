import { ClubOverviewClient } from '@/components/club/ClubOverviewClient'
import { getSessionUser } from '@/lib/auth'
import { getClubWorkspaceData } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function ClubPage() {
  const user = await getSessionUser()
  const data = user
    ? await getClubWorkspaceData(user.id, user.role === 'admin')
    : { clubs: [], events: [], vipRequests: [] }

  return (
    <ClubOverviewClient
      user={user}
      demoMode={demo}
      clubs={data.clubs}
      events={data.events}
      vipRequests={data.vipRequests}
    />
  )
}
