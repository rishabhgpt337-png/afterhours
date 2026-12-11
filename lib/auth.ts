import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { database, demo, one } from './db'

export type User={id:string;name:string;email?:string;role:string;bio?:string;city?:string;instagram?:string;avatar?:string}
export async function supabase(){
  const jar=await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
    cookies:{getAll:()=>jar.getAll(),setAll:items=>{for(const {name,value,options} of items) jar.set(name,value,options)}}
  })
}
export async function viewer():Promise<User|undefined>{
  const db=await database()
  if(demo) return one<User>(db,'SELECT * FROM users WHERE id=$1','demo')
  const {data:{user}}=await (await supabase()).auth.getUser()
  if(!user) return
  await db.query('INSERT INTO users(id,name,email) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING',[user.id,user.user_metadata.full_name||user.email?.split('@')[0]||'Guest',user.email])
  return one<User>(db,'SELECT * FROM users WHERE id=$1',user.id)
}