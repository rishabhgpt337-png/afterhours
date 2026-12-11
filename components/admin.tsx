'use client'
import { useRouter } from 'next/navigation'
import { money } from '@/lib/model'
import type { FeeConfig } from '@/lib/payments'
import { action } from '@/lib/client'
import { Button,Status,useTask } from './ui'
export type AdminRow={id:string;name:string;status:string;note?:string;amount?:number}
export function Admin({fees,metrics,hosts,events,reports,payouts}:{fees:FeeConfig;metrics:{gmv:number;revenue:number};hosts:AdminRow[];events:AdminRow[];reports:AdminRow[];payouts:AdminRow[]}){
  const task=useTask()
  const router=useRouter()
  const moderate=(id:string,operation:string)=>task.run(async()=>{await action('moderate',{id,operation});task.setNotice('Moderation updated.');router.refresh()})
  return <main className="page subpage stack"><h1>Admin panel</h1>
    <div className="grid2"><div className="panel"><p>Gross ticket sales</p><h2>{money(metrics.gmv)}</h2></div><div className="panel"><p>Platform revenue before refunds</p><h2>{money(metrics.revenue)}</h2></div></div>
    <form className="panel stack" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);task.run(async()=>{await action('fees',Object.fromEntries(['host','commission','gateway'].map(k=>[k,Math.round(Number(f.get(k))*100)])));task.setNotice('Fee settings saved.');router.refresh()})}}>
      <h2>Platform settings</h2><div className="grid2"><label>Host signup fee (₹)<input name="host" type="number" min={1} step=".01" defaultValue={fees.host_fee/100} required/></label>
      <label>Commission (%)<input name="commission" type="number" min={0} max={100} step=".01" defaultValue={fees.commission_bps/100} required/></label>
      <label>Gateway pass-through (%)<input name="gateway" type="number" min={0} max={100} step=".01" defaultValue={fees.gateway_bps/100} required/></label></div>
      <Button className="accent" disabled={task.busy}>Save fees</Button><Status text={task.notice}/>
    </form>
    {([{title:'Hosts',rows:hosts},{title:'Events',rows:events},{title:'Reports',rows:reports},{title:'Payout ledger',rows:payouts}]).map(group=><section className="panel stack" key={group.title}><h2>{group.title}</h2>
      {!group.rows.length?<p>No entries.</p>:group.rows.map(r=><div className="ticket-row spread wrap" key={r.id}><div><strong>{r.name}</strong><p>{r.status}{r.note?' · '+r.note:''}{r.amount!==undefined?' · '+money(r.amount):''}</p></div><div className="row">
        {group.title==='Hosts'&&r.note&&r.status!=='approved'&&<Button disabled={task.busy} onClick={()=>moderate(r.id,'approve')}>Approve</Button>}
        {group.title==='Hosts'&&r.status!=='suspended'&&<Button disabled={task.busy} onClick={()=>moderate(r.id,'suspend')}>Suspend</Button>}
        {group.title==='Events'&&r.status==='published'&&<Button disabled={task.busy} onClick={()=>moderate(r.id,'remove')}>Take down</Button>}
        {group.title==='Reports'&&<Button disabled={task.busy} onClick={()=>moderate(r.id,'resolve')}>Resolve</Button>}
      </div></div>)}
    </section>)}
  </main>
}