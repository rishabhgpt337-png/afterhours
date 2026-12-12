import { NextResponse } from 'next/server'
import { getClubBySlugOrId, listClubs } from '@/lib/events'
import { MUMBAI_AREAS } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const slugOrId = searchParams.get('slug') || searchParams.get('id')

    if (slugOrId) {
      const detail = await getClubBySlugOrId(slugOrId)
      if (!detail) {
        return NextResponse.json({ error: 'Club not found.' }, { status: 404 })
      }
      return NextResponse.json(detail, { headers: { 'Cache-Control': 'no-store' } })
    }

    const area = searchParams.get('area') || undefined
    const q = searchParams.get('q') || undefined
    const verifiedOnlyParam = searchParams.get('verifiedOnly')
    const verifiedOnly = verifiedOnlyParam === 'false' ? false : true

    const clubs = await listClubs({ area, q, verifiedOnly })
    return NextResponse.json(
      { clubs, areas: MUMBAI_AREAS },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('GET /api/clubs error:', error)
    return NextResponse.json({ error: 'Unable to load Mumbai clubs.' }, { status: 500 })
  }
}
