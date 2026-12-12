import { formatDistanceToNowStrict, isValid, parseISO } from 'date-fns'

export const MUMBAI_AREAS = [
  'Bandra West',
  'Juhu',
  'Lower Parel',
  'Worli',
  'Andheri',
  'Colaba',
  'Khar',
  'Powai',
] as const

export type MumbaiArea = (typeof MUMBAI_AREAS)[number]

export const MUSIC_GENRES = [
  'Bollywood',
  'Commercial',
  'EDM',
  'Techno',
  'Hip-Hop',
  'House',
  'Afrobeat',
  'Disco',
] as const

export type MusicGenre = (typeof MUSIC_GENRES)[number]

export const EVENT_CATEGORIES = [
  'nightclub',
  'house_party',
  'private_event',
  'college_party',
  'music_festival',
  'rooftop_party',
  'pool_party',
  'special_event',
] as const

export type EventCategory = (typeof EVENT_CATEGORIES)[number]

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  nightclub: 'Nightclub',
  house_party: 'House Party',
  private_event: 'Private Event',
  college_party: 'College Party',
  music_festival: 'Music Festival',
  rooftop_party: 'Rooftop Party',
  pool_party: 'Pool Party',
  special_event: 'Special Event',
}

export const USER_ROLES = [
  'attendee',
  'host',
  'club_owner',
  'promoter',
  'staff',
  'admin',
] as const

export type UserRole = (typeof USER_ROLES)[number]

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected'
export type ClubVerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended'
export type ClubSubscriptionTier = 'basic' | 'pro' | 'enterprise'
export type ClubSubscriptionStatus = 'active' | 'inactive' | 'past_due' | 'cancelled'
export type ClubStaffRole = 'manager' | 'scanner' | 'promoter_manager'
export type ClubStaffStatus = 'pending' | 'active' | 'revoked'
export type EventStatus = 'draft' | 'published' | 'cancelled' | 'removed' | 'completed'
export type OrderType = 'ticket' | 'vip_table' | 'subscription'
export type OrderStatus =
  | 'requested'
  | 'approved'
  | 'declined'
  | 'creating'
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'refunded'
  | 'expired'
  | 'failed'
export type TicketStatus = 'valid' | 'checked_in' | 'voided' | 'refunded' | 'transferred'
export type PayoutStatus = 'on_hold' | 'pending' | 'processed' | 'failed' | 'reversed'
export type ReferralStatus = 'pending' | 'approved' | 'paid' | 'voided'

export interface Profile {
  id: string
  role: UserRole
  username: string | null
  display_name: string
  avatar: string | null
  phone: string | null
  city: string
  bio: string
  instagram: string
  is_verified: boolean
  verification_status: VerificationStatus
  suspended: boolean
  razorpay_account_id: string | null
  created_at: string
}

export interface DemoPersona {
  id: string
  role: UserRole
  label: string
  displayName: string
  username: string
  subtitle: string
}

export interface ClubSocials {
  instagram?: string
  website?: string
  phone?: string
  [key: string]: string | undefined
}

export interface Club {
  id: string
  owner_id: string
  name: string
  slug: string
  description: string
  address: string
  area: string
  city: string
  lat: number | null
  lng: number | null
  cover: string
  logo: string | null
  socials: ClubSocials
  verification_status: ClubVerificationStatus
  subscription_tier: ClubSubscriptionTier
  subscription_status: ClubSubscriptionStatus
  commission_bps: number
  monthly_fee_paise: number
  created_at: string
}

export interface ClubCardData extends Club {
  owner_name: string
  upcoming_events_count: number
  vip_tables_count: number
  avg_rating: number | null
  rating: number | null
  review_count: number
}

export interface ClubStaff {
  id: string
  club_id: string
  user_id: string | null
  role: ClubStaffRole
  invite_email: string | null
  status: ClubStaffStatus
  display_name?: string
  username?: string | null
  avatar?: string | null
  created_at: string
}

