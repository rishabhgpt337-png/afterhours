import {approveIdentity,beginIdentityCheck,providerEnabled} from './host-identity'
import { demo, one, type DB } from './db'
import { AppError, audit } from './payments'
import { z } from 'zod'

// Only opaque references to the private provider / operations case system.
// Never accept uploaded KYC documents, payment destinations or public URLs.
const reference = z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_-]{5,79}$/).refine(value=>!/[0-9]{9,}/.test(value.replace(/[-_]/g,'')))
const id = z.string().min(1).max(150)
const reason = z.enum(['no_show','fraud','cancelled','other'])
export const safetyInput = z.discriminatedUnion('action', [
  z.object({ action:z.literal('submit'), eventId:id, consent:z.literal(true), method:z.enum(['manual','provider']), venueCase:reference, providerCase:reference, contact:z.string().email().max(150), permits:z.literal(true) }).strict(),
  z.object({ action:z.literal('approve'), eventId:id, reference:z.string().uuid(),ageVerified:z.literal(true),phoneVerified:z.literal(true),contactVerified:z.literal(true), identity:z.literal(true), business:z.literal(true), legalAccount:z.literal(true), kyc:z.literal(true), venue:z.literal(true), policy:z.literal(true) }).strict(),
  z.object({ action:z.literal('reject'), eventId:id }).strict(),
  z.object({ action:z.literal('block'), eventId:id }).strict(),
  z.object({ action:z.literal('complete'), eventId:id, proof:reference }).strict(),
  z.object({ action:z.literal('confirm'), orderId:id }).strict(),
  z.object({ action:z.literal('dispute'), orderId:id, reason }).strict(),
  z.object({ action:z.literal('dismiss'), eventId:id, orderId:id, proof:reference }).strict(),
  z.object({ action:z.literal('cancel'), eventId:id, reason }).strict(),
])

const paid = `(EXISTS(SELECT FROM ticket_tiers WHERE event_id=e.id AND price_paise>0)
  OR EXISTS(SELECT FROM vip_tables WHERE event_id=e.id AND (deposit_paise>0 OR min_spend_paise>0)))`
const holds = `(EXISTS(SELECT FROM safety_cases sc JOIN orders so ON so.id=sc.order_id
   WHERE sc.event_id=e.id AND sc.status='open' AND so.status <> 'refunded')
  OR EXISTS(SELECT FROM reports WHERE (event_id=e.id OR target_user_id=e.organizer_id OR club_id=e.club_id)
      AND status IN ('open','investigating')))`

interface Provider {
  release(payoutId:string, amountPaise:number, currency:'INR'):Promise<string>
}
const mock:Provider = {
  async release(payoutId, amountPaise, currency) {
    if (!demo || currency !== 'INR' || !Number.isSafeInteger(amountPaise) || amountPaise<=0)
      throw new AppError('Settlement provider unavailable.',503)
    return 'mock_release_' + payoutId
  }
}
function requireProvider() {
  if (!demo) throw new AppError('Paid events require a provider with verified account holds and reconciliation.',503)
  return mock
}

async function cleared(db: DB, hostId: string) {
  const ok = await one(db,`SELECT p.id FROM profiles p JOIN host_clearances h ON h.host_id=p.id
    WHERE p.id=$1 AND NOT p.suspended AND p.role IN ('host','club_owner')
      AND h.risk_status='cleared' AND h.account_snapshot=p.razorpay_account_id
    FOR SHARE OF p,h`,hostId)
  if (!ok) throw new AppError('Organizer or payout account is not cleared.',403)
}

export async function assertPaidEventApproved(db:DB,eventId:string) {
  requireProvider()
  const event = await one<{ organizer_id:string, recipient:string }>(db,`
    SELECT e.organizer_id, COALESCE(c.owner_id,e.organizer_id) recipient FROM events e
    JOIN paid_event_reviews r ON r.event_id=e.id LEFT JOIN clubs c ON c.id=e.club_id
    JOIN host_identity_checks i ON i.event_id=e.id AND i.host_id=e.organizer_id
    JOIN profiles reviewer ON reviewer.id=i.reviewed_by AND reviewer.role='admin' AND NOT reviewer.suspended
    WHERE e.id=$1 AND i.reviewed_by=r.reviewed_by AND i.status='verified' AND i.reviewed_at>=i.consented_at
      AND i.verified_min_age>=e.age_restriction AND i.phone_verified AND i.contact_verified AND i.business_verified AND i.kyc_verified AND i.legal_account_verified AND i.venue_verified
      AND (i.method='manual' OR (i.method='demo' AND $2) OR (i.method='provider' AND $3))
      AND e.status IN ('published','completed') AND e.ends_at>e.starts_at
      AND e.age_restriction>=18 AND r.status='approved' AND r.reviewed_by<>e.organizer_id
      AND NOT EXISTS (SELECT FROM safety_cases sc JOIN orders so ON so.id=sc.order_id
        WHERE sc.event_id=e.id AND sc.status='open' AND so.status<>'refunded' AND sc.reason IN ('fraud','no_show','cancelled'))
      AND r.reviewed_by<>COALESCE(c.owner_id,e.organizer_id)
      AND (c.id IS NULL OR c.verification_status='verified')
    FOR SHARE OF e,r,i,reviewer`,eventId,demo,providerEnabled())
  if (!event) throw new AppError('Paid event approval is required.',403)
  await cleared(db,event.organizer_id)
  if(event.recipient!==event.organizer_id) await cleared(db,event.recipient)
}

