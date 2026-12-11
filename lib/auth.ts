import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { database, demo, one } from './db'

export type User={id:string;name:string;email?:string;role:string;bio?:string;city?:string;instagram?:string;avatar?:string}
export function supabaseConfig(){
  const url=(process.env.NEXT_PUBLIC_SUPABASE_URL||process.env.SUPABASE_URL||'').trim().replace(/\/$/,'')
  const key=(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY||'').trim()
  return {url,key}
}
export async function supabase(){
  const {url,key}=supabaseConfig()
  if(!url||!key) throw new Error('Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.')
  const jar=await cookies()
  return createServerClient(url,key,{
    cookies:{
      getAll:()=>jar.getAll(),
      setAll:items=>{
        try{for(const {name,value,options} of items) jar.set(name,value,options)}
        catch{/* Read-only cookies during Server Component rendering */}
      }
    }
  })
}
export async function viewer():Promise<User|undefined>{
  const db=await database()
  if(demo) return one<User>(db,'SELECT * FROM users WHERE id=$1','demo')
  const {url,key}=supabaseConfig()
  if(!url||!key) return
  const {data:{user},error}=await (await supabase()).auth.getUser()
  if(error||!user) return
  const name=user.user_metadata?.full_name||user.user_metadata?.name||user.email?.split('@')[0]||'Guest'
  await db.query('INSERT INTO users(id,name,email) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET email=COALESCE(users.email,EXCLUDED.email)',[user.id,name,user.email??null])
  return one<User>(db,'SELECT * FROM users WHERE id=$1',user.id)
}