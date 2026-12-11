import { one, type DB } from './db'

export async function sendTicketEmail(db:DB,orderId:string){
  const {RESEND_API_KEY:key,TICKET_FROM_EMAIL:from}=process.env
  const origin=process.env.APP_URL||(process.env.VERCEL_URL?'https://'+process.env.VERCEL_URL:'')
  if(!key||!from||!origin) return
  const row=await one<{email:string|null;title:string}>(db,`SELECT u.email,e.title FROM tickets k JOIN orders o ON o.id=k.order_id
    JOIN users u ON u.id=o.user_id JOIN ticket_tiers t ON t.id=o.tier_id JOIN events e ON e.id=t.event_id WHERE o.id=$1`,orderId)
  if(!row?.email) return
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'ticket-'+orderId},
    body:JSON.stringify({from,to:[row.email],subject:'Your Afterhours ticket is confirmed',text:'Your ticket for '+row.title+' is ready. View your QR code and venue details at '+new URL('/tickets',origin).href}),
    signal:AbortSignal.timeout(10000)
  })
  if(!response.ok) throw new Error('Email provider rejected ticket confirmation')
}