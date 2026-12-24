import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { localDb, type DB } from '../lib/db'
import { GET, POST } from '../app/api/reels/route'
import { GET as media } from '../app/api/reels/media/[id]/route'
import {
  assertReelEligibility, createDemoReel, demoReelMedia, eligibleReelEvents, getReelFeed,
  reportReel, reviewReel, reviewReels, setReelLike, withdrawReel,
} from '../lib/reels'

let db: DB
const state = globalThis as typeof globalThis & { afterhours?: Promise<DB> }
before(async () => {
  db = await localDb(true)
  state.afterhours = Promise.resolve(db)
})
after(async () => {
  delete state.afterhours
  await db?.close?.()
})

const author = 'demo-attendee', admin = 'demo-admin', visitor = 'demo-host'
const eventId = 'evt-past-kittysu-01', origin = 'http://127.0.0.1:3100'
const path = origin + '/api/reels'
// Test envelope only. No sample video is included in the feed or seed.
const bytes = Buffer.from('000000186674797069736f6d0000020069736f6d69736f32','hex')
const input = { eventId, caption:'test', mimeType:'video/mp4', sizeBytes:bytes.length, consent:true } as const
function upload(consent:boolean, originHeader=origin) {
  const form = new FormData()
  form.set('eventId', eventId)
  form.set('caption', 'test')
  form.set('clip', new File([bytes], 'test.mp4',{type:'video/mp4'}))
  if (consent) form.set('consent','yes')
  const request = new Request(path,{method:'POST',headers:{origin:originHeader},body:form})
  return request.clone().arrayBuffer().then(data=>{
    request.headers.set('content-length',String(data.byteLength))
    return POST(request)
  })
}

test('Reels require the buyer’s own checked-in pass and a public event',async()=>{
  assert.ok((await eligibleReelEvents(db,author)).some(row=>row.id===eventId))
  await assert.rejects(assertReelEligibility(db,visitor,eventId),{status:403})
  await assert.rejects(assertReelEligibility(db,author,'evt-kittysu-neon'),{status:403})
  await db.query("UPDATE tickets SET status='valid' WHERE id='tkt-37'")
  await assert.rejects(assertReelEligibility(db,author,eventId),{status:403})
  await db.query("UPDATE tickets SET status='checked_in' WHERE id='tkt-37'")
  await db.query('UPDATE events SET is_private=true WHERE id=$1',[eventId])
  await assert.rejects(createDemoReel(db,author,input,bytes),{status:403})
  await db.query('UPDATE events SET is_private=false WHERE id=$1',[eventId])
  await assert.rejects(createDemoReel(db,author,input,Buffer.alloc(bytes.length)),{status:400})
})

test('Reels HTTP consent, role checks, moderation, byte ranges, reports and withdrawal',async()=>{
  assert.equal((await upload(false)).status,400)
  assert.equal((await upload(true,'https://other.invalid')).status,403)
  const response = await upload(true)
  assert.equal(response.status,201)
  const {id}=await response.json()
  const beforeReview=await (await GET(new Request(path))).json()
  assert.equal(beforeReview.items.length,0)
  assert.equal(beforeReview.own[0].status,'pending')
  assert.equal(beforeReview.moderation.length,0)
  assert.equal(await demoReelMedia(db,id,null),undefined)
  await assert.rejects(reviewReels(db,author),{status:403})
  await assert.rejects(reviewReel(db,author,id,'approved'),{status:403})
  await assert.rejects(setReelLike(db,visitor,id,true),{status:404})
  assert.equal((await reviewReels(db,admin))[0].id,id)
  await reviewReel(db,admin,id,'approved')
  const item=(await getReelFeed(db,null)).items[0]
  assert.equal(item.mediaUrl,'/api/reels/media/'+id)
  assert.equal(item.likes,0)
  assert.equal('media_key' in item,false)
  assert.equal('venue_address' in item,false)
  const range=(range:string)=>media(new Request(origin+item.mediaUrl,{headers:{range}}),{params:Promise.resolve({id})})
  const part=await range('bytes=4-7')
  assert.equal(part.status,206)
  assert.equal(await part.text(),'ftyp')
  assert.equal((await range('bytes=1000-')).status,416)
  assert.equal(await setReelLike(db,visitor,id,true),1)
  assert.equal(await setReelLike(db,visitor,id,true),1)
  await reportReel(db,visitor,id,'rights')
  await reportReel(db,visitor,id,'privacy')
  assert.equal((await reviewReels(db,admin))[0].reports,1)
  assert.equal((await getReelFeed(db,null)).items[0].reports,0)
  await reviewReel(db,admin,id,'approved')
  assert.deepEqual(await reviewReels(db,admin),[])
  await db.query("UPDATE orders SET status='refunded' WHERE id='ord-past-01'")
  assert.equal((await getReelFeed(db,null)).items.length,0)
  assert.equal(await demoReelMedia(db,id,null),undefined)
  await db.query("UPDATE orders SET status='confirmed' WHERE id='ord-past-01'")
  await db.query('UPDATE events SET is_private=true WHERE id=$1',[eventId])
  assert.equal((await getReelFeed(db,null)).items.length,0)
  assert.equal(await demoReelMedia(db,id,null),undefined)
  await db.query('UPDATE events SET is_private=false WHERE id=$1',[eventId])
  await assert.rejects(withdrawReel(db,visitor,id),{status:404})
  await withdrawReel(db,author,id)
  assert.equal((await range('bytes=0-')).status,404)
  await assert.rejects(reviewReel(db,admin,id,'approved'),{status:409})
})

test('Rejection blocks playback, and parallel submissions cannot exceed the rolling limit',async()=>{
  await db.query('DELETE FROM reels WHERE author_id=$1',[author])
  const {id}=await createDemoReel(db,author,input,bytes)
  await reviewReel(db,admin,id,'rejected')
  assert.equal(await demoReelMedia(db,id,null),undefined)
  const attempts=await Promise.allSettled(Array.from({length:6},()=>createDemoReel(db,author,input,bytes)))
  assert.equal(attempts.filter(a=>a.status==='fulfilled').length,4)
  for(const attempt of attempts) if(attempt.status==='rejected') assert.equal(attempt.reason.status,429)
})

test('Pagination preserves PostgreSQL microseconds for tied timestamps',async()=>{
  await db.query(`INSERT INTO reels(id,author_id,event_id,caption,mime_type,size_bytes,media_key,status,created_at)
    SELECT 'page-'||i,$1,$2,'','video/mp4',24,'test-'||i,'approved','2026-01-01 00:00:00.000123+00'
    FROM generate_series(1,23) i`,[author,eventId])
  const page=await getReelFeed(db,null)
  assert.equal(page.items.length,20)
  assert.ok(page.nextCursor)
  const last=await getReelFeed(db,null,page.nextCursor)
  assert.equal(last.items.length,3)
  assert.equal(new Set([...page.items,...last.items].map(x=>x.id)).size,23)
  await assert.rejects(getReelFeed(db,null,'malformed'),{status:400})
})
