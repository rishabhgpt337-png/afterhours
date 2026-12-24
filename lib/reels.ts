import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { type DB, one, isDemoRuntime } from './db'
import { supabaseConfig } from './auth'
import { AppError } from './payments'

export const REEL_BUCKET = 'event-reels'
export const MAX_REEL_BYTES = 25_000_000
export const MAX_DEMO_REEL_BYTES = 3_000_000
export const REEL_MIMES = ['video/mp4', 'video/webm'] as const
type ReelMime = typeof REEL_MIMES[number]
type ReelStatus = 'uploading' | 'pending' | 'approved' | 'rejected' | 'withdrawn'
export type ReelEvent = { id: string; title: string; slug: string; area: string }
type ReelRow = {
  id: string; author_id: string; event_id: string; caption: string; mime_type: ReelMime;
  media_key: string; size_bytes: number; status: ReelStatus; created_at: string | Date;
  display_name: string; area: string; title: string; slug: string; likes: number;
  liked: boolean; reports: number; has_demo_media: boolean; cursor_at:string;
}
export type ReelItem = {
  id: string; caption: string; authorName: string; title: string; slug: string;
  area: string; mediaUrl: string | null; likes: number; liked: boolean;
  status: ReelStatus; reports: number; createdAt: string;
}

const publicEligibility = "NOT e.is_private AND e.status IN ('published','completed')"
// Orders can contain extra guests. A companion's scan alone does not qualify the buyer.
const attendance = (actor:'$1'|'r.author_id') => `EXISTS (
  SELECT 1 FROM orders o JOIN tickets t ON t.order_id=o.id JOIN profiles buyer ON buyer.id=o.user_id
  WHERE o.user_id=${actor} AND o.event_id=e.id AND t.event_id=e.id AND o.status='confirmed'
    AND t.status='checked_in' AND t.checked_in_at IS NOT NULL AND NOT buyer.suspended
    AND lower(trim(t.attendee_name))=lower(trim(buyer.display_name)))`
const currentAttendance = attendance('$1')
const visible = `r.status='approved' AND ${publicEligibility} AND ${attendance('r.author_id')}`


export function isReelMime(value: unknown): value is ReelMime {
  return typeof value === 'string' && (REEL_MIMES as readonly string[]).includes(value)
}
export function mediaMatches(bytes: Uint8Array, type: ReelMime): boolean {
  // Envelope checks reject obvious mislabeled inputs; human moderation is still required.
  return type === 'video/mp4'
    ? bytes.length >= 16 && Buffer.from(bytes.subarray(4,8)).toString('ascii') === 'ftyp'
    : bytes.length >= 8 && Buffer.from(bytes.subarray(0,4)).toString('hex') === '1a45dfa3'
}
export async function eligibleReelEvents(db: DB, actor: string): Promise<ReelEvent[]> {
  return db.query<ReelEvent>(`
    SELECT e.id,e.title,e.slug,e.area FROM events e
    WHERE ${publicEligibility} AND ${currentAttendance}
    ORDER BY e.starts_at DESC LIMIT 100`, [actor])
}
export async function assertReelEligibility(db: DB, actor: string, eventId: string) {
  const result = await one<{allowed:boolean}>(db,`
    SELECT EXISTS(SELECT 1 FROM events e WHERE e.id=$2
    AND ${publicEligibility} AND ${currentAttendance}) AS allowed`, actor, eventId)
  if (!result?.allowed) throw new AppError('Only verified attendees of a public event can post clips.',403)
}
function storageConfig() {
  const {url,key} = supabaseConfig()
  const secret = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim()
  if (isDemoRuntime || !url || !key || !secret || secret===key) return null
  // Only return a publishable or legacy anon key to the uploader.
  if (!key.startsWith('sb_publishable_')) {
    try {
      if (JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role !== 'anon') return null
    } catch { return null }
  }
  return {url,key,secret}
}
function reelStorage() {
  const config = storageConfig()
  if (!config) return null
  const {url,key,secret}=config
  return { url, key, bucket: createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}}).storage.from(REEL_BUCKET) }
}
export function reelUploadConfigured() { return (isDemoRuntime && !process.env.VERCEL) || Boolean(storageConfig()) }
function present(row: ReelRow, review = false): ReelItem {
  const available = isDemoRuntime ? row.has_demo_media : reelUploadConfigured()
  return {
    id:row.id, caption:row.caption, authorName:row.display_name, title:row.title, slug:row.slug,
    area:row.area, mediaUrl:available ? `/api/reels/media/${row.id}` : null, likes:Number(row.likes), liked:Boolean(row.liked),
    status:row.status, reports:review ? Number(row.reports) : 0, createdAt:new Date(row.created_at).toISOString()
  }
}
const reelProjection = `r.id,r.author_id,r.event_id,r.caption,r.mime_type,r.media_key,r.size_bytes,r.status,r.created_at,
  p.display_name,e.area,e.title,e.slug,
  (SELECT count(*)::int FROM reel_likes l WHERE l.reel_id=r.id) AS likes,
  EXISTS (SELECT 1 FROM reel_likes l WHERE l.reel_id=r.id AND l.user_id=$1) AS liked,
  (SELECT count(*)::int FROM reel_reports x WHERE x.reel_id=r.id) AS reports,
  r.demo_bytes IS NOT NULL AS has_demo_media,r.created_at::text AS cursor_at`
