import { database, one } from './db'
import type { EventCard, Tier } from './model'
export const publicFields = `SELECT e.id,e.title,e.description,e.category,e.cover,e.starts_at,e.city,e.area,e.capacity,e.age,e.approval,e.tags,e.host_id,e.status,e.refund_bps,u.name AS host,u.bio AS host_bio,
(SELECT avg(r.stars)::float FROM ratings r JOIN events re ON re.id=r.event_id WHERE re.host_id=e.host_id) AS host_rating,
coalesce((SELECT min(price) FROM ticket_tiers t WHERE t.event_id=e.id),0) AS price,
e.capacity - (SELECT count(*)::int FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id WHERE t.event_id=e.id AND o.state IN ('creating','pending','confirmed')) AS remaining
FROM events e JOIN users u ON u.id=e.host_id JOIN host_profiles h ON h.user_id=e.host_id`
export async function discover(){
  return (await database()).query<EventCard>(publicFields+" WHERE e.status='published' AND e.starts_at>now() AND h.status='approved' ORDER BY e.starts_at")
}
export async function detail(id:string){
  const db=await database()
  const event=await one<EventCard>(db,publicFields+" WHERE e.id=$1 AND e.status='published' AND h.status='approved'",id)
  if(!event) return
  const tiers=await db.query<Tier>(`SELECT t.id,t.name,t.price,t.quantity,t.quantity-
    (SELECT count(*)::int FROM orders o WHERE o.tier_id=t.id AND o.state IN ('creating','pending','confirmed')) AS remaining FROM ticket_tiers t WHERE t.event_id=$1 ORDER BY t.price`,[id])
  return {event,tiers}
}