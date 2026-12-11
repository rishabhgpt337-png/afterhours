import { database } from './db'
export type Attendee={id:string;event_id:string;title:string;name:string;email:string|null;tier:string;state:string;checked_in_at:string|null}
export type HostEvent={id:string;title:string;status:string;starts_at:string;sold:number;gross:number;commission:number;net:number}
export async function attendees(host:string,event?:string){
  return (await database()).query<Attendee>(`SELECT o.id,e.id AS event_id,e.title,u.name,u.email,t.name AS tier,o.state,k.checked_in_at
    FROM orders o JOIN users u ON u.id=o.user_id JOIN ticket_tiers t ON t.id=o.tier_id JOIN events e ON e.id=t.event_id
    LEFT JOIN tickets k ON k.order_id=o.id WHERE e.host_id=$1 AND ($2::text IS NULL OR e.id=$2) ORDER BY o.created_at DESC`,[host,event||null])
}
export async function hostEvents(host:string){
  return (await database()).query<HostEvent>(`SELECT e.id,e.title,e.status,e.starts_at,count(k.id) FILTER(WHERE k.voided_at IS NULL)::int AS sold,
    coalesce(sum(o.amount-o.gateway_fee) FILTER(WHERE o.state='confirmed'),0)::int AS gross,
    coalesce(sum(o.commission) FILTER(WHERE o.state='confirmed'),0)::int AS commission,
    coalesce(sum(o.host_net) FILTER(WHERE o.state='confirmed'),0)::int AS net
    FROM events e LEFT JOIN ticket_tiers t ON t.event_id=e.id LEFT JOIN orders o ON o.tier_id=t.id LEFT JOIN tickets k ON k.order_id=o.id
    WHERE e.host_id=$1 GROUP BY e.id ORDER BY e.starts_at DESC`,[host])
}