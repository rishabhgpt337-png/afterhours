import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import QRCode from 'qrcode'
import { createClient } from '@supabase/supabase-js'
import { viewer, supabase, supabaseConfig } from '@/lib/auth'
import { database, demo, one } from '@/lib/db'
import { AppError, audit, buy, config, hostCheckout, ticketCode, validSignature } from '@/lib/payments'
import { cancelEvent, eventForm, saveEvent } from '@/lib/hosting'
import type { Ticket } from '@/lib/model'

const id=z.string().min(1).max(120)
const short=z.string().trim().max(80)
function requestOrigin(req:Request){
  const reqUrl=new URL(req.url)
  const host=(req.headers.get('x-forwarded-host')||req.headers.get('host')||reqUrl.host).split(',')[0].trim()
  const localHost=/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  const proto=(req.headers.get('x-forwarded-proto')||(localHost?'http':'https')).split(',')[0].trim()
  return `${proto}://${host}`
}
function allowedOrigins(req:Request){
  const origins=new Set<string>([requestOrigin(req)])
  for(const raw of [process.env.APP_URL,process.env.NEXT_PUBLIC_APP_URL,process.env.VERCEL_URL?`https://${process.env.VERCEL_URL}`:'']){
    if(!raw) continue
    try{origins.add(new URL(raw.trim()).origin)}catch{}
  }
  return origins
}
export async function POST(req:Request){
  try{
    const origin=req.headers.get('origin')
    if(!origin||!allowedOrigins(req).has(origin)) throw new AppError('Invalid origin.',403)
    const type=new URL(req.url).searchParams.get('type')
    if(!demo&&['email','otp','google','logout'].includes(type||'')){
      const {url,key}=supabaseConfig()
      if(!url||!key) throw new AppError('Configure Supabase Auth environment variables to sign in.',503)
      const auth=await supabase()
      const callback=new URL('/auth/callback',origin).href
      if(type==='logout'){await auth.auth.signOut();return Response.json({ok:true})}
      if(type==='google'){
        const {data,error}=await auth.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback}})
        if(error) throw new AppError(error.message)
        return Response.json({url:data.url})
      }
      const body=z.object({email:z.email(),token:z.string().optional()}).parse(await req.json())
      const {error}=type==='email'?await auth.auth.signInWithOtp({email:body.email,options:{emailRedirectTo:callback}}):await auth.auth.verifyOtp({email:body.email,token:z.string().trim().regex(/^\d{6,8}$/).parse(body.token),type:'email'})
      if(error) throw new AppError(error.message)
      return Response.json({ok:true})
    }
    const db=await database()
    const user=await viewer()
    if(!user) throw new AppError('Sign in to continue.',401)
    const limit=await one<{hits:number}>(db,`INSERT INTO rate_limits(bucket,window_id) VALUES($1,$2)
      ON CONFLICT(bucket,window_id) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits`,user.id,Math.floor(Date.now()/60000))
    if(limit.hits>60) throw new AppError('Too many requests. Try again in a minute.',429)
    if(type==='upload'){
      const file=(await req.formData()).get('cover')
      if(!(file instanceof File)||file.size>3_000_000||!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new AppError('Choose a JPEG, PNG or WebP under 3 MB.')
      const bytes=Buffer.from(await file.arrayBuffer())
      const png=bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'
      const jpeg=bytes.subarray(0,3).toString('hex')==='ffd8ff'
      const webp=bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'
      if(!(file.type==='image/png'&&png||file.type==='image/jpeg'&&jpeg||file.type==='image/webp'&&webp)) throw new AppError('The image does not match its file type.')
      const host=await one(db,"SELECT user_id FROM host_profiles WHERE user_id=$1 AND status='approved'",user.id)
      if(!host) throw new AppError('A host account is required.',403)
      const serviceKey=(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY||'').trim()
      const {url:supabaseUrl}=supabaseConfig()
      if(!serviceKey||!supabaseUrl) throw new AppError('Configure Supabase Storage to upload images.',503)
      const storage=createClient(supabaseUrl,serviceKey).storage.from('event-covers')
      const key=user.id+'/'+randomUUID()+'.'+file.type.split('/')[1]
      const {error}=await storage.upload(key,bytes,{contentType:file.type})
      if(error) throw new AppError('Image upload failed.',502)
      return Response.json({url:storage.getPublicUrl(key).data.publicUrl})
    }
    const body=await req.json()
    const entity=()=>id.parse(body.id)
    let result:unknown={ok:true}
    switch(type){
      case 'buy': result=await buy(user.id,entity(),body.age===true);break
      case 'host-pay': result=await hostCheckout(user.id);break
      case 'save-event': result=await saveEvent(user.id,eventForm.parse(body));break
      case 'cancel-event': result=await cancelEvent(user.id,entity());break
      case 'profile': {
        const profile=z.object({name:short.min(2),bio:z.string().max(400),city:short,instagram:short,avatar:z.union([z.literal(''),z.url().regex(/^https:\/\//)])}).parse(body)
        await db.query('UPDATE users SET name=$1,bio=$2,city=$3,instagram=$4,avatar=$5 WHERE id=$6',[profile.name,profile.bio,profile.city,profile.instagram,profile.avatar,user.id]);break
      }
      case 'follow': {
        if(body.enabled===false) await db.query('DELETE FROM follows WHERE user_id=$1 AND host_id=$2',[user.id,entity()])
        else await db.query("INSERT INTO follows SELECT $1,user_id FROM host_profiles WHERE user_id=$2 AND status='approved' ON CONFLICT DO NOTHING",[user.id,entity()])
        break
      }
      case 'interest': {
        if(body.enabled===false) await db.query('DELETE FROM interests WHERE user_id=$1 AND event_id=$2',[user.id,entity()])
        else await db.query("INSERT INTO interests SELECT $1,id FROM events WHERE id=$2 AND status='published' ON CONFLICT DO NOTHING",[user.id,entity()])
        break
      }
      case 'report': {
        const column=body.host===true?'host_id':'event_id'
        await db.query(`INSERT INTO reports(id,user_id,${column},reason) VALUES($1,$2,$3,$4)`,[randomUUID(),user.id,entity(),z.string().trim().min(5).max(500).parse(body.reason)]);break
      }
      case 'rating': {
        const rows=await db.query(`INSERT INTO ratings SELECT $1,e.id,$3 FROM events e WHERE e.id=$2 AND e.starts_at<now() AND EXISTS(
          SELECT 1 FROM tickets k JOIN orders o ON o.id=k.order_id JOIN ticket_tiers t ON t.id=o.tier_id
          WHERE t.event_id=e.id AND o.user_id=$1 AND k.voided_at IS NULL AND k.checked_in_at IS NOT NULL)
          ON CONFLICT(user_id,event_id) DO UPDATE SET stars=excluded.stars RETURNING event_id`,[user.id,entity(),z.number().int().min(1).max(5).parse(body.stars)])
        if(!rows.length) throw new AppError('Only checked-in attendees can rate after the event.',403)
        break
      }
      case 'approve-ticket': {
        const rows=await db.query(`UPDATE orders o SET state=$1 FROM ticket_tiers t JOIN events e ON e.id=t.event_id
          WHERE o.id=$2 AND o.tier_id=t.id AND e.host_id=$3 AND e.status='published' AND o.state='requested' RETURNING o.id`,[body.approve===true?'approved':'declined',entity(),user.id])
        if(!rows.length) throw new AppError('Request unavailable.',404)
        break
      }
      case 'check-in': {
        const token=z.string().max(180).parse(body.code)
        const [ticket,signature,...extra]=token.split('.')
        const secret=process.env.TICKET_SECRET||(demo?'local-afterhours-demo-key':'')
        if(!secret||!signature||extra.length||!validSignature(ticket,signature,secret)) throw new AppError('Invalid ticket code.')
        const rows=await db.query(`UPDATE tickets k SET checked_in_at=now() FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id JOIN events e ON e.id=t.event_id
          WHERE k.id=$1 AND k.order_id=o.id AND e.host_id=$2 AND e.status='published' AND k.voided_at IS NULL AND k.checked_in_at IS NULL RETURNING k.id`,[ticket,user.id])
        if(!rows.length) throw new AppError('Ticket already checked in or unavailable for your events.',409)
        break
      }
      case 'link-account': {
        const account=z.string().regex(/^acc_[a-zA-Z0-9]+$/).parse(body.account)
        const rows=await db.query("UPDATE host_profiles SET account_id=$1,status='pending' WHERE user_id=$2 AND paid AND status<>'suspended' AND account_id IS NULL RETURNING user_id",[account,user.id])
        if(!rows.length) throw new AppError('Pay the host fee before submitting an account.',403)
        await audit(db,user.id,'host.account_submitted',user.id);break
      }
      case 'fees': case 'moderate': {
        if(user.role!=='admin') throw new AppError('Administrator access required.',403)
        await db.transaction(async tx=>{
          if(type==='fees'){
            const f=z.object({host:z.number().int().min(100).max(10000000),commission:z.number().int().min(0).max(10000),gateway:z.number().int().min(0).max(10000)}).parse(body)
            await tx.query('UPDATE platform_config SET host_fee=$1,commission_bps=$2,gateway_bps=$3 WHERE id=1',[f.host,f.commission,f.gateway])
            await audit(tx,user.id,'fees.updated',JSON.stringify(f))
          }else{
            const operation=z.enum(['approve','suspend','remove','resolve']).parse(body.operation)
            const query={approve:"UPDATE host_profiles SET status='approved' WHERE user_id=$1 AND paid AND account_id IS NOT NULL",suspend:"UPDATE host_profiles SET status='suspended' WHERE user_id=$1",remove:"UPDATE events SET status='removed' WHERE id=$1",resolve:"UPDATE reports SET state='resolved' WHERE id=$1"}[operation]
            await tx.query(query,[entity()])
            await audit(tx,user.id,'moderation.'+operation,entity())
          }
        })
        break
      }
      default: throw new AppError('Unknown action.',404)
    }
    return Response.json(result)
  }catch(error){
    if(error instanceof z.ZodError) return Response.json({error:error.issues[0].message},{status:400})
    if(error instanceof AppError) return Response.json({error:error.message},{status:error.status})
    console.error(error)
    return Response.json({error:'Something went wrong. Try again.'},{status:500})
  }
}
export async function GET(){
  try{
    const user=await viewer()
    if(!user) return Response.json({error:'Sign in to see your tickets.'},{status:401})
    const db=await database()
    const rows=await db.query<Omit<Ticket,'qr'|'code'>>(`SELECT k.id,k.checked_in_at,e.title,e.starts_at,e.address,e.area,e.city
      FROM tickets k JOIN orders o ON o.id=k.order_id JOIN ticket_tiers t ON t.id=o.tier_id JOIN events e ON e.id=t.event_id
      WHERE o.user_id=$1 AND k.voided_at IS NULL ORDER BY e.starts_at`,[user.id])
    const requests=await db.query(`SELECT o.id,o.tier_id,o.state,e.title,e.id AS event_id FROM orders o JOIN ticket_tiers t ON t.id=o.tier_id JOIN events e ON e.id=t.event_id
      WHERE o.user_id=$1 AND o.state IN ('requested','approved','declined','pending','creating') ORDER BY o.created_at DESC`,[user.id])
    const tickets=await Promise.all(rows.map(async row=>{const code=ticketCode(row.id);return {...row,code,qr:await QRCode.toDataURL(code,{width:230,margin:2})}}))
    return Response.json({tickets,requests},{headers:{'Cache-Control':'private, no-store'}})
  }catch(error){
    if(error instanceof AppError) return Response.json({error:error.message},{status:error.status})
    console.error(error)
    return Response.json({error:'Could not load tickets.'},{status:500})
  }
}