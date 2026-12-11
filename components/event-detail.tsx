'use client'
import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, CalendarDays, Flag, Heart, LockKeyhole, MapPin, Share2, Ticket as TicketIcon, UserPlus } from 'lucide-react'
import { type EventCard,type Tier,dateLabel,money } from '@/lib/model'
import { action,openCheckout,share } from '@/lib/client'
import { Button,Status,useTask } from './ui'
export function EventDetail({event:e,tiers,gateway,signedIn,flags}:{event:EventCard;tiers:Tier[];gateway:number;signedIn:boolean;flags?:{interested:boolean;followed:boolean}}){
  const [age,setAge]=useState(false)
  const [interested,setInterested]=useState(!!flags?.interested)
  const [followed,setFollowed]=useState(!!flags?.followed)
  const [report,setReport]=useState(false)
  const task=useTask()
  const past=new Date(e.starts_at)<=new Date()
  return <main className="page subpage">
    <Link className="back" href="/"><ArrowLeft size={16}/> Explore events</Link>
    <img className="detail-photo" src={e.cover} alt="" fetchPriority="high"/>
    <div className="detail-grid">
      <div className="stack">
        <div><p className="eyebrow date">{e.category} {e.age>0?' · '+e.age+'+':''}</p><h1>{e.title}</h1>
          <p className="row"><CalendarDays size={17}/>{dateLabel(e.starts_at)}</p><p className="row"><MapPin size={17}/>{e.area}, {e.city}</p></div>
        <div className="row">
          <Button className="outline" aria-pressed={interested} disabled={task.busy} onClick={()=>task.run(async()=>{await action('interest',{id:e.id,enabled:!interested});setInterested(!interested)})}><Heart size={16} fill={interested?'currentColor':'none'}/> {interested?'Interested':'Interested'}</Button>
          <Button className="outline" onClick={()=>task.run(async()=>task.setNotice(await share(e.title,location.href)))}><Share2 size={16}/> Share</Button>
          <Button className="outline" onClick={()=>setReport(!report)} aria-expanded={report}><Flag size={16}/> Report</Button>
        </div>
        {report&&<form className="panel stack" onSubmit={x=>{x.preventDefault();const f=new FormData(x.currentTarget);task.run(async()=>{await action('report',{id:f.get('target')==='host'?e.host_id:e.id,host:f.get('target')==='host',reason:f.get('reason')});setReport(false);task.setNotice('Report submitted.')})}}>
          <label>Report target<select name="target"><option value="event">Event</option><option value="host">Host</option></select></label><label>Reason<textarea name="reason" required minLength={5} maxLength={500}/></label><Button>Submit report</Button></form>}
        <section className="panel"><h2>About the event</h2><p style={{whiteSpace:'pre-wrap'}}>{e.description}</p><div className="row" style={{marginTop:12}}>{e.tags.map(t=><small className="status-pill" key={t}>{t}</small>)}</div></section>
        <section className="panel spread wrap"><div><p className="eyebrow date">Hosted by</p><h3>{e.host}</h3><p>{e.host_bio}</p>{e.host_rating&&<p>{e.host_rating.toFixed(1)}/5 from verified attendees</p>}</div>
          <Button className="outline" aria-pressed={followed} disabled={task.busy} onClick={()=>task.run(async()=>{await action('follow',{id:e.host_id,enabled:!followed});setFollowed(!followed)})}><UserPlus size={16}/> {followed?'Following':'Follow'}</Button></section>
        <section className="panel stack"><h2>Location</h2><div className="map"><MapPin size={24}/><strong>{e.area}, {e.city}</strong><a className="row" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(e.area+', '+e.city)} target="_blank" rel="noreferrer">Open area map <ArrowUpRight size={14}/></a></div><p className="row"><LockKeyhole size={15}/> Exact address appears in My Tickets after confirmation.</p></section>
        {past&&signedIn&&<form className="panel stack" onSubmit={x=>{x.preventDefault();const f=new FormData(x.currentTarget);task.run(async()=>{await action('rating',{id:e.id,stars:Number(f.get('stars'))});task.setNotice('Rating saved.')})}}><label>Rate your host<select name="stars">{[5,4,3,2,1].map(i=><option key={i}>{i}</option>)}</select></label><Button>Save rating</Button></form>}
      </div>
      <section className="ticket-panel panel stack">
        <h2 className="row"><TicketIcon size={21}/> Tickets</h2><p>{past?'This event has ended':e.remaining>0?e.remaining+' spots available':'Sold out'}</p>
        {e.approval&&<p>The host reviews each request before checkout.</p>}
        <p>Refund policy · {e.refund_bps===10000?'Full refund if the host cancels':e.refund_bps===0?'No refund':e.refund_bps/100+'% if the host cancels'}</p>
        {e.age>0&&!past&&<label className="check row"><input type="checkbox" checked={age} onChange={x=>setAge(x.target.checked)}/> I’m {e.age} or older and agree to the <Link href="/terms">terms</Link>.</label>}
        {tiers.map(t=><div className="ticket-row stack" key={t.id}><div className="spread"><strong>{t.name}</strong><strong>{money(t.price)}</strong></div>
          {t.price>0&&<p>{money(t.price+Math.round(t.price*gateway/10000))} total incl. payment fee</p>}
          {signedIn?<Button className="accent" disabled={past||task.busy||t.remaining<=0||e.remaining<=0||(!age&&!!e.age)} onClick={()=>task.run(async()=>task.setNotice(await openCheckout(await action('buy',{id:t.id,age}))))}>{e.approval?'Request a spot':t.price?'Get ticket':'Confirm RSVP'}</Button>:<Link href="/profile" className="btn accent">Sign in to continue</Link>}
        </div>)}
        <Status text={task.notice}/><Link className="back" href="/tickets">Open My Tickets <ArrowUpRight size={15}/></Link>
      </section>
    </div>
  </main>
}