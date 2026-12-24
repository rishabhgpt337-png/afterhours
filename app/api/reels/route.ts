import { z } from 'zod'
import { AuthError, getSessionUser, requireUser, requireRole } from '@/lib/auth'
import { database, isDemoRuntime } from '@/lib/db'
import { AppError } from '@/lib/payments'
import { originCheck } from '@/lib/utils'
import {
  beginReelUpload, createDemoReel, eligibleReelEvents, finishReelUpload, getReelFeed, myReels,
  isReelMime, MAX_REEL_BYTES, MAX_DEMO_REEL_BYTES, REEL_MIMES, reelUploadConfigured,
  reportReel, reviewReel, reviewReels, setReelLike, withdrawReel,
} from '@/lib/reels'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const input=z.object({
  eventId:z.string().min(1).max(128),
  caption:z.string().trim().max(300),
  mimeType:z.enum(REEL_MIMES),
  sizeBytes:z.number().int().positive().max(MAX_REEL_BYTES),
  consent:z.literal(true),
})
const key=z.uuid()
const actions=z.discriminatedUnion('action',[
  input.extend({action:z.literal('begin-upload')}),
  z.object({action:z.literal('finish-upload'),id:key}),
  z.object({action:z.literal('set-like'),id:key,enabled:z.boolean()}),
  z.object({action:z.literal('report'),id:key,reason:z.enum(['privacy','unsafe','rights','other'])}),
  z.object({action:z.literal('withdraw'),id:key}),
  z.object({action:z.literal('review'),id:key,decision:z.enum(['approved','rejected'])}),
])
function failure(error:unknown) {
  if(error instanceof AuthError || error instanceof AppError) return Response.json({error:error.message},{status:error.status})
  if(error instanceof z.ZodError) return Response.json({error:"Please check the clip details and try again."},{status:400})
  console.error('Reels request failed',error instanceof Error? error.message:'Unknown error')
  return Response.json({error:'Reels are temporarily unavailable. Please try again.'},{status:503})
}
function result(data:unknown,status=200) {
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
}

export async function GET(request:Request) {
  try {
    const url=new URL(request.url)
    const viewer=await getSessionUser()
    const user=viewer && !viewer.suspended ? viewer:null
    const db=await database()
    const feed=await getReelFeed(db,user?.id??null,url.searchParams.get('cursor'))
    if(url.searchParams.has('cursor')) return result(feed)
    const events=user?await eligibleReelEvents(db,user.id):[]
    const own=user?await myReels(db,user.id):[]
    const moderation=user?.role==='admin'?await reviewReels(db,user.id):[]
    return result({...feed,events,own,moderation,signedIn:Boolean(user),isAdmin:user?.role==='admin',
      uploadMode:isDemoRuntime&&!process.env.VERCEL?'local':'signed',uploadConfigured:reelUploadConfigured(),
      maxBytes:isDemoRuntime?MAX_DEMO_REEL_BYTES:MAX_REEL_BYTES})
  } catch(error) { return failure(error) }
}

export async function POST(request:Request) {
  try {
    if(!originCheck(request)) throw new AppError('Invalid request origin.',403)
    const actor=await requireUser(), db=await database()
    if(request.headers.get('content-type')?.includes('multipart/form-data')) {
      if (!isDemoRuntime || process.env.VERCEL) throw new AppError('Use the signed video upload.',400)
      const length=Number(request.headers.get('content-length'))
      if (!Number.isSafeInteger(length)||length<=0||length>MAX_DEMO_REEL_BYTES+100_000) throw new AppError('Local test clips must be under 3 MB.',413)
      const data=await request.formData()
      const file=data.get('clip')
      if (!(file instanceof File)||!isReelMime(file.type)||file.size>MAX_DEMO_REEL_BYTES) throw new AppError('Choose an MP4 or WebM clip below 3 MB.',400)
      const value=input.parse({eventId:data.get('eventId'),caption:data.get('caption'),mimeType:file.type,sizeBytes:file.size,consent:data.get('consent')==='yes'})
      const uploaded=await createDemoReel(db,actor.id,value,new Uint8Array(await file.arrayBuffer()))
      return result({id:uploaded.id,status:'pending'},201)
    }
    let raw:unknown
    try {raw=await request.json()} catch {return result({error:'Expected JSON request.'},400)}
    const body=actions.parse(raw)
    if(body.action==='begin-upload') return result(await beginReelUpload(db,actor.id,body),201)
    if(body.action==='finish-upload') {await finishReelUpload(db,actor.id,body.id);return result({status:'pending'})}
    if(body.action==='set-like') return result({likes:await setReelLike(db,actor.id,body.id,body.enabled),liked:body.enabled})
    if(body.action==='report') {await reportReel(db,actor.id,body.id,body.reason);return result({ok:true})}
    if(body.action==='withdraw') {await withdrawReel(db,actor.id,body.id);return result({ok:true})}
    if(body.action==='review') {
      const admin=await requireRole('admin')
      await reviewReel(db,admin.id,body.id,body.decision)
      return result({ok:true})
    }
    return result({error:'Unknown action.'},400)
  } catch(error){return failure(error)}
}