function decodeCursor(value?:string|null): {at:string,id:string}|null {
  if (!value || value.length>512) return null
  try {
    const c=JSON.parse(Buffer.from(value,'base64url').toString())
    if (typeof c.at!=='string'||!Number.isFinite(Date.parse(c.at))||typeof c.id!=='string'||c.id.length>64) return null
    if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d{1,6})?[+-]\d\d(?::\d\d)?$/.test(c.at)) return null
    return {at:c.at,id:c.id}
  } catch { return null }
}
export async function getReelFeed(db:DB,viewerId:string|null,cursor?:string|null) {
  const c=decodeCursor(cursor)
  if (cursor && !c) throw new AppError('Invalid feed cursor.',400)
  const rows=await db.query<ReelRow>(`
    SELECT ${reelProjection} FROM reels r
    JOIN profiles p ON p.id=r.author_id JOIN events e ON e.id=r.event_id
    WHERE ${visible}
      AND ($2::timestamptz IS NULL OR (r.created_at,r.id) < ($2::timestamptz,$3::text))
    ORDER BY r.created_at DESC,r.id DESC LIMIT 21`,[viewerId,c?.at ?? null,c?.id ?? null])
  const page=rows.slice(0,20), last=page.at(-1)
  return {items:page.map(row=>present(row)),nextCursor:rows.length>20 && last ? Buffer.from(JSON.stringify({at:last.cursor_at,id:last.id})).toString('base64url'):null}
}
export async function myReels(db: DB,actor:string) {
  const rows=await db.query<ReelRow>(`SELECT ${reelProjection} FROM reels r JOIN profiles p ON p.id=r.author_id
    JOIN events e ON e.id=r.event_id WHERE r.author_id=$1 AND r.status<>'uploading'
    ORDER BY (r.status='withdrawn'),r.created_at DESC`,[actor])
  return rows.map(row=>({...present(row),mediaUrl:null}))
}
async function assertModerator(db:DB, actor:string) {
  if (!await one(db,"SELECT id FROM profiles WHERE id=$1 AND role='admin' AND NOT suspended",actor))
    throw new AppError('Moderator access required.',403)
}
export async function reviewReels(db:DB,actor:string) {
  await assertModerator(db,actor)
  const rows=await db.query<ReelRow>(`SELECT ${reelProjection} FROM reels r JOIN profiles p ON p.id=r.author_id
    JOIN events e ON e.id=r.event_id
    WHERE (r.status='pending' OR (r.status='approved' AND EXISTS(SELECT 1 FROM reel_reports x WHERE x.reel_id=r.id)))
    ORDER BY (r.status='approved') DESC,r.created_at ASC LIMIT 40`,[actor])
  return rows.map(row=>present(row,true))
}
type ReelInput={consent:true;eventId:string;caption:string;mimeType:ReelMime;sizeBytes:number}
async function createReelRow(db:DB,actor:string,input:ReelInput,status:ReelStatus,demoData?: Uint8Array) {
  if (input.consent!==true) throw new AppError('Consent is required.',400)
  return db.transaction(async tx=>{
    await tx.query('SELECT id FROM profiles WHERE id=$1 FOR UPDATE',[actor])
    await assertReelEligibility(tx,actor,input.eventId)
    const limit=await one<{count:number}>(tx,`SELECT count(*)::int AS count FROM reels
      WHERE author_id=$1 AND created_at>now()-interval '1 day'`,actor)
    if (Number(limit?.count)>=5) throw new AppError('Daily clip submission limit reached. Try tomorrow.',429)
    const id=randomUUID(),mediaKey=id+(input.mimeType==='video/webm'?'.webm':'.mp4')
    await tx.query(`INSERT INTO reels(id,author_id,event_id,caption,mime_type,size_bytes,media_key,status,demo_bytes)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,decode($9,'base64'))`,
      [id,actor,input.eventId,input.caption,input.mimeType,input.sizeBytes,mediaKey,status,demoData?Buffer.from(demoData).toString('base64'):null])
    return {id,mediaKey}
  })
}
export async function beginReelUpload(db:DB,actor:string,input:ReelInput) {
  const storage=reelStorage()
  if (!storage) throw new AppError('Video storage is not configured.',503)
  const row=await createReelRow(db,actor,input,'uploading')
  const {data,error}=await storage.bucket.createSignedUploadUrl(row.mediaKey,{upsert:false})
  if (error || !data) {
    await db.query("UPDATE reels SET status='withdrawn' WHERE id=$1 AND author_id=$2 AND status='uploading'",[row.id,actor])
    throw new AppError('Could not initialize video upload.',502)
  }
  return {id:row.id,path:data.path,token:data.token,url:storage.url,key:storage.key}
}
export async function finishReelUpload(db:DB,actor:string,id:string) {
  const storage=reelStorage()
  if (!storage) throw new AppError('Video storage is not configured.',503)
  const row=await one<{id:string;event_id:string;media_key:string;mime_type:ReelMime;size_bytes:number;status:ReelStatus}>(db,
    "SELECT id,event_id,media_key,mime_type,size_bytes,status FROM reels WHERE id=$1 AND author_id=$2",id,actor)
  if (!row) throw new AppError('Upload not found.',404)
  if (row.status==='pending') return
  if (row.status!=='uploading') throw new AppError('This upload is closed.',409)
  await assertReelEligibility(db,actor,row.event_id)
  const listing=await storage.bucket.list('',{search:row.media_key,limit:5})
  const object=listing.data?.find(item=>item.name===row.media_key)
  const actualSize=Number(object?.metadata?.size)
  if (listing.error || !object || object.metadata?.mimetype!==row.mime_type || actualSize!==row.size_bytes || actualSize>MAX_REEL_BYTES) throw new AppError('Upload is incomplete or does not match the selected file.',400)
  const result=await storage.bucket.download(row.media_key)
  if (result.error || !result.data || result.data.size!==row.size_bytes) throw new AppError('Could not verify uploaded clip.',502)
  const signature=new Uint8Array(await result.data.slice(0,32).arrayBuffer())
  if (!mediaMatches(signature,row.mime_type)) throw new AppError('This clip is not a supported video file.',400)
  const updated=await db.query("UPDATE reels SET status='pending' WHERE id=$1 AND author_id=$2 AND status='uploading' RETURNING id",[id,actor])
  if (!updated.length) throw new AppError('This upload is closed.',409)
}
export async function createDemoReel(db:DB,actor:string,input:ReelInput,bytes:Uint8Array) {
  if (!isDemoRuntime||process.env.VERCEL) throw new AppError('Local clip upload is unavailable.',503)
  if (bytes.byteLength!==input.sizeBytes || bytes.byteLength>MAX_DEMO_REEL_BYTES || !mediaMatches(bytes,input.mimeType)) throw new AppError('Choose a valid MP4 or WebM clip under 3 MB.',400)
  return await createReelRow(db,actor,input,'pending',bytes)
}
export async function setReelLike(db:DB,actor:string,id:string,enabled:boolean) {
  if (enabled) {
    const allowed=await one<{ok:boolean}>(db,`SELECT EXISTS(SELECT 1 FROM reels r JOIN events e ON e.id=r.event_id JOIN profiles p ON p.id=r.author_id
      WHERE r.id=$1 AND ${visible}) AS ok`,id)
    if (!allowed?.ok) throw new AppError('Clip not available.',404)
    await db.query('INSERT INTO reel_likes(reel_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,actor])
  } else await db.query('DELETE FROM reel_likes WHERE reel_id=$1 AND user_id=$2',[id,actor])
  const r=await one<{count:number}>(db,'SELECT count(*)::int AS count FROM reel_likes WHERE reel_id=$1',id)
  return Number(r?.count || 0)
}
export async function reportReel(db:DB,actor:string,id:string,reason:string) {
  const rows=await db.query<{reel_id:string}>(`INSERT INTO reel_reports(reel_id,reporter_id,reason)
    SELECT r.id,$2,$3 FROM reels r JOIN events e ON e.id=r.event_id WHERE r.id=$1 AND ${visible}
    ON CONFLICT(reel_id,reporter_id) DO UPDATE SET reason=EXCLUDED.reason RETURNING reel_id`,[id,actor,reason])
  if (!rows.length) throw new AppError('Clip not available.',404)
}
export async function reviewReel(db:DB,adminId:string,id:string,decision:'approved'|'rejected') {
  await db.transaction(async tx=>{
    await assertModerator(tx,adminId)
    const current=await one<{author_id:string;event_id:string;status:ReelStatus}>(tx,'SELECT author_id,event_id,status FROM reels WHERE id=$1 FOR UPDATE',id)
    if (!current||!['pending','approved'].includes(current.status)) throw new AppError('Clip is not awaiting review.',409)
    if (decision==='approved') {
      if (current.author_id===adminId) throw new AppError('A different moderator must review this clip.',403)
      await assertReelEligibility(tx,current.author_id,current.event_id)
    }
    const updated=await tx.query<{id:string}>(`UPDATE reels SET status=$2,reviewed_at=now(),reviewed_by=$3 WHERE id=$1
      AND status IN ('pending','approved') RETURNING id`,[id,decision,adminId])
    if (!updated.length) throw new AppError('Clip changed while reviewing.',409)
    if(decision==='approved') await tx.query('DELETE FROM reel_reports WHERE reel_id=$1',[id])
  })
}
export async function withdrawReel(db:DB,actor:string,id:string) {
  const row=await db.query<{id:string}>(`UPDATE reels SET status='withdrawn',demo_bytes=NULL WHERE id=$1 AND author_id=$2 AND status IN ('uploading','pending','approved','rejected') RETURNING id`,[id,actor])
  if (!row.length) throw new AppError('Clip not found.',404)
}
const mediaAccess = `FROM reels r JOIN events e ON e.id=r.event_id
    WHERE r.id=$1 AND r.status IN ('approved','pending')
    AND ((${visible}) OR $2='admin' OR r.author_id=$3)`
export async function signedReelMedia(db:DB,id:string,viewer:{id:string;role:string}|null) {
  const storage=reelStorage()
  if (!storage) return null
  const row=await one<{media_key:string}>(db,`SELECT r.media_key ${mediaAccess}`,id,viewer?.role??null,viewer?.id??null)
  if (!row) return null
  const {data,error}=await storage.bucket.createSignedUrl(row.media_key,300)
  return error ? null : data?.signedUrl ?? null
}
export async function demoReelMedia(db:DB,id:string,viewer:{id:string;role:string}|null) {
  if (!isDemoRuntime||process.env.VERCEL) return null
  return await one<{mime_type:ReelMime;data:string;size_bytes:number}>(db,`
    SELECT r.mime_type,encode(r.demo_bytes,'base64') AS data,r.size_bytes
    ${mediaAccess} AND r.demo_bytes IS NOT NULL`,id,viewer?.role ?? null,viewer?.id ?? null)
}
