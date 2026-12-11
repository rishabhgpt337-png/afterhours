import { viewer } from '@/lib/auth'
import { attendees } from '@/lib/host-data'
const cell=(value:unknown)=>{
  const text=String(value??'')
  return '"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(text)?"'"+text:text).replaceAll('"','""')+'"'
}
export async function GET(req:Request){
  const user=await viewer()
  if(!user) return new Response('Sign in',{status:401})
  const rows=await attendees(user.id,new URL(req.url).searchParams.get('event')||undefined)
  const grid=[['Name','Email','Event','Tier','State','Checked in'],...rows.map(r=>[r.name,r.email,r.title,r.tier,r.state,r.checked_in_at])]
  return new Response(grid.map(r=>r.map(cell).join(',')).join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="attendees.csv"','Cache-Control':'private, no-store'}})
}