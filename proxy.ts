import {NextRequest,NextResponse} from 'next/server'

const open=new Set(['/auth','/auth/callback','/auth/verify','/auth/reset','/terms','/privacy','/safety','/support','/api/login','/favicon.ico','/icon-192.png','/icon-512.png','/manifest.webmanifest','/sw.js','/offline.css','/offline.js','/offline.html','/d2n-logo.jpg','/launch-wide.mp4','/launch-wide.webp','/launch.mp4','/launch.webp'])
export async function proxy(req:NextRequest){
  const path=req.nextUrl.pathname
  if(open.has(path)||path.startsWith('/_next/static/')||path==='/_next/image'||path==='/_next/webpack-hmr'||((path==='/api/webhook'||path==='/api/host/identity/callback')&&req.method==='POST'))return NextResponse.next()
  // Keep the local PGlite connection in the app runtime, outside the proxy worker.
  const origin=process.env.APP_URL || (process.env.NODE_ENV!=='production'?'http://127.0.0.1:3100':'')
  if(!origin|| (process.env.NODE_ENV==='production'&&!origin.startsWith('https://')))return new NextResponse('Sign-in unavailable',{status:503})
  let ready=false
  let refresh:string[]=[]
  if(req.headers.has('cookie')){
    try{
      const session=await fetch(new URL('/api/login',origin),{headers:{cookie:req.headers.get('cookie')!},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
      ready=session.ok&&(await session.json()).state==='ready'
      refresh=session.headers.getSetCookie()
    }catch{}
  }
  const login=new URL('/auth',origin)
  if(path!=='/')login.searchParams.set('next',path+req.nextUrl.search)
  const result=ready?NextResponse.next():path.startsWith('/api/')?NextResponse.json({error:'Sign-in and age verification required.'},{status:401}):NextResponse.redirect(login,303)
  for(const cookie of refresh)result.headers.append('Set-Cookie',cookie)
  result.headers.set('Cache-Control','private, no-store')
  return result
}
