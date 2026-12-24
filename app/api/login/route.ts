import {cookies} from 'next/headers'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {appOrigin,loginState,safeNext} from '@/lib/login'
import {sessionKey,validPhone,yearsOld} from '@/lib/age'
import {demo,database} from '@/lib/db'
import {confirmedIdentity,createSupabaseServerClient,DEMO_COOKIE_NAME} from '@/lib/auth'

const response=(data:object,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>response({error},status)
export async function GET(){
  try{return response({state:await loginState()})}
  catch{return fail('Sign in is temporarily unavailable.',503)}
}
export async function POST(req:Request){
  try{
    const origin=appOrigin(req)
    if(req.headers.get('origin')!==origin||!req.headers.get('content-type')?.startsWith('application/json'))return fail('Invalid origin.',403)
    const body=await req.json()
    const {action,email}=body
    const next=safeNext(body.next)
    const jar=await cookies()
    if(action==='logout'){
      if(!demo)await (await createSupabaseServerClient()).auth.signOut()
      else await (await database()).query('DELETE FROM local_login WHERE token=$1',[jar.get(sessionKey)?.value])
      jar.delete(sessionKey);jar.delete(DEMO_COOKIE_NAME)
      return response({redirect:'/auth'})
    }
    if(['demo','email'].includes(action)&&!z.email().max(254).safeParse(email).success)return fail('Enter a valid email address.')
    const profile='/auth?next='+encodeURIComponent(next)
    if(action==='demo'&&demo){
      const token=randomUUID()
      const db=await database()
      await db.query('DELETE FROM local_login WHERE valid_until<=now() OR token=$1',[jar.get(sessionKey)?.value])
      await db.query("INSERT INTO local_login(token,valid_until) VALUES($1,now()+interval '8 hours')",[token])
      jar.set(sessionKey,token,{httpOnly:true,sameSite:'lax',path:'/',maxAge:28800})
      jar.delete(DEMO_COOKIE_NAME)
      return response({redirect:profile})
    }
    if(action==='complete'){
      const phone=validPhone(body.phone)
      if(!phone)return fail('Enter a valid international phone number.')
      const age=yearsOld(body.dob)
      if(age<0)return fail('Enter a valid birth date.')
      if(age<18)return fail('You must be at least 18 to enter.',403)
      if(await loginState()!=='profile')return fail('Verify your email first.',403)
      const db=await database()
      if(demo){
        const result=await db.query('UPDATE local_login SET age_years=$1 WHERE token=$2 AND valid_until>now() AND age_years IS NULL RETURNING token',[age,jar.get(sessionKey)?.value])
        if(!result.length)return fail('Session expired.',401)
      }else{
        const user=await confirmedIdentity()
        if(!user||user.suspended)return fail('Sign in first.',401)
        await db.query('INSERT INTO account_assurance(user_id,dob,phone_e164) VALUES($1,$2,$3) ON CONFLICT(user_id) DO NOTHING',[user.id,body.dob,phone])
      }
      return response({redirect:demo?next:profile})
    }
    if(!demo&&['google','email'].includes(action)){
      const auth=await createSupabaseServerClient()
      const redirectTo=origin+'/auth/callback?next='+encodeURIComponent(next)
      if(action==='google'){
        const {data,error}=await auth.auth.signInWithOAuth({provider:'google',options:{redirectTo,skipBrowserRedirect:true}})
        if(error||!data.url)return fail('Google sign-in is unavailable.',503)
        return response({redirect:data.url})
      }
      const {error}=await auth.auth.signInWithOtp({email,options:{emailRedirectTo:redirectTo}})
      if(error)return fail('Unable to send a sign-in link. Try again later.',429)
      return response({ok:true})
    }
    return fail('Sign-in method unavailable.',403)
  }catch(error){
    if(demo)console.error('Local login failure',error instanceof Error?error.message.slice(0,95):'unknown')
    return fail('Sign in is temporarily unavailable.',503)
  }
}
