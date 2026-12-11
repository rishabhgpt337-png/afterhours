import { z } from 'zod'
import { database } from '@/lib/db'
import { sendTicketEmail } from '@/lib/email'
import { capture, validSignature, audit, AppError } from '@/lib/payments'

const payment=z.object({id:z.string(),order_id:z.string(),amount:z.number().int(),currency:z.string(),status:z.string()})
export async function POST(req:Request){
  const secret=process.env.RAZORPAY_WEBHOOK_SECRET
  if(!secret) return new Response('Webhook secret missing',{status:503})
  const raw=await req.text()
  if(!validSignature(raw,req.headers.get('x-razorpay-signature')||'',secret)) return new Response('Invalid signature',{status:401})
  try{
    const data=JSON.parse(raw)
    const db=await database()
    if(data.event==='payment.captured'){
      const order=await capture(db,payment.parse(data.payload.payment.entity))
      if(order?.tier_id) await sendTicketEmail(db,order.id)
    }
    if(['transfer.processed','transfer.failed'].includes(data.event)){
      const t=z.object({id:z.string(),source:z.string(),amount:z.number().int()}).parse(data.payload.transfer.entity)
      const rows=await db.query(`UPDATE payouts p SET transfer_id=$1,state=$2 FROM orders o JOIN payments pay ON pay.order_id=o.id
        WHERE p.order_id=o.id AND (o.gateway_order=$3 OR pay.id=$3) AND p.net=$4 AND (p.transfer_id IS NULL OR p.transfer_id=$1)
        AND (p.state<>'processed' OR $2='processed') RETURNING p.order_id`,[t.id,data.event==='transfer.processed'?'processed':'failed',t.source,t.amount])
      if(!rows.length) return new Response('Transfer not registered yet',{status:503})
      await audit(db,'razorpay',data.event,t.id)
    }
    if(['refund.processed','refund.failed'].includes(data.event)){
      const r=z.object({id:z.string(),payment_id:z.string(),amount:z.number().int()}).parse(data.payload.refund.entity)
      const rows=await db.query("UPDATE payments SET refund_status=$1 WHERE id=$2 AND gateway_refund=$3 AND refund_amount=$4 AND (refund_status<>'processed' OR $1='processed') RETURNING id",[data.event==='refund.processed'?'processed':'failed',r.payment_id,r.id,r.amount])
      if(!rows.length) return new Response('Refund not registered yet',{status:503})
    }
    return Response.json({ok:true})
  }catch(error){
    if(error instanceof SyntaxError||error instanceof z.ZodError) return new Response('Invalid payload',{status:400})
    return new Response('Webhook could not be applied',{status:error instanceof AppError?error.status:500})
  }
}