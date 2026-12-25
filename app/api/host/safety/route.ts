import {z} from 'zod'
import {database} from '@/lib/db'
import {requireUser,AuthError} from '@/lib/auth'
import {AppError} from '@/lib/payments'
import {originCheck} from '@/lib/utils'
import {buyerStatus,reviewQueue,safetyAction} from '@/lib/host-safety'

function failed(err:unknown) {
  if(err instanceof AppError||err instanceof AuthError) return Response.json({error:err.message},{status:err.status})
  if(err instanceof z.ZodError||err instanceof SyntaxError) return Response.json({error:'Check your private case references, permissions and contact address.'},{status:400})
  return Response.json({error:'Safety review unavailable.'},{status:503})
}
export async function GET(req:Request) {
  try {
    const actor=await requireUser()
    const db=await database()
    const id=new URL(req.url).searchParams.get('orderId')
    return Response.json(id?await buyerStatus(db,actor.id,id):await reviewQueue(db,actor.id),{headers:{'Cache-Control':'private, no-store'}})
  }catch(err){return failed(err)}
}
export async function POST(req:Request) {
  try {
    if(process.env.VERCEL_ENV==='preview')return Response.json({error:'Review submissions are disabled in this preview.'},{status:403})
    if(!originCheck(req)) throw new AppError('Invalid origin.',403)
    const actor=await requireUser()
    return Response.json(await safetyAction(await database(),actor.id,await req.json()))
  }catch(err){return failed(err)}
}
