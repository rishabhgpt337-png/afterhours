import {database} from '@/lib/db'
import {identityCallback,providerEnabled} from '@/lib/host-identity'
import {AppError} from '@/lib/payments'

export const runtime='nodejs'
export async function POST(req:Request){
  if(!providerEnabled()) return new Response(null,{status:503})
  if(!req.headers.get('content-type')?.startsWith('application/json'))return new Response(null,{status:415})
  const reader=req.body?.getReader()
  if(!reader) return new Response(null,{status:400})
  try{
    const bytes=new Uint8Array(1024)
    let size=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      if(size+value.length>bytes.length){
        await reader.cancel()
        return new Response(null,{status:413})
      }
      bytes.set(value,size)
      size+=value.length
    }
    const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,size))
    return Response.json(await identityCallback(await database(),raw,
      req.headers.get('x-identity-timestamp')||'',req.headers.get('x-identity-signature')||''))
  }catch(err){
    return new Response(null,{status:err instanceof AppError?err.status:400})
  }
}
