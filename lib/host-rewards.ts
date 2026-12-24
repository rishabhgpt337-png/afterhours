import { randomUUID } from 'node:crypto'
import { one, type DB } from './db'
import { AppError, audit } from './payments'

export const REWARD_RULES = {
  minimumAttendees: 3,
  eventBase: 50,
  perAttendee: 2,
  maxAttendees: 50,
  perVerifiedReview: 5,
  maxReviews: 10,
  consistencyBonus: 25,
  settlementHours: 24,
} as const

export interface EligibleRewardEvent {
  id: string
  title: string
  month: string
  attendee_count: number
  verified_review_count: number
}

export interface RewardLedgerEntry {
  id: string
  source_type: 'event' | 'consistency' | 'redemption' | 'adjustment'
  source_id: string
  points: number
  description: string
  created_at: string
}

export interface RewardProduct {
  id: string
  title: string
  description: string
  cost_points: number
  stock_remaining: number
  active: boolean
}

export interface RewardRedemption {
  id: string
  reward_id: string
  title_snapshot: string
  cost_points: number
  status: 'requested' | 'fulfilled' | 'cancelled'
  created_at: string
}

export function pointsForEvent(attendees: number, positiveReviews: number): number {
  if (!Number.isInteger(attendees) || attendees < REWARD_RULES.minimumAttendees) return 0
  const reviewCount = Number.isInteger(positiveReviews) ? Math.max(0, positiveReviews) : 0
  return REWARD_RULES.eventBase
    + REWARD_RULES.perAttendee * Math.min(attendees, REWARD_RULES.maxAttendees)
    + REWARD_RULES.perVerifiedReview * Math.min(attendees, reviewCount, REWARD_RULES.maxReviews)
}

export function consecutiveRewardMonths(months: string[]): string[] {
  const unique = [...new Set(months.filter((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)))].sort()
  const indexOf = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5))
  return unique.filter((month, i) => i > 0 && indexOf(month) === indexOf(unique[i - 1]) + 1)
}

async function lockHost(db: DB, hostId: string) {
  const host = await one<{ id: string }>(db,
    "SELECT id FROM profiles WHERE id = $1 AND role IN ('host', 'club_owner') AND NOT suspended FOR UPDATE", hostId)
  if (!host) throw new AppError('Only active hosts can use Host Rewards.', 403)
}

// Count verified booking accounts, not the raw number of tickets or impressions.
// An account must have a confirmed ticket order and a successful QR check-in for the same event.
// A review may contribute only if the same verified attendee actually checked in.
export async function eligibleRewardEvents(db: DB, hostId: string): Promise<EligibleRewardEvent[]> {
  return db.query<EligibleRewardEvent>(
    `WITH eligible AS (
        SELECT e.id, e.title, to_char(e.starts_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month,
               count(DISTINCT o.user_id)::int AS attendee_count,
               count(DISTINCT r.user_id) FILTER (WHERE r.rating >= 4)::int AS verified_review_count
        FROM events e
        JOIN orders o ON o.event_id = e.id AND o.status = 'confirmed' AND o.order_type = 'ticket'
        JOIN tickets t ON t.order_id = o.id AND t.event_id = e.id AND t.status = 'checked_in'
        JOIN profiles p ON p.id = o.user_id AND p.is_verified AND NOT p.suspended
        LEFT JOIN reviews r ON r.user_id = o.user_id AND r.event_id = e.id AND r.created_at BETWEEN t.checked_in_at AND now()
        WHERE e.organizer_id = $1 AND o.user_id <> $1
          AND e.status = 'completed'
          AND e.ends_at IS NOT NULL AND e.ends_at > e.starts_at
          AND e.ends_at <= now() - ($3::int * interval '1 hour')
          AND t.checked_in_by IS NOT NULL AND t.checked_in_by <> o.user_id
          AND t.checked_in_at BETWEEN e.starts_at - interval '2 hours' AND e.ends_at + interval '2 hours'
        GROUP BY e.id, e.title, e.starts_at
      )
      SELECT * FROM eligible WHERE attendee_count >= $2 ORDER BY month, id`,
    [hostId, REWARD_RULES.minimumAttendees, REWARD_RULES.settlementHours],
  )
}