export interface EventRecord {
  id: string
  organizer_id: string
  club_id: string | null
  title: string
  slug: string
  description: string
  cover: string
  gallery: string[]
  starts_at: string
  ends_at: string | null
  venue_name: string
  venue_address: string
  area: string
  city: string
  lat: number | null
  lng: number | null
  category: EventCategory
  music_genres: string[]
  tags: string[]
  age_restriction: 0 | 18 | 21
  is_private: boolean
  private_invite_code: string | null
  approval_required: boolean
  max_capacity: number
  status: EventStatus
  refund_policy_bps: number
  refund_deadline_hours: number
  commission_override_bps: number | null
  featured_until: string | null
  created_at: string
}

export interface EventCardData {
  id: string
  organizer_id: string
  club_id: string | null
  club_name: string | null
  club_slug: string | null
  title: string
  slug: string
  description: string
  cover: string
  starts_at: string
  ends_at: string | null
  venue_name: string
  area: string
  city: string
  category: EventCategory
  music_genres: string[]
  tags: string[]
  age_restriction: 0 | 18 | 21
  is_private: boolean
  approval_required: boolean
  max_capacity: number
  status: EventStatus
  refund_policy_bps: number
  featured_until: string | null
  organizer_name: string
  organizer_avatar: string | null
  organizer_verified: boolean
  organizer_rating: number | null
  min_price_paise: number
  price_paise: number
  remaining_spots: number
  remaining: number
  sold_count: number
  interested_count: number
}

export interface TicketTier {
  id: string
  event_id: string
  name: string
  price_paise: number
  quantity: number
  sold_count: number
  remaining: number
  max_per_order: number
  sales_starts_at: string | null
  sales_ends_at: string | null
  is_vip: boolean
  perks: string[]
}

export interface VipTable {
  id: string
  club_id: string | null
  event_id: string | null
  name: string
  image: string | null
  min_spend_paise: number
  max_guests: number
  slots: number
  booked_slots: number
  remaining_slots: number
  deposit_paise: number
  perks: string[]
}

export interface EventDetail extends EventCardData {
  gallery: string[]
  lat: number | null
  lng: number | null
  refund_deadline_hours: number
  commission_override_bps: number | null
  /** Always null for is_private = true events in public queries; use getUnlockedPrivateAddress */
  venue_address: string | null
  has_locked_address: boolean
  tiers: TicketTier[]
  vip_tables: VipTable[]
}

export interface UnlockedAddress {
  venue_name: string
  venue_address: string
  area: string
  city: string
  lat: number | null
  lng: number | null
}

export interface Order {
  id: string
  user_id: string
  event_id: string | null
  club_id: string | null
  tier_id: string | null
  vip_table_id: string | null
  order_type: OrderType
  status: OrderStatus
  quantity: number
  unit_price_paise: number
  total_paise: number
  platform_fee_paise: number
  gateway_fee_paise: number
  organizer_net_paise: number
  discount_code: string | null
  discount_paise: number
  referral_code: string | null
  gateway_order_id: string | null
  gateway_payment_id: string | null
  expires_at: string | null
  paid_at: string | null
  created_at: string
}

export interface TicketRecord {
  id: string
  order_id: string
  event_id: string
  tier_id: string | null
  attendee_name: string
  attendee_email: string | null
  attendee_phone: string | null
  qr_code: string
  status: TicketStatus
  checked_in_at: string | null
  checked_in_by: string | null
  transfer_token: string | null
  created_at: string
}

export interface TicketWithQr extends TicketRecord {
  qr_data_url: string
  event_title: string
  event_slug: string
  starts_at: string
  ends_at: string | null
  venue_name: string
  venue_address: string
  area: string
  city: string
  cover: string
  tier_name: string
  is_vip: boolean
  is_private: boolean
}

export interface Promoter {
  id: string
  user_id: string
  referral_code: string
  commission_bps: number
  tier: 'silver' | 'gold' | 'platinum'
  status: 'pending' | 'active' | 'suspended'
  total_earned_paise: number
  created_at: string
}

