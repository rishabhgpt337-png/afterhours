'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, X } from 'lucide-react'
import { categories,vibes,money } from '@/lib/model'
import { action,openCheckout } from '@/lib/client'
import { Button,Status,useTask } from './ui'
export type EditorEvent={id:string;title:string;description:string;category:string;cover:string;starts_at:string;city:string;area:string;address:string;capacity:number;age:number;approval:boolean;refund_bps:number;tags:string[]}
export type EditorTier={name:string;price:number;quantity:number}
const covers=['roof','dinner','games','clay','music','coffee']
export function EventEditor({event,initialTiers,city,demo}:{event?:EditorEvent;initialTiers?:EditorTier[];city?:string;demo:boolean}){
  const [cover,setCover]=useState(event?.cover||'/photos/roof.jpg')
  const [tiers,setTiers]=useState(initialTiers||[{name:'General admission',price:0,quantity:12}])
  const task=useTask()
  const router=useRouter()
  const update=(i:number,key:keyof EditorTier,value:string|number)=>setTiers(tiers.map((tier,index)=>index===i?{...tier,[key]:value}:tier))
  return <form className="stack" onSubmit={e=>{
    e.preventDefault()
    const f=new FormData(e.currentTarget)
    const get=(key:string)=>String(f.get(key)||'')
    task.run(async()=>{
      const rawStarts=get('starts')
      const starts=rawStarts.length===16?rawStarts+':00+05:30':rawStarts+'+05:30'
      const result=await action<{id:string}>('save-event',{id:event?.id,title:get('title'),description:get('description'),category:get('category'),cover,
        starts,city:get('city'),area:get('area'),address:get('address'),capacity:Number(get('capacity')),age:Number(get('age')),
        refund:Math.round(Number(get('refund'))*100),approval:f.has('approval'),tags:f.getAll('tags'),tiers})
      router.push('/event/'+result.id)
    })
  }}>
    <section className="panel stack"><h2>Event details</h2><label>Event name<input name="title" required minLength={3} maxLength={100} defaultValue={event?.title}/></label>
      <label>Description<textarea name="description" required minLength={10} maxLength={4000} defaultValue={event?.description}/></label>
      <div className="grid2"><label>Category<select name="category" defaultValue={event?.category}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Starts at (India time)<input type="datetime-local" name="starts" required defaultValue={event?new Date(new Date(event.starts_at).getTime()+19800000).toISOString().slice(0,16):undefined}/></label></div>
      <label>Cover photo<select value={cover} onChange={e=>setCover(e.target.value)}>{!covers.some(c=>'/photos/'+c+'.jpg'===cover)&&<option value={cover}>Uploaded cover</option>}{covers.map(c=><option value={'/photos/'+c+'.jpg'} key={c}>{c[0].toUpperCase()+c.slice(1)}</option>)}</select></label>
      {!demo&&<label>Upload a cover<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
        const file=e.target.files?.[0];if(!file)return
        const form=new FormData();form.set('cover',file)
        task.run(async()=>setCover((await action<{url:string}>('upload',form)).url))
      }}/></label>}
      <div className="row" aria-label="Vibes">{vibes.map(v=><label className="check" key={v}><input type="checkbox" name="tags" value={v} defaultChecked={event?.tags.includes(v)}/>{v}</label>)}</div>
    </section>
    <section className="panel stack"><h2>Location and access</h2><div className="grid2"><label>City<input name="city" required defaultValue={event?.city||city}/></label><label>Area or locality<input name="area" required defaultValue={event?.area}/></label></div>
      <label>Exact address<input name="address" required defaultValue={event?.address}/><small>Visible to confirmed ticket holders.</small></label>
      <div className="grid2"><label>Event capacity<input name="capacity" type="number" min={1} max={500} required defaultValue={event?.capacity||12}/></label>
      <label>Age restriction<select name="age" defaultValue={event?.age||0}><option value={0}>All ages</option><option value={18}>18+</option><option value={21}>21+</option></select></label></div>
    </section>
    <section className="panel stack"><h2>Tickets</h2>{tiers.map((t,i)=><div className="panel grid2" key={i}>
      <label>Tier {i+1} name<input value={t.name} required onChange={e=>update(i,'name',e.target.value)}/></label>
      <label>Price (₹)<input type="number" min={0} step=".01" required value={t.price/100} onChange={e=>update(i,'price',Math.round(Number(e.target.value)*100))}/></label>
      <label>Quantity<input type="number" min={1} max={500} required value={t.quantity} onChange={e=>update(i,'quantity',Number(e.target.value))}/></label>
      {tiers.length>1&&<Button type="button" className="outline" onClick={()=>setTiers(tiers.filter((_,index)=>i!==index))}><X size={15}/> Remove tier</Button>}
    </div>)}
    <Button type="button" className="outline" disabled={tiers.length>=8} onClick={()=>setTiers([...tiers,{name:'',price:0,quantity:1}])}><Plus size={15}/> Add tier</Button>
    <label>Refund on cancellation (%)<input name="refund" type="number" step=".01" min={0} max={100} required defaultValue={(event?.refund_bps??10000)/100}/></label>
    <label className="check"><input type="checkbox" name="approval" defaultChecked={event?.approval}/> Host approval required before checkout</label>
    </section>
    <Button className="accent" disabled={task.busy}>{event?'Save event':'Publish event'}</Button><Status text={task.notice}/>
  </form>
}
export function Onboarding({fee,host}:{fee:number;host?:{paid:boolean;account_id:string|null;status:string}}){
  const task=useTask()
  const router=useRouter()
  return <section className="panel stack"><h2>Hosting setup</h2>
    {host?.status==='suspended'?<p>Your host account is suspended.</p>:!host?.paid?<><p>Pay the one-time {money(fee)} host signup fee.</p><Button className="accent" disabled={task.busy} onClick={()=>task.run(async()=>task.setNotice(await openCheckout(await action('host-pay'))))}>Pay {money(fee)}</Button><Button onClick={()=>router.refresh()}>Refresh payment status</Button></>:
    host.account_id?<p>Your account is awaiting review.</p>:<form className="stack" onSubmit={e=>{e.preventDefault();const account=new FormData(e.currentTarget).get('account');task.run(async()=>{await action('link-account',{account});router.refresh()})}}>
    <p>Complete KYC and banking in the Razorpay Route dashboard, then submit the linked account ID for review.</p>
    <label>Linked account ID<input name="account" placeholder="acc_…" required/></label><Button className="accent" disabled={task.busy}>Submit for review</Button></form>}
    <Status text={task.notice}/>
  </section>
}