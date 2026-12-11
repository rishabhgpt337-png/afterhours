import { viewer } from '@/lib/auth'
import { demo } from '@/lib/db'
import { Profile } from '@/components/profile'
export const dynamic='force-dynamic'
export default async function Page(){return <Profile user={await viewer()} demo={demo}/>}