export async function assertPublishable(tx:DB,eventId:string) {
  const row = await one<{ paid:boolean }>(tx,`SELECT ${paid} AS paid FROM events e
    WHERE e.id=$1 AND e.age_restriction>=18 AND e.status IN ('draft','published') FOR UPDATE`,eventId)
  if (!row || row.paid) throw new AppError('Paid events require independent review. Closed events cannot be republished.',409)
}

export async function cancelSafely(tx:DB,eventId:string,actorId:string,why:string) {
  const event=await one<{status:string}>(tx,'SELECT status FROM events WHERE id=$1 FOR UPDATE',eventId)
  if (!event) throw new AppError('Event not found.',404)
  if(event.status==='cancelled') return
  await tx.query("UPDATE events SET status='cancelled' WHERE id=$1",[eventId])
  await tx.query("UPDATE paid_event_reviews SET status='cancelled' WHERE event_id=$1",[eventId])
  const { refundCancelledEvent } = await import('./payments')
  await refundCancelledEvent(tx,eventId,actorId)
  await tx.query("UPDATE tickets SET status='voided' WHERE event_id=$1 AND status IN ('valid','checked_in')",[eventId])
  await tx.query(`UPDATE safety_cases SET status='refunded',reviewed_by=$2 WHERE event_id=$1 AND
    order_id IN (SELECT id FROM orders WHERE event_id=$1 AND status='refunded')`,[eventId,actorId])
  await audit(tx,actorId,'event.cancelled',eventId,'event',{reason:why})
}

const independent = `NOT EXISTS (SELECT FROM club_staff cs WHERE cs.club_id=e.club_id AND cs.user_id=p.id AND cs.status='active')
  AND p.id<>e.organizer_id AND p.id<>COALESCE(c.owner_id,e.organizer_id)
  AND p.role='attendee' AND NOT p.suspended AND p.is_verified`
const checked = `EXISTS (SELECT FROM tickets t JOIN profiles gate ON gate.id=t.checked_in_by
  JOIN door_age_checks age_check ON age_check.ticket_id=t.id AND age_check.staff_id=gate.id
    AND age_check.minimum_age>=greatest(18,e.age_restriction)
  WHERE t.order_id=o.id AND t.event_id=e.id AND t.status='checked_in'
  AND t.checked_in_at BETWEEN e.starts_at - interval '2 hours' AND e.ends_at
  AND gate.id<>p.id AND gate.id<>e.organizer_id AND gate.id<>COALESCE(c.owner_id,e.organizer_id)
  AND gate.role IN ('staff','admin') AND NOT gate.suspended)`
const evidence = `(SELECT count(DISTINCT p.id)::int FROM orders o
  JOIN payment_receipts verified ON verified.order_id=o.id AND verified.amount_paise=o.total_paise
    AND verified.payment_id=o.gateway_payment_id AND verified.currency='INR' AND verified.mode='demo'
  JOIN profiles p ON p.id=o.user_id JOIN attendance_confirmations ac ON ac.order_id=o.id AND ac.user_id=p.id
  WHERE o.event_id=e.id AND o.status='confirmed' AND o.total_paise>0 AND o.paid_at IS NOT NULL
    AND o.gateway_payment_id IS NOT NULL AND NOT EXISTS (SELECT FROM payment_refunds WHERE order_id=o.id)
    AND ac.confirmed_at>=e.ends_at AND ${independent} AND ${checked})`

