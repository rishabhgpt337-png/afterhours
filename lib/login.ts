import {confirmedIdentity} from './auth'
import {demo,database,databaseConfigured} from './db'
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
  const local=process.env.NODE_ENV!=='production'&&!configured
  const origin=local?'http://'+req.headers.get('host'):configured?new URL(configured).origin:''
  if(!origin.startsWith('https://')&&!(process.env.NODE_ENV!=='production'&&/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)))throw Error('Configure HTTPS APP_URL')
  if(demo&&!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))throw Error('Local only')
  if(req.headers.get('host')!==new URL(origin).host)throw Error('Unexpected host')
  return origin
}
export async function loginState(){
  if(!demo&&!databaseConfigured())return 'signed-out'
  const db=await database()
  if(demo){
    const row=await localAge(db)
    return !row?'signed-out':(row.age_years??0)>=18?'ready':'profile'
  }
  const user=await confirmedIdentity()
  if(!user)return 'signed-out'
  if(user.suspended)return 'restricted'
  const a=await assurance(db,user.id)
  if(!a)return 'profile'
  return validPhone(a.phone_e164)&&yearsOld(a.dob)>=18&&(a.band??0)>=18?'ready':'pending'
}
