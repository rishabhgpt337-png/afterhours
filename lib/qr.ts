import { createHmac, timingSafeEqual } from 'node:crypto'
import QRCode from 'qrcode'
import { isEventOrganizerOrStaff } from './auth'
import { demo, one, type DB } from './db'
import { formatISTTime, type TicketStatus } from './types'

export class QrError extends Error {
  constructor(
    message: string,
    public status: number = 400
  ) {
    super(message)
  }
}

export const DEMO_TICKET_SECRET = 'local-afterhours-demo-ticket-secret'

export function getTicketSecret(): string {
  const secret = (process.env.TICKET_SECRET || '').trim()
  if (secret) return secret
  if (demo) return DEMO_TICKET_SECRET
  throw new QrError('TICKET_SECRET environment variable is required.', 503)
}

function hmacHex(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex')
}

function safeHexEqual(a: string, b: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false
  return timingSafeEqual(Buffer.from(a.toLowerCase(), 'hex'), Buffer.from(b.toLowerCase(), 'hex'))
}

/** Generate a signed QR payload token (`AH1.<ticketId>.<eventId>.<hmac>`). */
export function signTicketPayload(ticketId: string, eventId: string): string {
  const secret = getTicketSecret()
  const sig = hmacHex(`${ticketId}.${eventId}`, secret)
  return `AH1.${ticketId}.${eventId}.${sig}`
}

/** Verify an incoming QR token's HMAC-SHA256 signature. */
export function verifyTicketToken(
  token: string
): { ticketId: string; eventId: string } | null {
  const trimmed = token.trim()
  const parts = trimmed.split('.')
  if (parts.length !== 4 || parts[0] !== 'AH1') return null
  const [, ticketId, eventId, sig] = parts
  if (!ticketId || !eventId || !sig) return null

  const secret = getTicketSecret()
  const expected = hmacHex(`${ticketId}.${eventId}`, secret)
  if (!safeHexEqual(sig, expected)) return null
  return { ticketId, eventId }
}

/** Render a high-contrast QR code data URL suitable for OLED phone screens. */
export async function generateTicketQrDataUrl(qrToken: string): Promise<string> {
  return QRCode.toDataURL(qrToken, {
    width: 280,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  })
}

export type CheckInCode =
  | 'checked_in'
  | 'already_checked_in'
  | 'invalid_signature'
  | 'not_found'
  | 'unauthorized'
  | 'voided'
  | 'wrong_event'

export interface CheckInTicketSummary {
  id: string
  event_id: string
  event_title: string
  tier_name: string | null
  attendee_name: string
  attendee_email: string | null
  status: TicketStatus
  checked_in_at: string | null
}

export interface CheckInResult {
  valid: boolean
  code: CheckInCode
  message: string
  ticket?: CheckInTicketSummary
}

interface TicketLookupRow {
  id: string
  event_id: string
  event_title: string
  event_status: string
  tier_name: string | null
  attendee_name: string
  attendee_email: string | null
  status: TicketStatus
  checked_in_at: string | null
}

/**
 * Validate a scanned QR token and atomically mark the ticket checked in.
 * Duplicate scans return exact message: "Already checked in at HH:MM IST".
 */
