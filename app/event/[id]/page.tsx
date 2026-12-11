import { notFound } from 'next/navigation'
import { detail } from '@/lib/events'
import { database,one } from '@/lib/db'
import { viewer } from '@/lib/auth'
import { config } from '@/lib/payments'
import { EventDetail } from '@/components/event-detail'
export const dynamic='force-dynamic'
type Props={params:Promise<{id:string}>}
export async function generateMetadata({params}:Props){
  const data=await detail((await params).id)
  if(!data) return {}
  const e=data.event
  const baseUrl=process.env.APP_URL||(process.env.VERCEL_URL?'https://'+process.env.VERCEL_URL:'http://localhost:3100')
  const cover=e.cover.startsWith('/')?new URL(e.cover,baseUrl).href:e.cover
  return {title:e.title,description:e.description,openGraph:{title:e.title,description:e.description,images:[cover]}}
}
export default async function Page({params}:Props){
  const {id}=await params
  const data=await detail(id)
  if(!data) notFound()
  const user=await viewer()
  const db=await database()
  const settings=await config(db)
  const flags=user?await one<{interested:boolean;followed:boolean}>(db,`SELECT EXISTS(SELECT 1 FROM interests WHERE user_id=$1 AND event_id=$2) AS interested,
    EXISTS(SELECT 1 FROM follows WHERE user_id=$1 AND host_id=$3) AS followed`,user.id,id,data.event.host_id):undefined
  return <EventDetail {...data} gateway={settings.gateway_bps} signedIn={!!user} flags={flags}/>
}