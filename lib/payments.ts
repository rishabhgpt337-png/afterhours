import { createHmac,randomUUID,timingSafeEqual } from 'node:crypto'
import { database, demo, one, type DB } from './db'
import { sendTicketEmail } from './email'

export class AppError extends Error { constructor(message:string,public status=400,public definitive=false){super(message)} }
export const sign=(value:string,secret:string)=>createHmac('sha256',secret).update(value).digest('hex')
export function validSignature(value:string,signature:string,secret:string){
  return /^[a-f0-9]{64}$/i.test(signature) && timingSafeEqual(Buffer.from(sign(value,secret),'hex'),Buffer.from(signature,'hex'))
}
export function feeBreakdown(price:number,commissionBps:number,gatewayBps:number){
  const commission=Math.round(price*commissionBps/10000)
  const gatewayFee=Math.round(price*gatewayBps/10000)
  return {commission,gatewayFee,amount:price+gatewayFee,hostNet:price-commission}
}
export async function razor<T>(endpoint:string,body:unknown){
  const {RAZORPAY_KEY_ID:key,RAZORPAY_KEY_SECRET:secret}=process.env
  if(!key||!secret) throw new AppError('Paid checkout requires Razorpay credentials.',503)
  const response=await fetch('https://api.razorpay.com/v1/'+endpoint,{
    method:'POST',headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)
  })
  if(!response.ok) throw new AppError('Razorpay rejected the request. Check the provider dashboard.',502,response.status>=400&&response.status<500&&response.status!==429)
  return await response.json() as T
}
export type FeeConfig={host_fee:number;commission_bps:number;gateway_bps:number}
const defaultConfig:FeeConfig={host_fee:49900,commission_bps:500,gateway_bps:236}
export const config=async (db:DB)=>(await one<FeeConfig>(db,'SELECT * FROM platform_config WHERE id=1'))??defaultConfig
export const audit=(db:DB,actor:string,action:string,ref:string)=>db.query('INSERT INTO audit_logs(actor,action,reference) VALUES($1,$2,$3)',[actor,action,ref])
type Order={id:string;state:string;user_id:string;tier_id:string|null;amount:number;host_net:number;gateway_order:string|null}
const checkout=(o:Order)=>({state:o.state,orderId:o.gateway_order,amount:o.amount,key:process.env.RAZORPAY_KEY_ID})
const active="('requested','approved','creating','pending','confirmed')"
export async function reserve(db:DB,user:string,tierId:string,ageAccepted:boolean){
  return db.transaction(async tx=>{
    const tier=await one<{event_id:string;price:number;quantity:number}>(tx,'SELECT * FROM ticket_tiers WHERE id=$1',tierId)
    if(!tier) throw new AppError('Ticket tier unavailable.',404)
    const event=await one<{id:string;host_id:string;capacity:number;age:number;approval:boolean;status:string;starts_at:string}>(tx,'SELECT * FROM events WHERE id=$1 FOR UPDATE',tier.event_id)
    if(!event||event.status!=='published'||new Date(event.starts_at)<=new Date()) throw new AppError('Event is unavailable.',409)
    const host=await one<{account_id:string|null;status:string}>(tx,'SELECT account_id,status FROM host_profiles WHERE user_id=$1',event.host_id)
    if(!host||host.status!=='approved') throw new AppError('Event is unavailable.',409)
    if(event.age && !ageAccepted) throw new AppError('Confirm the age requirement and terms.')
    const existing=await one<Order>(tx,'SELECT * FROM orders WHERE user_id=$1 AND tier_id=$2 AND state IN '+active,user,tierId)
    if(existing && existing.state!=='approved') return {order:existing,create:false}
    const counts=await one<{total:number;tier:number}>(tx,`SELECT count(*)::int AS total,count(*) FILTER (WHERE t.id=$1)::int AS tier
      FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id WHERE t.event_id=$2 AND o.state IN ('creating','pending','confirmed')`,tierId,event.id)
    if(counts.total>=event.capacity||counts.tier>=tier.quantity) throw new AppError('This ticket tier has sold out.',409)
    const id=existing?.id||randomUUID()
    const state=event.approval&&!existing?'requested':tier.price?'creating':'confirmed'
    if(state==='creating' && (!host.account_id||!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET)) throw new AppError('Paid checkout requires a configured Razorpay Route account for this host.',503)
    const settings=await config(tx)
    const fees=feeBreakdown(tier.price,settings.commission_bps,settings.gateway_bps)
    if(existing) await tx.query('UPDATE orders SET state=$1,amount=$2,commission=$3,gateway_fee=$4,host_net=$5 WHERE id=$6',[state,fees.amount,fees.commission,fees.gatewayFee,fees.hostNet,id])
    else await tx.query('INSERT INTO orders(id,user_id,tier_id,state,amount,commission,gateway_fee,host_net) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,user,tierId,state,fees.amount,fees.commission,fees.gatewayFee,fees.hostNet])
    if(state==='confirmed') await issue(tx,id,user)
    await audit(tx,user,'ticket.'+state,id)
    return {order:{id,state,user_id:user,tier_id:tierId,amount:fees.amount,host_net:fees.hostNet,gateway_order:null},create:state==='creating',account:host.account_id, holdUntil:Math.max(Math.floor(Date.now()/1000)+86400,Math.floor(new Date(event.starts_at).getTime()/1000)+86400)}
  })
}
async function issue(db:DB,id:string,user:string){
  await db.query('INSERT INTO tickets(id,order_id) VALUES($1,$2) ON CONFLICT(order_id) DO NOTHING',[randomUUID(),id])
  await db.query('INSERT INTO notifications(id,user_id,body) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,user,'Your ticket is confirmed. Open My Tickets to view it.'])
}
async function gatewayOrder(db:DB,order:Order,account?:string|null,holdUntil?:number){
  let provider:{id:string}
  try {
    provider=await razor<{id:string}>('orders',{amount:order.amount,currency:'INR',receipt:order.id,notes:{local_order_id:order.id},
      ...(account&&order.host_net>0?{transfers:[{account,amount:order.host_net,currency:'INR',on_hold:true,on_hold_until:holdUntil}]}:{})})
  } catch(error){
    if(error instanceof AppError&&error.definitive) await db.query("UPDATE orders SET state='failed' WHERE id=$1 AND state='creating'",[order.id])
    await audit(db,order.user_id,'razorpay.order.error',order.id)
    throw error
  }
  await db.query("UPDATE orders SET gateway_order=$1,state='pending' WHERE id=$2 AND state='creating'",[provider.id,order.id])
  await audit(db,order.user_id,'razorpay.order.created',order.id)
  return checkout({...order,state:'pending',gateway_order:provider.id})
}
export async function buy(user:string,tier:string,age:boolean){
  const db=await database()
  const result=await reserve(db,user,tier,age)
  if(result.order.state==='confirmed') await sendTicketEmail(db,result.order.id).catch(error=>console.error(error))
  return result.create?gatewayOrder(db,result.order,result.account,result.holdUntil):checkout(result.order)
}
export async function hostCheckout(user:string){
  if(!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET) throw new AppError('Configure Razorpay test credentials to unlock hosting.',503)
  const db=await database()
  const {order,create}=await db.transaction(async tx=>{
    await tx.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user])
    const host=await one<{paid:boolean}>(tx,'SELECT paid FROM host_profiles WHERE user_id=$1',user)
    if(host?.paid) throw new AppError('The signup fee has already been paid.',409)
    const existing=await one<Order>(tx,"SELECT * FROM orders WHERE user_id=$1 AND tier_id IS NULL AND state IN ('creating','pending')",user)
    if(existing) return {order:existing,create:false}
    const order:Order={id:randomUUID(),state:'creating',user_id:user,tier_id:null,amount:(await config(tx)).host_fee,host_net:0,gateway_order:null}
    await tx.query('INSERT INTO orders(id,user_id,state,amount) VALUES($1,$2,$3,$4)',[order.id,user,order.state,order.amount])
    return {order,create:true}
  })
  return create?gatewayOrder(db,order):checkout(order)
}
export async function capture(db:DB,payment:{id:string;order_id:string;amount:number;currency:string;status:string}){
  if(payment.currency!=='INR'||payment.status!=='captured') return
  return db.transaction(async tx=>{
    const order=await one<Order>(tx,'SELECT * FROM orders WHERE gateway_order=$1 FOR UPDATE',payment.order_id)
    if(!order) throw new AppError('Gateway order is not registered yet.',503)
    if(order.state==='confirmed'){
      const known=await one(tx,'SELECT id FROM payments WHERE id=$1 AND order_id=$2 AND amount=$3',payment.id,order.id,payment.amount)
      if(!known) throw new AppError('Payment does not match the captured order.',409)
      return order
    }
    if(order.state!=='pending'||order.amount!==payment.amount) throw new AppError('Payment does not match the order.',409)
    await tx.query('INSERT INTO payments(id,order_id,amount) VALUES($1,$2,$3)',[payment.id,order.id,payment.amount])
    await tx.query("UPDATE orders SET state='confirmed' WHERE id=$1",[order.id])
    if(order.tier_id){
      await issue(tx,order.id,order.user_id)
      if(order.host_net>0) await tx.query("INSERT INTO payouts(order_id,host_id,net) SELECT $1,e.host_id,$2 FROM events e JOIN ticket_tiers t ON t.event_id=e.id WHERE t.id=$3",[order.id,order.host_net,order.tier_id])
    } else await tx.query('INSERT INTO host_profiles(user_id,paid) VALUES($1,true) ON CONFLICT(user_id) DO UPDATE SET paid=true',[order.user_id])
    await audit(tx,order.user_id,'payment.captured',order.id)
    return order
  })
}
export function ticketCode(id:string){
  const secret=process.env.TICKET_SECRET || (demo?'local-afterhours-demo-key':'')
  if(!secret) throw new AppError('TICKET_SECRET is required.',503)
  return id+'.'+sign(id,secret)
}