export async function buyerStatus(db:DB,userId:string,orderId:string) {
  const row=await one<{confirmation:boolean,dispute:string|null}>(db,`SELECT ac.order_id IS NOT NULL AS confirmation,
    CASE WHEN sc.order_id IS NOT NULL AND o.status='refunded' THEN 'refunded' ELSE sc.status END AS dispute
    FROM orders o LEFT JOIN attendance_confirmations ac ON ac.order_id=o.id LEFT JOIN safety_cases sc ON sc.order_id=o.id
    WHERE o.id=$1 AND o.user_id=$2`,orderId,userId)
  if (!row) throw new AppError('Order not found.',404)
  return row
}

async function buyerAction(tx:DB,userId:string,orderId:string,issue?:string) {
  const row=await one<{event_id:string, eligible:boolean}>(tx,`SELECT e.id AS event_id,
    (e.ends_at<=now() AND e.status IN ('published','completed') AND ${independent} AND ${checked}) AS eligible
    FROM orders o JOIN profiles p ON p.id=o.user_id JOIN events e ON e.id=o.event_id LEFT JOIN clubs c ON c.id=e.club_id
    WHERE o.id=$1 AND o.user_id=$2 AND o.status='confirmed' AND o.total_paise>0 FOR UPDATE OF e,o`,orderId,userId)
  if(!row) throw new AppError('Confirmed paid booking required.',404)
  if (issue) {
    const inserted=await one(tx,`INSERT INTO safety_cases(order_id,event_id,reason) VALUES ($1,$2,$3)
      ON CONFLICT(order_id) DO UPDATE SET status='open',reason=excluded.reason,created_at=now(),reviewed_by=NULL,review_case=NULL WHERE safety_cases.status='resolved' AND safety_cases.reason<>excluded.reason RETURNING order_id`,orderId,row.event_id,issue)
    if(inserted) await audit(tx,userId,'safety.dispute',orderId,'order',{reason:issue})
  } else {
    if(!row.eligible) throw new AppError('Confirm after the event with a verified account and independent door scan.',409)
    const inserted=await one(tx,`INSERT INTO attendance_confirmations(order_id,user_id) VALUES ($1,$2)
      ON CONFLICT DO NOTHING RETURNING order_id`,orderId,userId)
    if(inserted) await audit(tx,userId,'safety.confirm',orderId,'order')
  }
  return buyerStatus(tx,userId,orderId)
}

async function requireReviewer(tx:DB,userId:string,eventId:string) {
  if(!await one(tx,`SELECT p.id FROM profiles p JOIN events e ON e.id=$2 LEFT JOIN clubs c ON c.id=e.club_id
    WHERE p.id=$1 AND p.role='admin' AND NOT p.suspended AND p.id<>e.organizer_id
    AND p.id<>COALESCE(c.owner_id,e.organizer_id)
    AND NOT EXISTS(SELECT FROM club_staff WHERE club_id=e.club_id AND user_id=p.id)
    AND NOT EXISTS(SELECT FROM orders WHERE event_id=e.id AND user_id=p.id) FOR SHARE OF p`,userId,eventId))
    throw new AppError('Independent administrator required.',403)
}