async function record(db: DB, hostId: string, type: RewardLedgerEntry['source_type'], sourceId: string, points: number, description: string, awardId: string | null = null) {
  const inserted = await one<{ id: number }>(db,
    `INSERT INTO host_reward_ledger (host_id, source_type, source_id, points, description, award_id)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (host_id, source_type, source_id) DO NOTHING RETURNING id`,
    hostId, type, sourceId, points, description, awardId)
  if (inserted) await audit(db, hostId, 'host_reward_' + type, sourceId, 'host_reward', { points })
  return inserted ? points : 0
}

// Call only after locking the host. Refunds, suspensions, edited reviews and
// cancellations can change eligibility. Preserve each original award and audit
// subsequent deltas, including reversals of consecutive-month bonuses.
const awardTotals = `
  SELECT a.id::text AS id, a.source_type, a.source_id, a.description,
         a.points + COALESCE(sum(c.points), 0) AS net
  FROM host_reward_ledger a
  LEFT JOIN host_reward_ledger c ON c.award_id = a.id AND c.host_id = a.host_id
  WHERE a.host_id = $1 AND a.source_type IN ('event','consistency')
  GROUP BY a.id`

async function reconcile(tx: DB, hostId: string) {
  const events = await eligibleRewardEvents(tx, hostId)
  const targets = new Map<string, { type: 'event' | 'consistency', id: string, points: number, description: string }>()
  for (const e of events) {
    targets.set('event:' + e.id, { type: 'event', id: e.id,
      points: pointsForEvent(Number(e.attendee_count), Number(e.verified_review_count)),
      description: e.title + ' · verified attendance & feedback' })
  }
  for (const month of consecutiveRewardMonths(events.map(e => e.month))) {
    targets.set('consistency:' + month, { type: 'consistency', id: month,
      points: REWARD_RULES.consistencyBonus, description: 'Consistent hosting · ' + month })
  }
  let change = 0
  const previous = await tx.query<{ id: string, source_type: string, source_id: string, net: string, description: string }>(awardTotals, [hostId])
  for (const entry of previous) {
    const key = entry.source_type + ':' + entry.source_id
    const delta = (targets.get(key)?.points ?? 0) - Number(entry.net)
    if (delta) change += await record(tx, hostId, 'adjustment', randomUUID(), delta, 'Updated eligibility · ' + entry.description, entry.id)
    targets.delete(key)
  }
  for (const item of targets.values()) {
    change += await record(tx, hostId, item.type, item.id, item.points, item.description)
  }
  return change
}

export async function refreshHostRewards(db: DB, hostId: string): Promise<number> {
  return db.transaction(async (tx) => {
    await lockHost(tx, hostId)
    return reconcile(tx, hostId)
  })
}

async function readBalance(db: DB, hostId: string) {
  const row = await one<{ earned: number, balance: number }>(db,
    `SELECT COALESCE(SUM(points) FILTER (WHERE source_type IN ('event', 'consistency') OR award_id IS NOT NULL), 0) AS earned,
            COALESCE(SUM(points), 0) AS balance
     FROM host_reward_ledger WHERE host_id = $1`, hostId)
  return { earned: Number(row?.earned ?? 0), balance: Number(row?.balance ?? 0) }
}

export async function hostRewardSummary(db: DB, hostId: string) {
  const [balance, ledger, catalogue, redemptions, qualifiedEvents] = await Promise.all([
    readBalance(db, hostId),
    db.query<RewardLedgerEntry>(
      'SELECT id::text AS id, source_type, source_id, points, description, created_at FROM host_reward_ledger WHERE host_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100', [hostId]),
    db.query<RewardProduct>(
      'SELECT id, title, description, cost_points, stock_remaining, active FROM host_reward_catalog WHERE active ORDER BY cost_points, title LIMIT 100'),
    db.query<RewardRedemption>(
      'SELECT id, reward_id, title_snapshot, cost_points, status, created_at FROM host_reward_redemptions WHERE host_id = $1 ORDER BY created_at DESC LIMIT 50', [hostId]),
    eligibleRewardEvents(db, hostId),
  ])
  const months = [...new Set(qualifiedEvents.map(e => e.month))]
  const counts = await one<{ events: number, bonuses: number }>(db,
    `SELECT count(*) FILTER (WHERE source_type='event') AS events,
            count(*) FILTER (WHERE source_type='consistency') AS bonuses
     FROM (${awardTotals}) AS awards WHERE net > 0`, hostId)
  return {
    ...balance, ledger, catalogue, redemptions,
    completedEvents: Number(counts?.events ?? 0),
    eligibleEvents: qualifiedEvents.length,
    activeMonths: months.length,
    consistencyAwards: Number(counts?.bonuses ?? 0),
  }
}

