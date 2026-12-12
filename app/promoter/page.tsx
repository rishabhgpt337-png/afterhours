import { PromoterDashboardClient } from '@/components/promoter/PromoterDashboardClient'
import { getSessionUser } from '@/lib/auth'
import { getPromoterDashboardData } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function PromoterPage() {
  const user = await getSessionUser()
  const data = user
    ? await getPromoterDashboardData(user.id)
    : {
        promoter: null,
        referrals: [],
        eventBreakdown: [],
        payouts: [],
        activeClubs: [],
        upcomingEvents: [],
      }

  return (
    <PromoterDashboardClient
      user={user}
      demoMode={demo}
      promoter={data.promoter}
      referrals={data.referrals}
      eventBreakdown={data.eventBreakdown}
      payouts={data.payouts}
      activeClubs={data.activeClubs}
      upcomingEvents={data.upcomingEvents}
    />
  )
}
