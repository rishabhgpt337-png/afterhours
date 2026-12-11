'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect,useRef,useState } from 'react'
import { Camera,Download,Plus } from 'lucide-react'
import { action } from '@/lib/client'
import { scanCamera } from '@/lib/camera'
import type { Attendee,HostEvent } from '@/lib/host-data'
import { dateLabel,money } from '@/lib/model'
import { Button,Empty,Status,useTask } from './ui'
export function HostDashboard({events,guests}:{events:HostEvent[];guests:Attendee[]}){
  const router=useRouter()
  const task=useTask()
  const video=useRef<HTMLVideoElement>(null)
  const controls=useRef<{stop:()=>void}|null>(null)
  const [code,setCode]=useState('')
  const [camera,setCamera]=useState(false)
  const [selected,setSelected]=useState('')
  useEffect(()=>()=>controls.current?.stop(),[])
  function check(value:string){
    task.run(async()=>{await action('check-in',{code:value});setCode('');task.setNotice('Guest checked in.');router.refresh()})
  }
  return <main className="page subpage stack"><div className="spread wrap"><div><h1>Host dashboard</h1><p>Manage your events and guests.</p></div><Link href="/create" className="btn accent"><Plus size={16}/> Create event</Link></div>
    {events.length?events.map(e=><section className="panel stack" key={e.id}><div className="spread wrap"><div><h3>{e.title}</h3><p>{dateLabel(e.starts_at)} · {e.status}</p></div><div className="row">
      {e.status==='published'&&<><Link className="btn outline" href={'/create?edit='+e.id}>Edit</Link><Button className="outline" disabled={task.busy} onClick={()=>{
        if(confirm('Cancel '+e.title+' and apply its refund policy?')) task.run(async()=>{const result=await action<{message:string}>('cancel-event',{id:e.id});task.setNotice(result.message);router.refresh()})
      }}>Cancel event</Button></>}
      {e.status==='cancelled'&&<Button className="outline" disabled={task.busy} onClick={()=>task.run(async()=>{const result=await action<{message:string}>('cancel-event',{id:e.id});task.setNotice(result.message)})}>Submit queued refunds</Button>}
      </div></div><p>{e.sold} sold · {money(e.gross)} revenue · {money(e.commission)} commission · {money(e.net)} net before refunds</p></section>):<Empty title="No events yet"><Link className="btn outline" href="/create">Create your first event</Link></Empty>}
    <section className="panel stack"><div className="spread wrap"><h2>Attendees</h2><a className="btn outline" href={'/api/attendees'+(selected?'?event='+encodeURIComponent(selected):'')}><Download size={17}/> Export CSV</a></div>
      <label className="stack">Filter by event<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">All your events</option>{events.map(e=><option value={e.id} key={e.id}>{e.title}</option>)}</select></label>
      {guests.length?<div className="table-wrap"><table><thead><tr><th>Name</th><th>Event</th><th>Tier</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {guests.filter(g=>!selected||g.event_id===selected).map(g=><tr key={g.id}><td>{g.name}</td><td>{g.title}</td><td>{g.tier}</td><td>{g.checked_in_at?'Checked in':g.state}</td><td>{g.state==='requested'&&<div className="row">{[true,false].map(approve=><Button key={String(approve)} disabled={task.busy} onClick={()=>task.run(async()=>{await action('approve-ticket',{id:g.id,approve});router.refresh()})}>{approve?'Approve':'Decline'}</Button>)}</div>}</td></tr>)}
      </tbody></table></div>:<p>Ticket activity appears here after a guest books or requests a spot.</p>}
    </section>
    <section className="panel stack"><h2>QR check-in</h2><form className="stack" onSubmit={e=>{e.preventDefault();check(code)}}><label>Ticket code<input value={code} onChange={e=>setCode(e.target.value)} required/></label>
      <div className="row"><Button className="accent" disabled={task.busy}>Check in</Button>
        <Button type="button" className="outline" disabled={task.busy} onClick={()=>{
          if(camera){controls.current?.stop();setCamera(false);return}
          task.run(async()=>{setCamera(true);try{controls.current=await scanCamera(video.current!,value=>{setCamera(false);setCode(value);check(value)})}catch(err){setCamera(false);throw err}})
        }}><Camera size={16}/> {camera?'Stop camera':'Scan with camera'}</Button></div>
      <video ref={video} muted playsInline hidden={!camera}/>
    </form></section><Status text={task.notice}/>
  </main>
}