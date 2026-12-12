import { ClubOnboardingClient } from '@/components/club/ClubOnboardingClient'
import { getSessionUser } from '@/lib/auth'
import { getClubWorkspaceData } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function ClubOnboardingPage() {
  const user = await getSessionUser()
  const data = user
    ? await getClubWorkspaceData(user.id, user.role === 'admin')
    : { clubs: [] }

  return (
    <ClubOnboardingClient
      user={user}
      demoMode={demo}
      existingClub={data.clubs[0] ?? null}
    />
  )
}
