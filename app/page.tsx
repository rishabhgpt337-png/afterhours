import { discover } from '@/lib/events'
import { Explore } from '@/components/explore'
export const dynamic='force-dynamic'
export default async function Page(){return <Explore events={await discover()}/>}