export async function safetyAction(db:DB,userId:string,raw:unknown) {
  const input=safetyInput.parse(raw)
  return db.transaction(async tx=>{
    if(input.action==='confirm'||input.action==='dispute')
      return buyerAction(tx,userId,input.orderId,input.action==='dispute'?input.reason:undefined)
    const id=input.eventId
    const event=await one<{organizer_id:string,recipient:string,status:string,paid:boolean,valid:boolean,ended:boolean}>(tx,`
      SELECT e.organizer_id,COALESCE(c.owner_id,e.organizer_id) recipient,e.status,${paid} paid,
        e.ends_at>e.starts_at AND e.starts_at>now() AND e.age_restriction>=18 AND length(trim(e.venue_address))>=5 AS valid,
        e.ends_at<=now() ended FROM events e LEFT JOIN clubs c ON c.id=e.club_id WHERE e.id=$1 FOR UPDATE OF e`,id)
    if(!event) throw new AppError('Event not found.',404)
    if(input.action==='submit'){
      if(userId!==event.organizer_id || !await one(tx,"SELECT id FROM profiles WHERE id=$1 AND role IN ('host','club_owner') AND NOT suspended",userId))
        throw new AppError('Only the organizer may submit.',403)
      if(!event.valid || !event.paid || event.status!=='draft') throw new AppError('Submit a future paid draft with an end time.',409)
      await tx.query(`INSERT INTO host_clearances(host_id,provider_case) VALUES ($1,$2)
        ON CONFLICT(host_id) DO UPDATE SET provider_case=excluded.provider_case
        WHERE host_clearances.risk_status='pending'`,[userId,input.providerCase])
      await tx.query(`INSERT INTO paid_event_reviews(event_id,venue_case,contact) VALUES ($1,$2,$3)
        ON CONFLICT(event_id) DO UPDATE SET venue_case=excluded.venue_case,contact=excluded.contact,status='pending',
        reviewed_by=NULL,reviewed_at=NULL`,[id,input.venueCase,input.contact])
      await beginIdentityCheck(tx,id,userId,input.method)
    } else {
      await requireReviewer(tx,userId,id)
      if(input.action==='approve'){
        if (!event.valid || !event.paid || event.status!=='draft') throw new AppError('Only future paid drafts qualify.',409)
        await approveIdentity(tx,id,userId,input.reference)
        const approved=await one(tx,`UPDATE paid_event_reviews SET status='approved',reviewed_by=$2,reviewed_at=now()
          WHERE event_id=$1 AND status='pending' RETURNING event_id`,id,userId)
        if(!approved) throw new AppError('Pending venue review required.',409)
        await tx.query(`UPDATE host_clearances h SET risk_status='cleared',account_snapshot=p.razorpay_account_id,
          reviewed_by=$2,reviewed_at=now() FROM profiles p WHERE h.host_id=$1 AND p.id=h.host_id
          AND h.risk_status='pending' AND length(p.razorpay_account_id)>0`,[event.organizer_id,userId])
        await cleared(tx,event.organizer_id)
        if(event.recipient!==event.organizer_id) await cleared(tx,event.recipient)
        // Signoff alone never opens live sales. No production hold provider is integrated.
        if(demo){
          await tx.query("UPDATE events SET status='published' WHERE id=$1",[id])
          await assertPaidEventApproved(tx,id)
        }
      } else if(input.action==='reject'){
        if(!await one(tx,`UPDATE paid_event_reviews SET status='rejected',reviewed_by=$2,reviewed_at=now()
          WHERE event_id=$1 AND status='pending' RETURNING event_id`,id,userId)) throw new AppError('No pending review.',409)
        await tx.query("UPDATE host_identity_checks SET status='rejected',reviewed_by=$2,reviewed_at=now() WHERE event_id=$1 AND status IN ('pending','verified')",[id,userId])
      } else if(input.action==='block'){
        await tx.query("UPDATE host_clearances SET risk_status='blocked',reviewed_by=$2,reviewed_at=now() WHERE host_id=$1",[event.organizer_id,userId])
      } else if(input.action==='cancel'){
        await cancelSafely(tx,id,userId,input.reason)
      } else if(input.action==='dismiss'){
        if(!await one(tx,`UPDATE safety_cases SET status='resolved',reviewed_by=$3,review_case=$4
          WHERE event_id=$1 AND order_id=$2 AND status='open' RETURNING order_id`,id,input.orderId,userId,input.proof))
          throw new AppError('No open dispute.',409)
      } else if(input.action==='complete'){
        if(event.status!=='published'|| !event.ended) throw new AppError('Wait for event end.',409)
        await assertPaidEventApproved(tx,id)
        const proof=await one(tx,`SELECT e.id FROM events e LEFT JOIN clubs c ON c.id=e.club_id
          WHERE e.id=$1 AND NOT ${holds} AND ${evidence}>=2`,id)
        if(!proof) throw new AppError('Resolve disputes and verify two independent checked-in buyers first.',409)
        await tx.query(`UPDATE paid_event_reviews SET completion_case=$2,completed_by=$3,completed_at=now() WHERE event_id=$1`,[id,input.proof,userId])
        await tx.query("UPDATE events SET status='completed' WHERE id=$1",[id])
      }
    }
    await audit(tx,userId,'safety.'+input.action,id,'event',input.action==='submit'?{permits:true,consent:true,method:input.method}:{})
    return {ok:true}
  })
}

