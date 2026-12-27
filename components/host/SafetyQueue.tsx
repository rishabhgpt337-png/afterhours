'use client'
import {useState} from 'react'
import {useRouter} from 'next/navigation'
import type {reviewQueue} from '@/lib/host-safety'

const field='w-full min-h-[44px] rounded-lg border border-white/20 bg-black p-3 text-base'
const button='min-h-[44px] rounded-full bg-[#ff0088] px-4 py-2 text-sm font-semibold text-black disabled:opacity-40'
const checks={ageVerified:'Age meets the event minimum',phoneVerified:'Control of the registered phone verified independently',contactVerified:'Verified control of the listed email through an independent contact check',identity:'Identity matched using the selected verification method',business:'Business verified',kyc:'Provider KYC cleared',legalAccount:'Legal payout account ownership verified',venue:'Venue booking and permission verified',policy:'Dates, contact and refund terms verified'}
export function SafetyQueue({events,cases,admin,demo,providerAvailable}:Awaited<ReturnType<typeof reviewQueue>>){
  const router=useRouter()
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState({id:'',text:''})
  async function send(eventId:string,action:string,details:Record<string,unknown>={}){
    if(busy)return
    setBusy(true)
    try{
      const res=await fetch('/api/host/safety',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId,action,...details})})
      const data=await res.json()
      if(!res.ok)throw new Error(data.error||'Review failed.')
      setNotice({id:eventId,text:'Review updated.'})
      router.refresh()
    }catch(err){setNotice({id:eventId,text:err instanceof Error?err.message:'Try again.'})}
    finally{setBusy(false)}
  }
  return <div className="space-y-4">
    {!events.length&&<p>No paid events to review.</p>}
    {events.map(e=><article key={e.reference||e.id} className="space-y-3 rounded-2xl border border-white/10 bg-[#15151b] p-5">
      <h2 className="text-xl font-semibold">{e.title}</h2>
      <p className="text-sm text-[#ff70b9]">{e.status} · {e.review||'Awaiting submission'} · Host {e.risk_status||'unverified'}{e.disputed?' · Hold under review':''}</p>
      <p className="text-sm text-white/70">{e.venue_name} · {e.age_restriction}+ · {new Date(e.starts_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} – {e.ends_at?new Date(e.ends_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'End missing'} IST</p>
      <p className="text-sm text-white/70">Buyer refunds {e.refund_policy_bps/100}% until {e.refund_deadline_hours}h before start · {e.confirmations} independent confirmations</p>
      {e.review&&<p className="break-words text-sm text-white/70">Provider {e.provider_case} · Account {e.account_linked?'linked':'missing'} · Venue {e.venue_case} · {e.contact}</p>}
      {e.reference&&<p className="break-words text-sm">Identity · {e.identity_method} · {e.identity_status} · {e.reference}</p>}
      {!admin&&e.status==='draft'&&<form className="grid gap-3" onSubmit={ev=>{
        ev.preventDefault()
        void send(e.id,'submit',{...Object.fromEntries(new FormData(ev.currentTarget)),permits:true,consent:true})
      }}>
        <label className="grid gap-2 text-sm">Identity verification
          <select className={field} name="method" required>
            <option value="manual">Manual review with an administrator</option>
            {providerAvailable&&<option value="provider">External verification provider</option>}
          </select>
        </label>
        <p className="text-sm text-white/70">For manual review, show your ID privately to the reviewer. Never enter an ID number or upload a document here. We record the outcome and a private case reference.</p>
        <label className="flex min-h-[44px] items-start gap-2.5 text-sm"><input className="mt-0.5 size-5 shrink-0" required type="checkbox"/> <span>I consent to the selected identity, age and contact checks and use of its result to review my paid event.</span></label>
        <input className={field} name="providerCase" required aria-label="Provider case" placeholder="Provider case e.g. KYC_1234"/>
        <input className={field} name="venueCase" required aria-label="Venue case" placeholder="Venue permission case e.g. VENUE_1234"/>
        <input className={field} type="email" name="contact" required aria-label="Organizer contact" placeholder="Private organizer contact email"/>
        <label className="flex min-h-[44px] items-start gap-2.5 text-sm"><input className="mt-0.5 size-5 shrink-0" required type="checkbox"/> <span>I confirm venue permission, permits and the cancellation terms above.</span></label>
        <button disabled={busy} className={button}>Submit for review</button>
      </form>}
      {admin&&<div className="space-y-4">
        {e.review==='pending'&&<form className="grid gap-2" onSubmit={ev=>{
          ev.preventDefault()
          void send(e.id,'approve',{reference:e.reference,...Object.fromEntries(Object.keys(checks).map(key=>[key,true]))})
        }}>
          {Object.entries(checks).map(([key,label])=><label className="flex min-h-[44px] items-start gap-2.5 text-sm" key={key}><input className="mt-0.5 size-5 shrink-0" type="checkbox" required/> <span>{label}</span></label>)}
          <button className={button} disabled={busy||!e.account_linked||!e.reference||(e.identity_method==='provider'&&e.identity_status!=='verified')}>{demo?'Approve paid event':'Record verification only'}</button>
          <button type="button" className="min-h-[44px] rounded-full border border-white/20 px-4 py-2 text-sm font-medium" disabled={busy} onClick={()=>void send(e.id,'reject')}>Reject submission</button>
        </form>}
        {e.status==='published'&&e.review==='approved'&&!e.disputed&&e.confirmations>=2&&<form className="grid gap-2" onSubmit={ev=>{
          ev.preventDefault()
          void send(e.id,'complete',Object.fromEntries(new FormData(ev.currentTarget)))
        }}>
          <input className={field} name="proof" required aria-label="Venue completion proof" placeholder="Verified venue completion case"/>
          <button disabled={busy||!demo} className={button}>Verify completion</button>
        </form>}
        {cases.filter(c=>c.event_id===e.id).map(c=><form key={c.order_id} className="grid gap-2" onSubmit={ev=>{
          ev.preventDefault()
          void send(e.id,'dismiss',{orderId:c.order_id,...Object.fromEntries(new FormData(ev.currentTarget))})
        }}>
          <p className="text-sm">Disputed order {c.order_id} · {c.reason}</p>
          <input className={field} name="proof" required aria-label="Investigation case" placeholder="Investigation reference to dismiss claim"/>
          <button disabled={busy} className={button}>Dismiss after investigation</button>
        </form>)}
        {e.risk_status==='cleared'&&<button className="min-h-[44px] text-sm text-[#ff70b9]" disabled={busy} onClick={()=>{if(window.confirm('Block paid activity and settlements for this organizer?'))void send(e.id,'block')}}>Block organizer</button>}
        {['published','completed'].includes(e.status)&&<form className="flex flex-wrap gap-3" onSubmit={ev=>{
          ev.preventDefault()
          if(window.confirm('Cancel event and reverse all demo orders?'))void send(e.id,'cancel',Object.fromEntries(new FormData(ev.currentTarget)))
        }}>
          <select name="reason" aria-label="Reason for cancellation" className="min-h-[44px] rounded-lg bg-black px-3 text-base"><option value="cancelled">Cancellation</option><option value="no_show">No-show</option><option value="fraud">Confirmed fraud</option></select>
          <button disabled={busy||!demo} className="min-h-[44px] text-sm text-[#ff70b9]">Cancel and refund</button>
        </form>}
      </div>}
      {notice.id===e.id&&<p role="status" className="text-sm">{notice.text}</p>}
    </article>)}
  </div>
}
