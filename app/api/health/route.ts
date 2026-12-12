import { NextResponse } from 'next/server'
import { database, demo, isDemoRuntime, one } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const db = await database()
    const [events, clubs] = await Promise.all([
      one<{ count: number }>(db, 'SELECT count(*)::int AS count FROM events'),
      one<{ count: number }>(db, 'SELECT count(*)::int AS count FROM clubs'),
    ])
    return NextResponse.json({
      ok: true,
      demo: demo || isDemoRuntime,
      events: events?.count ?? 0,
      clubs: clubs?.count ?? 0,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Database connection failed'
    console.error('GET /api/health error:', error)
    return NextResponse.json({ ok: false, demo: demo || isDemoRuntime, error: message }, { status: 500 })
  }
}
