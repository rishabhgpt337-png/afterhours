import Link from 'next/link'
import {getSessionUser} from '@/lib/auth'
import {database} from '@/lib/db'
import {reviewQueue} from '@/lib/host-safety'
import {SafetyQueue} from '@/components/host/SafetyQueue'

export const dynamic='force-dynamic'
export default async function SafetyPage(){
  const user=await getSessionUser()
  if(!user||user.suspended||!['admin','club_owner','host'].includes(user.role))
    return <main className="mx-auto max-w-xl p-10"><Link href="/auth?next=/host/safety">Sign in with a host or admin account to review events.</Link></main>
  const queue=await reviewQueue(await database(),user.id)
  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 pb-28">
    <Link className="text-sm text-[#ff70b9]" href={queue.admin?'/admin/finance':'/host'}>← {queue.admin?'Finance':'Host studio'}</Link>
    <h1 className="text-3xl font-bold">Paid event reviews</h1>
    <p className="text-sm text-white/75">{queue.demo?'Demo only. Use fictional case references. No money moves.':'Live paid listings and transfers are unavailable until provider verification and holds are connected.'}</p>
    <p className="text-sm text-white/70">Identity, business, legal payout account and venue permission need independent approval. Keep documents in the private verification system. Enter case references only.</p>
    <p className="text-sm text-white/70">Organizer cancellation, confirmed fraud or a no-show triggers a full refund. Settlement stays on hold for at least 48 hours after the event ends. Two verified attendees must confirm independent scans, and an administrator must verify completion, resolve disputes and reconcile each receipt.</p>
    <SafetyQueue {...queue}/>
  </main>
}