export async function checkInTicket(
  db: DB,
  params: { qrToken: string; staffUserId: string; eventId?: string; photoIdChecked?: boolean; minimumAge?: number }
): Promise<CheckInResult> {
  const verified = verifyTicketToken(params.qrToken)
  if (!verified) {
    return {
      valid: false,
      code: 'invalid_signature',
      message: 'Invalid or tampered ticket QR signature.',
    }
  }

  if (params.eventId && params.eventId !== verified.eventId) {
    return {
      valid: false,
      code: 'wrong_event',
      message: 'This ticket belongs to a different event.',
    }
  }

  const authorized = await isEventOrganizerOrStaff(db, verified.eventId, params.staffUserId)
  if (!authorized) {
    return {
      valid: false,
      code: 'unauthorized',
      message: 'You are not authorized to scan tickets for this event.',
    }
  }

  return db.transaction(async (tx) => {
    const existing = await one<TicketLookupRow>(
      tx,
      `SELECT t.id, t.event_id, e.title AS event_title, e.status AS event_status,
              tt.name AS tier_name, t.attendee_name, t.attendee_email, t.status, t.checked_in_at
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       LEFT JOIN ticket_tiers tt ON tt.id = t.tier_id
       WHERE t.id = $1 AND t.event_id = $2
       FOR UPDATE OF t`,
      verified.ticketId,
      verified.eventId
    )

    if (!existing) {
      return {
        valid: false,
        code: 'not_found',
        message: 'Ticket not found.',
      }
    }

    if (existing.event_status === 'cancelled' || existing.event_status === 'removed') {
      return {
        valid: false,
        code: 'voided',
        message: `Event is ${existing.event_status}. Ticket cannot be admitted.`,
        ticket: existing,
      }
    }

    if (existing.status === 'checked_in' || existing.checked_in_at) {
      const timeLabel = formatISTTime(existing.checked_in_at || new Date())
      return {
        valid: false,
        code: 'already_checked_in',
        message: `Already checked in at ${timeLabel}`,
        ticket: existing,
      }
    }

    if (existing.status !== 'valid') {
      return {
        valid: false,
        code: 'voided',
        message: `Ticket is ${existing.status} and cannot be admitted.`,
        ticket: existing,
      }
    }

    const door = await one<{minimum:number;independent:boolean}>(tx,
      `SELECT greatest(e.age_restriction,18) minimum,
        (o.status='confirmed' AND o.user_id<>$2 AND e.organizer_id<>$2
         AND c.owner_id IS DISTINCT FROM $2 AND NOT staff.suspended AND
         (staff.role='admin' OR EXISTS(SELECT FROM club_staff cs WHERE cs.user_id=$2
          AND cs.club_id=e.club_id AND cs.status='active' AND cs.role IN ('scanner','manager')))) independent
       FROM events e JOIN tickets t ON t.event_id=e.id JOIN orders o ON o.id=t.order_id
       JOIN profiles staff ON staff.id=$2 LEFT JOIN clubs c ON c.id=e.club_id
       WHERE t.id=$1 AND e.status='published' FOR SHARE OF e,o`,existing.id,params.staffUserId)
    if(!door?.independent || params.photoIdChecked!==true || params.minimumAge!==door.minimum){
      return {valid:false,code:'unauthorized',message:'An independent door reviewer must check photo ID and the event age limit.'}
    }

    const updated = await one<{ checked_in_at: string; status: TicketStatus }>(
      tx,
      `UPDATE tickets
       SET status = 'checked_in', checked_in_at = now(), checked_in_by = $2
       WHERE id = $1 AND status = 'valid' AND checked_in_at IS NULL
       RETURNING checked_in_at, status`,
      existing.id,
      params.staffUserId
    )

    if (!updated) {
      const refreshed = await one<{ checked_in_at: string | null }>(
        tx,
        'SELECT checked_in_at FROM tickets WHERE id = $1',
        existing.id
      )
      const timeLabel = formatISTTime(refreshed?.checked_in_at || new Date())
      return {
        valid: false,
        code: 'already_checked_in',
        message: `Already checked in at ${timeLabel}`,
        ticket: existing,
      }
    }

    await tx.query('INSERT INTO door_age_checks(ticket_id,staff_id,minimum_age) VALUES($1,$2,$3)',[existing.id,params.staffUserId,door.minimum])
    await tx.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'ticket.checked_in', 'ticket', $2, $3::jsonb)`,
      [params.staffUserId, existing.id, JSON.stringify({ event_id: existing.event_id })]
    )

    return {
      valid: true,
      code: 'checked_in',
      message: 'Entry approved. Checked in.',
      ticket: {
        ...existing,
        status: updated.status,
        checked_in_at: updated.checked_in_at,
      },
    }
  })
}
