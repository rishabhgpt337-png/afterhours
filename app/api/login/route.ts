import {cookies} from 'next/headers'
import {z} from 'zod'
import {appOrigin,loginState,safeNext} from '@/lib/login'
import {validPhone,yearsOld} from '@/lib/age'
import {database} from '@/lib/db'
import {supabaseConfig,permittedEmail,confirmedIdentity,createSupabaseServerClient,DEMO_COOKIE_NAME} from '@/lib/auth'

const response=(data:object,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>response({error},status)
export async function GET(){
  try{return response({state:await loginState()})}
  catch{return fail('Sign in is temporarily unavailable.',503)}
}
export async function POST(req:Request){
  try{
    const config=supabaseConfig()
    if(!config.url||!config.key)return fail('Sign-in unavailable.',503)
    const origin=appOrigin(req)
    if(req.headers.get('origin')!==origin||!req.headers.get('content-type')?.startsWith('application/json'))return fail('Invalid origin.',403)
    const body=await req.json()
    const {action,email}=body
    const next=safeNext(body.next)
    const jar=await cookies()
    if(action==='logout'){
      const {error}=await (await createSupabaseServerClient()).auth.signOut({scope:'local'})
      if(error)return fail('Sign-out failed. Please retry.',503)
      jar.delete(DEMO_COOKIE_NAME)
      return response({redirect:'/auth'})
    }
    if(action==='email'&&!z.email().max(254).safeParse(email).success)return fail('Enter a valid email address.')
    if(action==='email'&&!permittedEmail(email))return response({ok:true})
    const profile='/auth?next='+encodeURIComponent(next)
    if(action==='complete'){
      const phone=validPhone(body.phone)
      if(!phone)return fail('Enter a valid international phone number.')
      const age=yearsOld(body.dob)
      if(age<0)return fail('Enter a valid birth date.')
      if(age<18)return fail('You must be at least 18 to enter.',403)
      if(await loginState()!=='profile')return fail('Verify your email first.',403)
      const db=await database()
      const user=await confirmedIdentity()
      if(!user||user.suspended)return fail('Sign in first.',401)
      await db.query('INSERT INTO account_assurance(user_id,dob,phone_e164) VALUES($1,$2,$3) ON CONFLICT(user_id) DO NOTHING',[user.id,body.dob,phone])
      return response({redirect:profile})
    }
    if(['google','email'].includes(action)){
      const auth=await createSupabaseServerClient()
      jar.set('d2n_return', next.slice(0,1500), {path:'/auth/callback',maxAge:3600,secure:origin.startsWith('https://'),httpOnly:true,sameSite:'lax'})
      const redirectTo=origin+'/auth/callback'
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
  }catch{
    return fail('Sign in is temporarily unavailable.',503)
  }
}
