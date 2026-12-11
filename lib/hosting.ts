import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { supabaseConfig } from './auth'
import { database, demo, one } from './db'
import { AppError, audit, razor } from './payments'
import { categories, vibes } from './model'

export const eventForm=z.object({
  id:z.string().optional(),title:z.string().trim().min(3).max(100),description:z.string().trim().min(10).max(4000),
  category:z.enum(categories as [string,...string[]]),cover:z.string().max(1000).refine(s=>{
    const base=supabaseConfig().url
    return /^\/photos\/[a-z]+\.jpg$/.test(s)||Boolean(base&&s.startsWith(base+'/storage/v1/object/public/event-covers/'))
  }),
  starts:z.iso.datetime({offset:true}),city:z.string().trim().min(2).max(60),area:z.string().trim().min(2).max(120),address:z.string().trim().min(5).max(300),
  capacity:z.number().int().min(1).max(500),age:z.union([z.literal(0),z.literal(18),z.literal(21)]),approval:z.boolean(),
  refund:z.number().int().min(0).max(10000),tags:z.array(z.enum(vibes as [string,...string[]])).max(4),
  tiers:z.array(z.object({name:z.string().trim().min(1).max(60),price:z.number().int().min(0).max(10000000),quantity:z.number().int().min(1).max(500)})).min(1).max(8)
})
export async function saveEvent(user:string,event:z.infer<typeof eventForm>){
  if(new Date(event.starts)<=new Date()) throw new AppError('Choose a future start time.')
  if(event.tiers.some(t=>t.quantity>event.capacity)) throw new AppError('A tier cannot exceed event capacity.')
  const db=await database()
  return db.transaction(async tx=>{
    if(demo) await tx.query("INSERT INTO host_profiles(user_id,status,paid) VALUES($1,'approved',true) ON CONFLICT DO NOTHING",[user])
    const host=await one<{status:string;account_id:string|null;paid:boolean}>(tx,'SELECT status,account_id,paid FROM host_profiles WHERE user_id=$1 FOR UPDATE',user)
    if(!host?.paid||host.status!=='approved') throw new AppError('An approved host account is required.',403)
    if(!demo && event.tiers.some(t=>t.price>0)&&!host.account_id) throw new AppError('Link a Razorpay Route account before publishing paid tiers.')
    const id=event.id||randomUUID()
    const values=[event.title,event.description,event.category,event.cover,event.starts,event.city,event.area,event.address,event.capacity,event.age,event.approval,event.refund,JSON.stringify(event.tags),id,user]
    if(event.id){
      const old=await one(tx,'SELECT id FROM events WHERE id=$1 AND host_id=$2 AND status=\'published\' FOR UPDATE',id,user)
      if(!old) throw new AppError('Event unavailable.',404)
      const orders=await one(tx,'SELECT o.id FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id WHERE t.event_id=$1 LIMIT 1',id)
      if(orders) throw new AppError('Events with ticket activity cannot be edited in this version.',409)
      await tx.query(`UPDATE events SET title=$1,description=$2,category=$3,cover=$4,starts_at=$5,city=$6,area=$7,address=$8,capacity=$9,age=$10,approval=$11,refund_bps=$12,
        tags=ARRAY(SELECT jsonb_array_elements_text($13::jsonb)) WHERE id=$14 AND host_id=$15`,values)
      await tx.query('DELETE FROM ticket_tiers WHERE event_id=$1',[id])
    }else await tx.query(`INSERT INTO events(title,description,category,cover,starts_at,city,area,address,capacity,age,approval,refund_bps,tags,id,host_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,ARRAY(SELECT jsonb_array_elements_text($13::jsonb)),$14,$15)`,values)
    for(const t of event.tiers) await tx.query('INSERT INTO ticket_tiers VALUES($1,$2,$3,$4,$5)',[randomUUID(),id,t.name,t.price,t.quantity])
    await audit(tx,user,event.id?'event.updated':'event.published',id)
    return {id}
  })
}
export async function cancelEvent(user:string,id:string){
  const db=await database()
  await db.transaction(async tx=>{
    const event=await one<{status:string;refund_bps:number}>(tx,'SELECT status,refund_bps FROM events WHERE id=$1 AND host_id=$2 FOR UPDATE',id,user)
    if(!event||event.status==='removed') throw new AppError('Event unavailable.',404)
    if(event.status==='cancelled') return
    const pending=await one(tx,"SELECT o.id FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id WHERE t.event_id=$1 AND o.state IN ('creating','pending') LIMIT 1",id)
    if(pending) throw new AppError('Reconcile open Razorpay orders before cancelling.',409)
    await tx.query("UPDATE events SET status='cancelled' WHERE id=$1",[id])
    await tx.query('UPDATE tickets SET voided_at=now() WHERE order_id IN (SELECT o.id FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id WHERE t.event_id=$1)',[id])
    await tx.query(`UPDATE payments p SET refund_amount=round(p.amount * $2::numeric / 10000)::int,refund_status='queued'
      FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id WHERE p.order_id=o.id AND t.event_id=$1 AND $2::int>0`,[id,event.refund_bps])
    await audit(tx,user,'event.cancelled',id)
  })
  const refunds=await db.query<{id:string;refund_amount:number}>(`SELECT p.id,p.refund_amount FROM payments p JOIN orders o ON o.id=p.order_id JOIN ticket_tiers t ON t.id=o.tier_id
    WHERE t.event_id=$1 AND p.refund_status='queued' AND p.refund_amount>0`,[id])
  for(const p of refunds){
    const claimed=await db.query("UPDATE payments SET refund_status='submitting' WHERE id=$1 AND refund_status='queued' RETURNING id",[p.id])
    if(!claimed.length) continue
    try {
      const refund=await razor<{id:string}>('payments/'+p.id+'/refund',{amount:p.refund_amount,reverse_all:true,receipt:p.id})
      await db.query("UPDATE payments SET gateway_refund=$1,refund_status='submitted' WHERE id=$2",[refund.id,p.id])
      await audit(db,user,'refund.submitted',refund.id)
    } catch(error){
      await audit(db,user,'refund.requires_reconciliation',p.id)
      throw error
    }
  }
  return {message:'Event cancelled. Tickets have been voided.'}
}