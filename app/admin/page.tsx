import { notFound } from 'next/navigation'
import { viewer } from '@/lib/auth'
import { database,one } from '@/lib/db'
import { config } from '@/lib/payments'
import { Admin, type AdminRow } from '@/components/admin'
export const dynamic='force-dynamic'
export default async function Page(){
  if((await viewer())?.role!=='admin') notFound()
  const db=await database()
  const [fees,metrics,hosts,events,reports,payouts]=await Promise.all([
    config(db),one<{gmv:number;revenue:number}>(db,`SELECT coalesce(sum(o.amount-o.gateway_fee) FILTER (WHERE o.tier_id IS NOT NULL),0)::int AS gmv,
    coalesce(sum(CASE WHEN o.tier_id IS NULL THEN o.amount ELSE o.commission END),0)::int AS revenue FROM orders o WHERE o.state='confirmed'`),
    db.query<AdminRow>('SELECT h.user_id AS id,u.name,h.status,h.account_id AS note FROM host_profiles h JOIN users u ON u.id=h.user_id ORDER BY u.name'),
    db.query<AdminRow>('SELECT id,title AS name,status FROM events ORDER BY starts_at DESC'),
    db.query<AdminRow>("SELECT id,coalesce(event_id,host_id) AS name,state AS status,reason AS note FROM reports WHERE state='open'"),
    db.query<AdminRow>('SELECT p.order_id AS id,u.name,p.state AS status,p.net AS amount,p.transfer_id AS note FROM payouts p JOIN users u ON u.id=p.host_id')
  ])
  return <Admin fees={fees} metrics={metrics} hosts={hosts} events={events} reports={reports} payouts={payouts}/>
}