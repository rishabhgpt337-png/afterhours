import { supabase } from '@/lib/auth'
export async function GET(req:Request){
  const url=new URL(req.url)
  const code=url.searchParams.get('code')
  const error=code?(await (await supabase()).auth.exchangeCodeForSession(code)).error:true
  return Response.redirect(new URL(error?'/profile?auth=failed':'/profile',url))
}