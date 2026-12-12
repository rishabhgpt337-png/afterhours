import { notFound } from 'next/navigation'
import { viewer } from '@/lib/auth'
import { database, demo, type DB } from '@/lib/db'
import type { Profile } from '@/lib/types'
import { getAdminQueueCounts } from '@/app/api/admin/admin-queries'
import type { AdminQueueCounts } from './admin-types'

export type AdminPageContext =
  | {
      authorized: true
      db: DB
      user: Profile
      queues: AdminQueueCounts
      demoMode: boolean
    }
  | {
      authorized: false
      db: DB
      user: Profile | null
      queues: AdminQueueCounts
      demoMode: boolean
    }

export async function getAdminPageContext(): Promise<AdminPageContext> {
  const user = (await viewer()) ?? null
  if (!demo && user?.role !== 'admin') {
    notFound()
  }

  const db = await database()
  const queues = await getAdminQueueCounts(db)

  if (!user || user.role !== 'admin') {
    return {
      authorized: false,
      db,
      user,
      queues,
      demoMode: demo,
    }
  }

  return {
    authorized: true,
    db,
    user,
    queues,
    demoMode: demo,
  }
}
