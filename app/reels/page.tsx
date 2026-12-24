import type { Metadata } from 'next'
import { ReelsFeed } from '@/components/reels/ReelsFeed'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title:'Reels',
  description:'Real nights from checked-in guests. Find your next event.',
}
export default function ReelsPage() {
  return <ReelsFeed />
}

