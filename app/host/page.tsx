import Link from 'next/link'
import { viewer } from '@/lib/auth'
import { attendees,hostEvents } from '@/lib/host-data'
import { HostDashboard } from '@/components/host'
export const dynamic='force-dynamic'
export default async function Page(){
  const user=await viewer()
  if(!user) return <main className="page subpage"><h1>Host dashboard</h1><Link className="btn accent" href="/profile">Sign in</Link></main>
  const [events,guests]=await Promise.all([hostEvents(user.id),attendees(user.id)])
  return <HostDashboard events={events} guests={guests}/>
}