export interface Referral {
  id: string
  promoter_id: string
  order_id: string
  event_id: string
  commission_paise: number
  status: ReferralStatus
  created_at: string
}

export interface Payout {
  id: string
  order_id: string | null
  recipient_id: string
  club_id: string | null
  recipient_type: 'organizer' | 'club' | 'promoter'
  amount_paise: number
  status: PayoutStatus
  hold_until: string | null
  transfer_id: string | null
  created_at: string
}

export interface Subscription {
  id: string
  club_id: string
  tier: ClubSubscriptionTier
  amount_paise: number
  status: 'active' | 'past_due' | 'cancelled'
  gateway_subscription_id: string | null
  current_period_start: string
  current_period_end: string
  created_at: string
}

export interface Review {
  id: string
  user_id: string
  event_id: string | null
  club_id: string | null
  rating: number
  comment: string
  reviewer_name?: string
  reviewer_avatar?: string | null
  created_at: string
}

export interface Report {
  id: string
  reporter_id: string
  event_id: string | null
  club_id: string | null
  target_user_id: string | null
  reason: string
  details: string
  status: 'open' | 'investigating' | 'resolved' | 'dismissed'
  resolved_by: string | null
  created_at: string
}

export interface NotificationItem {
  id: string
  user_id: string
  title: string
  body: string
  kind: 'info' | 'ticket' | 'approval' | 'payout' | 'system'
  link: string | null
  read_at: string | null
  created_at: string
}

export interface DiscountCode {
  id: string
  code: string
  event_id: string | null
  club_id: string | null
  discount_type: 'percent' | 'flat'
  discount_value: number
  max_discount_paise: number | null
  min_order_paise: number
  max_uses: number | null
  used_count: number
  expires_at: string | null
  active: boolean
  created_at: string
}

export interface PlatformConfig {
  id: number
  default_commission_bps: number
  club_commission_bps: number
  gateway_fee_bps: number
  promoter_default_bps: number
  club_basic_fee_paise: number
  club_pro_fee_paise: number
  club_enterprise_fee_paise: number
  payout_hold_hours: number
  updated_at: string
}

export interface AuditLog {
  id: number
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string
  metadata: Record<string, unknown>
  created_at: string
}

const inrFormatter0 = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const inrFormatter2 = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Format integer paise as INR currency ('Free' when 0). */
export function money(paise: number): string {
  if (!Number.isFinite(paise) || paise <= 0) return 'Free'
  return paise % 100 === 0 ? inrFormatter0.format(paise / 100) : inrFormatter2.format(paise / 100)
}

/** Always format integer paise as INR (including ₹0 for accounting tables). */
export function moneyAlways(paise: number): string {
  if (!Number.isFinite(paise)) return inrFormatter0.format(0)
  return paise % 100 === 0 ? inrFormatter0.format(paise / 100) : inrFormatter2.format(paise / 100)
}

function toDate(input: string | Date): Date {
  if (input instanceof Date) return input
  const parsed = parseISO(input)
  return isValid(parsed) ? parsed : new Date(input)
}

/** Format a timestamp in Asia/Kolkata (IST). */
export function formatISTDate(
  date: string | Date,
  options: { short?: boolean; dateOnly?: boolean; timeOnly?: boolean } = {}
): string {
  const d = toDate(date)
  if (options.timeOnly) {
    return `${new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d)} IST`
  }
  if (options.dateOnly || options.short) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(d)
  }
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d)} IST`
}

/** Format time as HH:MM IST (24-hour clock) for check-in receipts and scanner alerts. */
export function formatISTTime(date: string | Date): string {
  return formatISTDate(date, { timeOnly: true })
}

/** Format relative distance for recent notifications/logs, falling back to IST date. */
export function formatRelativeOrIST(date: string | Date): string {
  const d = toDate(date)
  const diffMs = Math.abs(Date.now() - d.getTime())
  if (diffMs < 7 * 24 * 60 * 60 * 1000) {
    return formatDistanceToNowStrict(d, { addSuffix: true })
  }
  return formatISTDate(d, { short: true })
}
