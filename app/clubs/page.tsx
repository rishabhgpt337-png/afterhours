import { listClubs } from '@/lib/events'
import { ClubsDirectoryClient } from '@/components/clubs/ClubsDirectoryClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Mumbai Clubs & Nightlife Venues',
  description:
    'Browse verified Mumbai clubs across Bandra West, Worli, Juhu, Andheri, and Lower Parel with live event schedules and VIP tables.',
}

export default async function ClubsPage() {
  const clubs = await listClubs({ verifiedOnly: false })
  return <ClubsDirectoryClient initialClubs={clubs} />
}
