import { NextResponse } from 'next/server'
import { supabase } from '@/lib/auth'

function baseUrl(req:Request){
  const url=new URL(req.url)
  const host=(req.headers.get('x-forwarded-host')||req.headers.get('host')||url.host).split(',')[0].trim()
  const localHost=/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  const proto=(req.headers.get('x-forwarded-proto')||(localHost?'http':'https')).split(',')[0].trim()
  return `${proto}://${host}`
}
export async function GET(req:Request){
  const url=new URL(req.url)
  const code=url.searchParams.get('code')
  const tokenHash=url.searchParams.get('token_hash')
  const type=url.searchParams.get('type') as 'email'|'magiclink'|'signup'|'recovery'|'invite'|'email_change'|null
  let failed=true
  try{
    const auth=await supabase()
    if(code){
      const {error}=await auth.auth.exchangeCodeForSession(code)
      failed=Boolean(error)
    }else if(tokenHash&&type){
      const {error}=await auth.auth.verifyOtp({token_hash:tokenHash,type})
      failed=Boolean(error)
    }
  }catch{
    failed=true
  }
  return NextResponse.redirect(new URL(failed?'/profile?auth=failed':'/profile',baseUrl(req)))
}