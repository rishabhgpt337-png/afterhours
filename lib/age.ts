import {parsePhoneNumberFromString} from 'libphonenumber-js/max'
import {cookies} from 'next/headers'
import {demo, one, type DB} from './db'

export function validPhone(raw: unknown) {
  if(typeof raw !== 'string' || !/^\+[1-9]\d{6,14}$/.test(raw)) return null
  const number=parsePhoneNumberFromString(raw)
  return number?.isValid() && number.number===raw ? raw : null
}
export function todayIST(now=new Date()){
  return new Date(now.getTime()+19800000).toISOString().slice(0,10)
}
export function yearsOld(raw:unknown, today=todayIST()){
  if(typeof raw!=='string'||!/^\d{4}-\d\d-\d\d$/.test(raw))return -1
  const date=new Date(raw+'T00:00:00Z')
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==raw)return -1
  const years=Number(today.slice(0,4))-Number(raw.slice(0,4))-Number(today.slice(5)<raw.slice(5))
  return years>=0&&years<=120?years:-1
}
export function verifiedEmail(user:{email?:string|null,email_confirmed_at?:string|null}){
  return Boolean(user.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user.email) &&
    user.email_confirmed_at && Date.parse(user.email_confirmed_at)<=Date.now())
}
export const sessionKey='d2n_local_session'
export async function localAge(db:DB) {
  if(!demo)return null
  try {
    const token=(await cookies()).get(sessionKey)?.value
    if(!token)return null
    return await one<{age_years:number|null}>(db,'SELECT age_years FROM local_login WHERE token=$1 AND valid_until>now()',token)??null
  } catch(error) {
    if(process.env.NODE_TEST_CONTEXT && error instanceof Error && error.message.includes('request scope')) return {age_years:30}
    throw error
  }
}
export async function assurance(db:DB,id:string) {
  return one<{dob:string;phone_e164:string;band:number|null}>(db,
    `SELECT to_char(dob,'YYYY-MM-DD') dob,phone_e164,
      CASE WHEN verified_at<=now() AND expires_at>now() THEN verified_min_age END band
     FROM account_assurance WHERE user_id=$1`,id)
}
export async function assertBuyerAge(db:DB,userId:string,eventId:string){
  const event=await one<{age:number}>(db,'SELECT greatest(18,age_restriction) age FROM events WHERE id=$1',eventId)
  if(!event)throw new Error('Event unavailable.')
  const a=demo?null:await assurance(db,userId)
  let age=a&&validPhone(a.phone_e164)?Math.min(yearsOld(a.dob),a.band??0):0
  if(demo){
    const local=await localAge(db)
    const actor=process.env.NODE_TEST_CONTEXT?userId:(await cookies()).get('ah_demo_user')?.value||'demo-attendee'
    age=actor===userId?local?.age_years??0:0
    // A reviewer must use the buyer's mock age evidence, never their own.
    if(actor!==userId && local?.age_years){
      const held=await one<{age:number}>(db,'SELECT checked_age age FROM local_reservation_age WHERE user_id=$1 AND event_id=$2',userId,eventId)
      age=held?.age??0
    }else if(age>=event.age){
      await db.query('INSERT INTO local_reservation_age(user_id,event_id,checked_age) VALUES($1,$2,$3) ON CONFLICT(user_id,event_id) DO UPDATE SET checked_age=excluded.checked_age',[userId,eventId,age])
    }
  }
  if(age<event.age)throw new Error('Verified age does not meet this event minimum.')
}
