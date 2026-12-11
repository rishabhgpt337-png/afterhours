'use client'
import { useEffect,useState } from 'react'
import Link from 'next/link'
import { Download,RefreshCw,Ticket as Icon } from 'lucide-react'
import { dateLabel,type Ticket } from '@/lib/model'
import { Button,Empty,Status,useTask } from './ui'
type RequestRow={id:string;tier_id:string;state:string;title:string;event_id:string}
const saveKey='afterhours:offline-tickets:v1'
export function Tickets(){
  const [tickets,setTickets]=useState<Ticket[]>([])
  const [requests,setRequests]=useState<RequestRow[]>([])
  const [loaded,setLoaded]=useState(false)
  const [offline,setOffline]=useState(false)
  const task=useTask()
  async function refresh(signal?:AbortSignal){
    try{
      const res=await fetch('/api/action',{cache:'no-store',signal})
      const text=await res.text()
      let data:Record<string,unknown>={}
      if(text) try{data=JSON.parse(text)}catch{}
      if(!res.ok){if(res.status===401) localStorage.removeItem(saveKey);throw new Error(typeof data.error==='string'?data.error:'Could not load tickets.')}
      setTickets((data.tickets as Ticket[])||[]);setRequests((data.requests as RequestRow[])||[]);setOffline(false)
      if(localStorage.getItem(saveKey)!==null) localStorage.setItem(saveKey,JSON.stringify(data.tickets||[]))
    }catch(error){
      if(signal?.aborted) return
      if(!navigator.onLine){
        setTickets(JSON.parse(localStorage.getItem(saveKey)||'[]'));setOffline(true)
      }else task.setNotice(error instanceof Error?error.message:'Could not load tickets.')
    }finally{if(!signal?.aborted)setLoaded(true)}
  }
  useEffect(()=>{
    const controller=new AbortController()
    void refresh(controller.signal)
    return ()=>controller.abort()
  // Initial request owns its abort signal.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[])
  return <main className="page subpage stack"><div><p className="eyebrow date">Your plans</p><h1>My Tickets</h1><p>Your confirmed tickets and RSVP requests.</p></div>
    <div className="row"><Button className="outline" onClick={()=>task.run(()=>refresh())} disabled={task.busy}><RefreshCw size={16}/> Refresh</Button>
    {tickets.length>0&&!offline&&<Button className="outline" onClick={()=>{localStorage.setItem(saveKey,JSON.stringify(tickets));task.setNotice('Tickets saved on this device.')}}><Download size={16}/> Enable offline access</Button>}</div>
    {offline&&<Status text="Offline view. Availability and check-in status may have changed."/>}<Status text={task.notice}/>
    {!loaded?<div className="skeleton" aria-busy="true"/>:!tickets.length&&!requests.length?<Empty title="No tickets yet"><Link className="btn accent" href="/">Explore events</Link></Empty>:null}
    {tickets.map(t=><article className="panel spread wrap" key={t.id}><div className="stack"><p className="eyebrow date"><Icon size={14}/> {t.checked_in_at?'Checked in':'Confirmed'}</p><h2>{t.title}</h2><p>{dateLabel(t.starts_at)} · {t.area}, {t.city}</p><p>{t.address}</p><details><summary>Show ticket code</summary><code className="qr-code">{t.code}</code></details></div><img className="ticket-image" src={t.qr} alt={'Entry QR code for '+t.title}/></article>)}
    {requests.map(r=><article className="panel spread wrap" key={r.id}><div><h3>{r.title}</h3><p>{({pending:'Payment pending',creating:'Checkout setup pending',requested:'Awaiting host approval',approved:'Approved — claim your spot',declined:'Request declined'})[r.state]}</p></div><Link className="btn" href={'/event/'+r.event_id}>View event</Link></article>)}
  </main>
}