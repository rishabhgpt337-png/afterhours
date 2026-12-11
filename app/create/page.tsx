import Link from 'next/link'
import { viewer } from '@/lib/auth'
import { database,demo,one } from '@/lib/db'
import { config } from '@/lib/payments'
import { EventEditor,Onboarding } from '@/components/editor'
import type { EditorEvent,EditorTier } from '@/components/editor'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{edit?:string}>}){
  const user=await viewer()
  if(!user) return <main className="page subpage"><h1>Host an event</h1><Link className="btn accent" href="/profile">Sign in to get started</Link></main>
  const db=await database()
  const host=await one<{status:string;paid:boolean;account_id:string|null}>(db,'SELECT * FROM host_profiles WHERE user_id=$1',user.id)
  const settings=await config(db)
  const {edit}=await searchParams
  const event=edit?await one<EditorEvent>(db,'SELECT * FROM events WHERE id=$1 AND host_id=$2',edit,user.id):undefined
  const tiers=event?await db.query<EditorTier>('SELECT name,price,quantity FROM ticket_tiers WHERE event_id=$1 ORDER BY price',[event.id]):undefined
  return <main className="page subpage stack"><div><p className="eyebrow date">For hosts</p><h1>{event?'Edit event':'Host an event'}</h1><p>{event?'Update event details and ticket tiers.':'Bring people together for something worth going out for.'}</p></div>
    {demo||(host?.status==='approved'&&host.paid)?<EventEditor event={event} initialTiers={tiers} city={user.city} demo={demo}/>:<Onboarding fee={settings.host_fee} host={host}/>}
  </main>
}