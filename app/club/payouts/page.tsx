import Link from 'next/link'
import { getClubNavItems } from '@/lib/dashboard-nav'
import { ClubPayoutsClient } from '@/components/club/ClubPayoutsClient'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { getSessionUser } from '@/lib/auth'
import { getClubWorkspaceData } from '@/lib/dashboard-data'
import { demo } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function ClubPayoutsPage() {
  const user = await getSessionUser()
  if (!user) {
    return (
      <DashboardShell
        workspace="club"
        title="Payouts & Staff"
        navItems={getClubNavItems(0)}
        demoMode={demo}
      >
        <EmptyState
          title="Sign in required"
          description="Open Club Portal to view Razorpay Route settlements and staff access."
          action={
            <Link href="/club">
              <Button variant="inverted">Open Club Portal</Button>
            </Link>
          }
        />
      </DashboardShell>
    )
  }

  const data = await getClubWorkspaceData(user.id, user.role === 'admin')
  if (data.clubs.length === 0) {
    return (
      <DashboardShell
        workspace="club"
        title="Payouts & Staff"
        navItems={getClubNavItems(0)}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demo}
      >
        <EmptyState
          title="No club found"
          description="Complete club onboarding or switch to the Club Owner Demo Persona."
          action={
            <Link href="/club">
              <Button variant="inverted">Go to Club Portal</Button>
            </Link>
          }
        />
      </DashboardShell>
    )
  }

  return (
    <ClubPayoutsClient
      user={user}
      demoMode={demo}
      clubs={data.clubs}
      payouts={data.payouts}
      staff={data.staff}
      discountCodes={data.discountCodes}
    />
  )
}