export async function managePayout(tx:DB,adminId:string,payoutId:string,operation:'approve'|'hold'|'fail') {
  const gateway=requireProvider()
  const row=await one<{event_id:string,status:string,amount_paise:number,transfer_id:string}>(tx,`
    SELECT o.event_id,py.status,py.amount_paise,py.transfer_id FROM payouts py JOIN orders o ON o.id=py.order_id
    JOIN events e ON e.id=o.event_id WHERE py.id=$1 AND py.recipient_type IN ('organizer','club')
    FOR UPDATE OF e,o,py`,payoutId)
  if(!row) throw new AppError('A reconciled event payout is required.',409)
  await requireReviewer(tx,adminId,row.event_id)
  if(operation==='approve'&&row.status==='processed'&&row.transfer_id==='mock_release_'+payoutId) return
  if(!['on_hold','pending'].includes(row.status)||row.transfer_id) throw new AppError('Payout is closed.',409)
  if(operation==='approve'){
    if(await one(tx,`SELECT e.id FROM events e WHERE e.id=$1 AND ${holds}`,row.event_id))
      throw new AppError('Hold active. Resolve open disputes before settlement.',409)
    await assertPaidEventApproved(tx,row.event_id)
    const eligible=await one(tx,`SELECT py.id FROM payouts py JOIN orders o ON o.id=py.order_id
      JOIN events e ON e.id=o.event_id LEFT JOIN clubs c ON c.id=e.club_id
      JOIN paid_event_reviews r ON r.event_id=e.id JOIN payment_receipts cap ON cap.order_id=o.id
      WHERE py.id=$1 AND py.hold_until<=now() AND e.status='completed' AND e.ends_at<=now()-interval '48 hours'
        AND r.completed_at>=e.ends_at AND r.completed_by<>e.organizer_id AND r.completion_case IS NOT NULL
        AND py.recipient_id=COALESCE(c.owner_id,e.organizer_id) AND py.club_id IS NOT DISTINCT FROM e.club_id
        AND o.status='confirmed' AND o.paid_at IS NOT NULL AND o.gateway_payment_id=cap.payment_id
        AND cap.mode='demo' AND cap.currency='INR' AND cap.amount_paise=o.total_paise AND py.amount_paise=o.organizer_net_paise
        AND o.total_paise=o.organizer_net_paise::bigint+o.platform_fee_paise+o.gateway_fee_paise
        AND o.total_paise=o.unit_price_paise::bigint*o.quantity-o.discount_paise+o.gateway_fee_paise
        AND NOT EXISTS(SELECT FROM payment_refunds WHERE order_id=o.id)
        AND NOT ${holds} AND ${evidence}>=2`,payoutId)
    if(!eligible) throw new AppError('Hold active. Check end time + 48h, independent attendance, proof, disputes and captured amounts.',409)
    const transfer=await gateway.release(payoutId,row.amount_paise,'INR')
    await tx.query("UPDATE payouts SET status='processed',transfer_id=$2 WHERE id=$1",[payoutId,transfer])
  } else {
    await tx.query('UPDATE payouts SET status=$2 WHERE id=$1',[payoutId,operation==='hold'?'on_hold':'failed'])
  }
  await audit(tx,adminId,'payout.'+operation,payoutId,'payout',{amount_paise:row.amount_paise,mock:true})
}

export async function reviewQueue(db:DB,userId:string) {
  const actor=await one<{role:string}>(db,"SELECT role FROM profiles WHERE id=$1 AND NOT suspended",userId)
  if(!actor||!['admin','host','club_owner'].includes(actor.role)) throw new AppError('Host or admin access required.',403)
  const admin=actor.role==='admin'
  const events=await db.query<{
    id:string,title:string,status:string,age_restriction:number,starts_at:string,ends_at:string|null,venue_name:string,
    refund_policy_bps:number,refund_deadline_hours:number,risk_status:string|null,review:string|null,
    contact:string|null,venue_case:string|null,provider_case:string|null,completion_case:string|null,
    confirmations:number,disputed:boolean,account_linked:boolean,identity_status:string|null,identity_method:string|null,reference:string|null
  }>(`SELECT e.id,e.title,e.status,e.age_restriction,e.starts_at,e.ends_at,e.venue_name,
    e.refund_policy_bps,e.refund_deadline_hours,h.risk_status,r.status AS review,r.contact,
    r.venue_case,h.provider_case,r.completion_case,${evidence} AS confirmations,${holds} AS disputed,
    i.status AS identity_status,i.method AS identity_method,i.reference,
    p.razorpay_account_id IS NOT NULL AS account_linked
    FROM events e LEFT JOIN clubs c ON c.id=e.club_id JOIN profiles p ON p.id=e.organizer_id
    LEFT JOIN host_clearances h ON h.host_id=e.organizer_id LEFT JOIN paid_event_reviews r ON r.event_id=e.id
    LEFT JOIN host_identity_checks i ON i.event_id=e.id
    WHERE ($1 OR e.organizer_id=$2) AND ${paid}
    ORDER BY CASE WHEN ${holds} THEN 0 WHEN r.status='pending' THEN 1 ELSE 2 END,e.starts_at DESC LIMIT 200`,[admin,userId])
  const cases=admin?await db.query<{order_id:string,event_id:string,reason:string}>(`SELECT sc.order_id,sc.event_id,sc.reason FROM safety_cases sc JOIN orders o ON o.id=sc.order_id
    WHERE sc.status='open' AND o.status<>'refunded' ORDER BY sc.created_at LIMIT 200`):[]
  return {events,cases,admin,demo,providerAvailable:providerEnabled()}
}
