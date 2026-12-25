import {cookies} from 'next/headers'
import {NextResponse} from 'next/server'
import {createSupabaseServerClient,permittedEmail} from '@/lib/auth'
import {appOrigin,safeNext} from '@/lib/login'
import {verifiedEmail} from '@/lib/age'
import {demo} from '@/lib/db'

export async function GET(req:Request){
  try{
    const origin=appOrigin(req)
    const params=new URL(req.url).searchParams
    const jar=await cookies()
    const next=safeNext(jar.get('d2n_return')?.value)
    jar.set('d2n_return','',{path:'/auth/callback',maxAge:0})
    const url=new URL('/auth',origin)
    url.searchParams.set('next',next)
    const code=params.get('code')
    if(!demo&&code&&!params.has('error')){
      const client=await createSupabaseServerClient()
      const {data,error}=await client.auth.exchangeCodeForSession(code)
      if(!error&&data.user){
        if(verifiedEmail(data.user)&&permittedEmail(data.user.email))return NextResponse.redirect(url)
        await client.auth.signOut({scope:'local'})
      }
    }
    url.searchParams.set('auth','failed')
    return NextResponse.redirect(url)
  }catch{return new Response('Sign-in failed. Return to the original sign-in page.',{status:400})}
}
