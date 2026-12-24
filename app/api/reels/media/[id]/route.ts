import { getSessionUser } from '@/lib/auth'
import { database, isDemoRuntime } from '@/lib/db'
import { demoReelMedia, signedReelMedia } from '@/lib/reels'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params
  if(!/^[a-f0-9-]{36}$/i.test(id)) return new Response(null,{status:404})
  try {
    const user=await getSessionUser()
    const db=await database(), viewer=user&&!user.suspended?user:null
    if (!isDemoRuntime) {
      const location=await signedReelMedia(db,id,viewer)
      return new Response(null,location
        ? {status:307,headers:{Location:location,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}}
        : {status:404})
    }
    const media=await demoReelMedia(db,id,viewer)
    if(!media) return new Response(null,{status:404})
    const bytes=Buffer.from(media.data,'base64'),len=bytes.length,range=req.headers.get('range')
    const headers={'Content-Type':media.mime_type,'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
    if(range) {
      const match=/^bytes=(\d*)-(\d*)$/.exec(range)
      if(!match || (!match[1]&&!match[2])) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+len}})
      const start=match[1]?Number(match[1]):Math.max(0,len-Number(match[2]))
      const end=match[1]&&match[2]?Math.min(len-1,Number(match[2])):len-1
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=len||end<start) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+len}})
      return new Response(new Uint8Array(bytes.subarray(start,end+1)),{status:206,headers:{...headers,'Content-Range':`bytes ${start}-${end}/${len}`,'Content-Length':String(end-start+1)}})
    }
    return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Length':String(len)}})
  } catch{return new Response(null,{status:404})}
}

