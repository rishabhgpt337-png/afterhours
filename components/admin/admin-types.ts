import type {
  AuditLog,
  ClubSubscriptionStatus,
  ClubSubscriptionTier,
  ClubVerificationStatus,
  EventCategory,
  EventStatus,
  OrderStatus,
  OrderType,
  PayoutStatus,
  PlatformConfig,
  UserRole,
  VerificationStatus,
} from '@/lib/types'

export interface AdminQueueCounts {
  pendingClubs: number
  pendingHosts: number
  openReports: number
  pendingPayouts: number
}

export interface AdminOverviewStats {
  totalGmvPaise: number
  platformRevenuePaise: number
  subscriptionMrrPaise: number
  gatewayPassThroughPaise: number
  totalTicketsSold: number
  totalUsers: number
  totalClubs: number
  publishedEvents: number
  pendingVerifications: number
  openReports: number
  pendingPayoutsCount: number
  pendingPayoutsPaise: number
}

export interface AdminDailySeriesPoint {
  date: string
  label: string
  gmvInr: number
  tickets: number
  revenueInr: number
}

export interface AdminRevenueMixPoint {
  source: string
  amountPaise: number
  amountInr: number
  ordersCount: number
}

export interface AdminAuditRow extends AuditLog {
  actor_name: string | null
  actor_role: string | null
  source?: 'audit' | 'ledger'
}

export interface AdminUserRow {
  id: string
  role: UserRole
  username: string | null
  display_name: string
  avatar: string | null
  phone: string | null
  city: string
  instagram: string
  is_verified: boolean
  verification_status: VerificationStatus
  suspended: boolean
  razorpay_account_id: string | null
  created_at: string
  events_count: number
  orders_count: number
}

export interface AdminClubRow {
  id: string
  owner_id: string
  owner_name: string
  owner_verified: boolean
  name: string
  slug: string
  area: string
  city: string
  address: string
  verification_status: ClubVerificationStatus
  subscription_tier: ClubSubscriptionTier
  subscription_status: ClubSubscriptionStatus
  commission_bps: number
  monthly_fee_paise: number
  events_count: number
  gmv_paise: number
  created_at: string
}

export interface AdminHostRow {
  id: string
  display_name: string
  username: string | null
  area: string
  city: string
  instagram: string
  phone: string | null
  is_verified: boolean
  verification_status: VerificationStatus
  suspended: boolean
  razorpay_account_id: string | null
  events_count: number
  tickets_sold: number
  created_at: string
}

export interface AdminEventRow {
  id: string
  title: string
  slug: string
  organizer_id: string
  organizer_name: string
  club_id: string | null
  club_name: string | null
  category: EventCategory
  area: string
  city: string
  starts_at: string
  max_capacity: number
  sold_count: number
  is_private: boolean
  approval_required: boolean
  status: EventStatus
  commission_override_bps: number | null
  featured_until: string | null
  gmv_paise: number
  created_at: string
}

export interface AdminPayoutRow {
  id: string
  order_id: string | null
  recipient_id: string
  recipient_name: string
  club_id: string | null
  club_name: string | null
  recipient_type: 'organizer' | 'club' | 'promoter'
  amount_paise: number
  status: PayoutStatus
  hold_until: string | null
  transfer_id: string | null
  created_at: string
}

export interface AdminOrderRow {
  id: string
  user_id: string
  buyer_name: string
  event_id: string | null
  event_title: string | null
  club_id: string | null
  club_name: string | null
  order_type: OrderType
  status: OrderStatus
  quantity: number
  total_paise: number
  platform_fee_paise: number
  gateway_fee_paise: number
  organizer_net_paise: number
  gateway_payment_id: string | null
  paid_at: string | null
  created_at: string
}

export interface AdminReportRow {
  id: string
  reporter_id: string
  reporter_name: string
  event_id: string | null
  event_title: string | null
  event_slug: string | null
  event_status: string | null
  club_id: string | null
  club_name: string | null
  target_user_id: string | null
  target_user_name: string | null
  resolved_by: string | null
  resolver_name: string | null
  reason: string
  details: string
  status: 'open' | 'investigating' | 'resolved' | 'dismissed'
  created_at: string
}

export interface AdminOverviewPayload {
  stats: AdminOverviewStats
  queues: AdminQueueCounts
  dailySeries: AdminDailySeriesPoint[]
  revenueMix: AdminRevenueMixPoint[]
  pendingClubs: AdminClubRow[]
  pendingHosts: AdminHostRow[]
  openReports: AdminReportRow[]
  pendingPayouts: AdminPayoutRow[]
  recentActivity: AdminAuditRow[]
}

export interface AdminFinancePayload {
  stats: AdminOverviewStats
  queues: AdminQueueCounts
  revenueMix: AdminRevenueMixPoint[]
  payouts: AdminPayoutRow[]
  orders: AdminOrderRow[]
  config: PlatformConfig
}
