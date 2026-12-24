import Link from 'next/link'
import { getSessionUser } from '@/lib/auth'
import { database, demo, isDemoRuntime } from '@/lib/db'
import { hostRewardSummary } from '@/lib/host-rewards'
import { HostRewardsClient } from '@/components/host/rewards/HostRewardsClient'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { getHostNavItems } from '@/lib/dashboard-nav'
import { Gift } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function HostRewardsPage() {
  const user = await getSessionUser()
  const permitted = user && !user.suspended && ['host', 'club_owner'].includes(user.role)
  const navItems = getHostNavItems()
  let initial = null
  if (permitted) {
    try { initial = await hostRewardSummary(await database(), user.id) }
    catch { console.error('Could not load host rewards') }
  }
  return (
    <DashboardShell workspace="host" title="Host rewards" subtitle="Earn recognition by showing up for the crowd." navItems={navItems}
      user={user ? { name: user.display_name, avatar: user.avatar, role: user.role } : null} demoMode={demo || isDemoRuntime}>
      {permitted ? <HostRewardsClient initial={initial} demoMode={demo || isDemoRuntime} /> : (
        <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-[#15151b] px-6 py-10 text-center">
          <Gift className="mx-auto mb-3 size-8 text-[#ff429c]" aria-hidden />
          <h2 className="text-xl font-semibold">Make good nights happen.</h2>
          <p className="mt-2 text-sm text-white/65">Sign in as an active host to view your earned points and any available rewards.</p>
          <Link href={user ? '/host' : '/auth?next=/host/rewards'} className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[#ff0088] px-5 font-semibold text-black">{user ? 'Open host studio' : 'Sign in'}</Link>
        </div>
      )}
    </DashboardShell>
  )
}

