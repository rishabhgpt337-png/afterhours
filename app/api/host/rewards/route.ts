import { z } from 'zod'
import { AuthError, requireRole } from '@/lib/auth'
import { database, demo, isDemoRuntime } from '@/lib/db'
import { AppError } from '@/lib/payments'
import { hostRewardSummary, refreshHostRewards, redeemHostReward, resolveRewardRedemption } from '@/lib/host-rewards'
import { originCheck } from '@/lib/utils'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('refresh') }).strict(),
  z.object({ action: z.literal('redeem'), rewardId: z.string().min(1).max(150), requestKey: z.string().uuid(), expectedCost: z.number().int().positive() }).strict(),
  z.object({ action: z.literal('resolve'), redemptionId: z.string().uuid(), status: z.enum(['fulfilled', 'cancelled']) }).strict(),
])

function failed(error: unknown) {
  if (error instanceof AuthError || error instanceof AppError) {
    return Response.json({ error: error.message }, { status: error.status })
  }
  if (error instanceof z.ZodError) return Response.json({ error: 'Invalid reward request.' }, { status: 400 })
  console.error('Host rewards unavailable')
  return Response.json({ error: 'Host rewards are temporarily unavailable.' }, { status: 503 })
}

export async function GET() {
  try {
    const user = await requireRole(['host', 'club_owner'])
    const summary = await hostRewardSummary(await database(), user.id)
    return Response.json({ ...summary, demoMode: demo || isDemoRuntime }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return failed(error)
  }
}

export async function POST(req: Request) {
  try {
    if (!originCheck(req)) throw new AppError('Invalid request origin.', 403)
    let raw: unknown
    try { raw = await req.json() } catch { return Response.json({ error: 'Invalid JSON.' }, { status: 400 }) }
    const input = actionSchema.parse(raw)
    const user = await requireRole(input.action === 'resolve' ? ['admin'] : ['host', 'club_owner'])
    const db = await database()
    if (input.action === 'resolve') {
      if (demo || isDemoRuntime) throw new AppError('Real reward fulfilment is disabled in demo mode.', 403)
      const status = await resolveRewardRedemption(db, user.id, input.redemptionId, input.status)
      return Response.json({ ok: true, status })
    }
    if (input.action === 'refresh') {
      const awarded = await refreshHostRewards(db, user.id)
      return Response.json({ ...await hostRewardSummary(db, user.id), demoMode: demo || isDemoRuntime, awarded })
    }
    if (demo || isDemoRuntime) throw new AppError('Real rewards cannot be redeemed in demo mode.', 403)
    await redeemHostReward(db, user.id, input.rewardId, input.requestKey, input.expectedCost)
    return Response.json({ ...await hostRewardSummary(db, user.id), demoMode: false })
  } catch (error) {
    return failed(error)
  }
}