export type HostRewardSummary = Awaited<ReturnType<typeof hostRewardSummary>>

export async function redeemHostReward(db: DB, hostId: string, rewardId: string, requestKey: string, expectedCost: number): Promise<RewardRedemption> {
  return db.transaction(async (tx) => {
    await lockHost(tx, hostId)
    const previous = await one<RewardRedemption>(tx,
      'SELECT id, reward_id, title_snapshot, cost_points, status, created_at FROM host_reward_redemptions WHERE host_id = $1 AND request_key = $2',
      hostId, requestKey)
    if (previous) {
      if (previous.reward_id !== rewardId) throw new AppError('This request key is already used for another reward.', 409)
      return previous
    }
    const reward = await one<RewardProduct>(tx,
      'SELECT id, title, description, cost_points, stock_remaining, active FROM host_reward_catalog WHERE id = $1 FOR UPDATE', rewardId)
    if (!reward?.active || reward.stock_remaining < 1) throw new AppError('This reward is unavailable.', 409)
    if (reward.cost_points !== expectedCost) throw new AppError('Reward cost changed. Refresh points and confirm the new cost.', 409)
    await reconcile(tx, hostId)
    const { balance } = await readBalance(tx, hostId)
    if (balance < reward.cost_points) throw new AppError('Not enough points for this reward.', 409)
    const id = randomUUID()
    const redemption = await one<RewardRedemption>(tx,
      `INSERT INTO host_reward_redemptions (id, host_id, reward_id, request_key, title_snapshot, cost_points)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, reward_id, title_snapshot, cost_points, status, created_at`,
      id, hostId, reward.id, requestKey, reward.title, reward.cost_points)
    if (!redemption) throw new AppError('Could not reserve this reward.', 500)
    await tx.query('UPDATE host_reward_catalog SET stock_remaining = stock_remaining - 1 WHERE id = $1', [reward.id])
    await record(tx, hostId, 'redemption', id, -reward.cost_points, 'Reward request · ' + reward.title)
    return redemption
  })
}

// Administrative fulfilment and refund (points only, never cash).
// Lock host before catalogue to match redemption's lock ordering.
export async function resolveRewardRedemption(db: DB, adminId: string, id: string, status: 'fulfilled' | 'cancelled') {
  return db.transaction(async tx => {
    const admin = await one<{ id: string }>(tx, "SELECT id FROM profiles WHERE id = $1 AND role = 'admin' AND NOT suspended", adminId)
    if (!admin) throw new AppError('Only an administrator can resolve rewards.', 403)
    const original = await one<RewardRedemption & { host_id: string }>(tx,
      'SELECT * FROM host_reward_redemptions WHERE id = $1', id)
    if (!original) throw new AppError('Reward request not found.', 404)
    await tx.query('SELECT id FROM profiles WHERE id = $1 FOR UPDATE', [original.host_id])
    const current = await one<RewardRedemption & { host_id: string }>(tx,
      'SELECT * FROM host_reward_redemptions WHERE id = $1 FOR UPDATE', id)
    if (!current) throw new AppError('Reward request not found.', 404)
    if (current.status === status) return current.status
    if (current.status !== 'requested') throw new AppError('This reward request is already closed.', 409)
    if (status === 'fulfilled') {
      await lockHost(tx, current.host_id)
      await reconcile(tx, current.host_id)
      if ((await readBalance(tx, current.host_id)).balance < 0) throw new AppError('Eligibility changed. Review or cancel this request.', 409)
    }
    if (status === 'cancelled') {
      await tx.query('UPDATE host_reward_catalog SET stock_remaining = stock_remaining + 1 WHERE id = $1', [current.reward_id])
      await record(tx, current.host_id, 'adjustment', 'cancel:' + id, current.cost_points, 'Cancelled reward · ' + current.title_snapshot)
    }
    await tx.query('UPDATE host_reward_redemptions SET status = $1 WHERE id = $2', [status, id])
    await audit(tx, adminId, 'resolve_host_reward', id, 'host_reward', { status })
    return status
  })
}

