import {confirmedIdentity} from './auth'
import {demo,database} from './db'
import {assurance,localAge,validPhone,yearsOld} from './age'

export function safeNext(value?:string|null) {
  if(typeof value!=='string'||!/^\/(?![/\\])/.test(value)||/[\\\x00-\x1f]/.test(value)||/^\/(auth|api|_next)(\/|$|\?)/i.test(value))return '/'
  try{
    const u=new URL(value,'https://local.invalid')
    return u.origin==='https://local.invalid'&&!u.pathname.startsWith('//')?u.pathname+u.search:'/'
  }catch{return '/'}
}
export function appOrigin(req:Request){
  const configured=process.env.APP_URL
  const origin=demo?'http://'+req.headers.get('host'):configured?new URL(configured).origin:new URL(req.url).origin
  if(!demo&&(!configured||!origin.startsWith('https://')))throw Error('Configure HTTPS APP_URL')
  if(demo&&!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))throw Error('Local only')
  if(req.headers.get('host')!==new URL(origin).host)throw Error('Unexpected host')
  return origin
}
export async function loginState(){
  const db=await database()
  if(demo){
    const row=await localAge(db)
    return !row?'signed-out':(row.age_years??0)>=18?'ready':'profile'
  }
  const user=await confirmedIdentity()
  if(!user)return 'signed-out'
  if(user.suspended)return 'pending'
  const a=await assurance(db,user.id)
  if(!a)return 'profile'
  return validPhone(a.phone_e164)&&yearsOld(a.dob)>=18&&(a.band??0)>=18?'ready':'pending'
}
