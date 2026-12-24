'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { createClient } from '@supabase/supabase-js'
import { ArrowUpRight, Check, CirclePlay, Flag, Heart, MapPin, Pause, Plus, ShieldCheck, Upload, Volume2, VolumeX, X } from 'lucide-react'
import type { ReelEvent, ReelItem } from '@/lib/reels'
import styles from './reels.module.css'

type Payload = {
  items:ReelItem[]; nextCursor:string|null; events:ReelEvent[]; own:ReelItem[];
  moderation:ReelItem[]; signedIn:boolean; isAdmin:boolean; uploadMode:'local'|'signed';
  uploadConfigured:boolean; maxBytes:number;
}
type Tab='feed'|'own'|'review'
type Reason='privacy'|'unsafe'|'rights'|'other'
const statuses:Record<string,string>={pending:'Awaiting review',approved:'Published',rejected:'Not approved',withdrawn:'Withdrawn'}
async function api<T>(body?:unknown, cursor?:string|null):Promise<T>{
  const res=await fetch('/api/reels'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{
    method:body?'POST':'GET',cache:'no-store',
    ...(body? {headers:body instanceof FormData?undefined:{'Content-Type':'application/json'},body:body instanceof FormData?body:JSON.stringify(body)}:{})
  })
  const data=await res.json().catch(()=>({error:'Unexpected server response.'}))
  if(!res.ok)throw new Error(data.error||'Something went wrong.')
  return data as T
}
const errText=(e:unknown)=>e instanceof Error?e.message:'Please try again.'

function ReelCard({item,active,onLike,onReport,signedIn}:{item:ReelItem;active:boolean;onLike:(enabled:boolean)=>Promise<void>;onReport:()=>void;signedIn:boolean}) {
  const video=useRef<HTMLVideoElement>(null)
  const [muted,setMuted]=useState(true),[playing,setPlaying]=useState(false),[busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    const el=video.current;if(!el)return
    if(active&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      el.play().catch(()=>{})
    }else el.pause()
    if(!active){setMuted(true);el.muted=true}
  },[active,item.mediaUrl])
  async function togglePlayback(){
    const el=video.current;if(!el)return
    if(!active)return
    if(el.paused){await el.play().catch(()=>{})}else el.pause()
  }
  async function like() {
    if(busy)return
    setBusy(true);try{await onLike(!item.liked)}finally{setBusy(false)}
  }
  return <article className={styles.reelCard} data-reel-id={item.id} aria-label={item.title+' reel'}>
    {item.mediaUrl&&!failed ? <video ref={video} className={styles.video} src={item.mediaUrl} playsInline muted={muted}
      loop preload={active?'auto':'none'} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onError={()=>setFailed(true)} />:
      <div className={styles.unavailable}><CirclePlay size={32}/><p>Clip unavailable. Scroll for the next night.</p></div>}
    <div className={styles.scrim}/>
    <div className={styles.topBadge}><ShieldCheck size={15}/> Checked-in guest</div>
    {item.mediaUrl&&!failed&&<button className={styles.playTap} type="button" aria-label={playing?'Pause clip':'Play clip'} onClick={togglePlayback}>{!playing&&<CirclePlay size={48}/>}</button>}
    <div className={styles.actions}>
      {item.mediaUrl&&!failed&&<>
        <button className={styles.action} type="button" onClick={togglePlayback} aria-label={playing?'Pause':'Play'}>{playing?<Pause size={23}/>:<CirclePlay size={23}/>}</button>
        <button className={styles.action} type="button" onClick={()=>setMuted(v=>!v)} aria-label={muted?'Unmute':'Mute'}>{muted?<VolumeX size={23}/>:<Volume2 size={23}/>}</button>
      </>}
      {signedIn?<button className={styles.action} type="button" disabled={busy} aria-pressed={item.liked} aria-label={item.liked?'Unlike':'Like'} onClick={like}><Heart size={25} fill={item.liked?'currentColor':'none'} className={item.liked?styles.pink:''}/><span>{item.likes}</span></button>:
        <Link className={styles.action} href="/auth?next=/reels" aria-label="Sign in to like"><Heart size={25}/><span>{item.likes}</span></Link>}
      {signedIn&&<button className={styles.action} type="button" aria-label="Report clip" onClick={onReport}><Flag size={22}/></button>}
    </div>
    <div className={styles.caption}>
      <div className={styles.author}>{item.authorName}</div>
      {item.caption&&<p>{item.caption}</p>}
      <div className={styles.eventLink}><div><span><MapPin size={13}/>{item.area}</span><strong>{item.title}</strong></div>
        <Link href={'/events/'+encodeURIComponent(item.slug)+'?source=reels'} aria-label={'View '+item.title}>View event <ArrowUpRight size={15}/></Link></div>
    </div>
  </article>
}
function verifyDuration(file:File) {
  return new Promise<void>((resolve,reject)=>{
    const url=URL.createObjectURL(file),video=document.createElement('video')
    let settled=false
    let timer:number
    const done=(error?:Error)=>{if(settled)return;settled=true;clearTimeout(timer);video.removeAttribute('src');URL.revokeObjectURL(url);error?reject(error):resolve()}
    video.preload='metadata'
    video.onloadedmetadata=()=>Number.isFinite(video.duration)&&video.duration>0&&video.duration<=90?done():done(new Error('Choose a clip up to 90 seconds long.'))
    video.onerror=()=>done(new Error('This video cannot be opened. Choose another MP4 or WebM.'))
    timer=window.setTimeout(()=>done(new Error('Could not read clip duration. Please try another file.')),8000)
    video.src=url
  })
}
function UploadPanel({data,onClose,onComplete}:{data:Payload;onClose:()=>void;onComplete:()=>void}){
  const [eventId,setEventId]=useState(data.events[0]?.id||'')
  const [file,setFile]=useState<File|null>(null),[caption,setCaption]=useState(''),[consent,setConsent]=useState(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  async function submit(e:FormEvent){
    e.preventDefault()
    if(!file||!eventId||!consent||busy)return
    setBusy(true);setError('')
    try {
      if(!['video/mp4','video/webm'].includes(file.type)||file.size>data.maxBytes||file.size===0)throw new Error('Choose a supported video under '+Math.floor(data.maxBytes/1_000_000)+' MB.')
      await verifyDuration(file)
      if(data.uploadMode==='local'){
        const form=new FormData()
        form.set('clip',file);form.set('eventId',eventId);form.set('caption',caption);form.set('consent','yes')
        await api(form)
      }else{
        const start=await api<{id:string;path:string;token:string;url:string;key:string}>({action:'begin-upload',eventId,caption,mimeType:file.type,sizeBytes:file.size,consent:true})
        try {
          const client=createClient(start.url,start.key,{auth:{persistSession:false,autoRefreshToken:false}})
          const sent=await client.storage.from('event-reels').uploadToSignedUrl(start.path,start.token,file,{contentType:file.type})
          if(sent.error)throw new Error('Video upload failed. Please try again.')
          await api({action:'finish-upload',id:start.id})
        }catch(error){
          await api({action:'withdraw',id:start.id}).catch(()=>{})
          throw error
        }
      }
      onComplete()
    }catch(error){setError(errText(error))}finally{setBusy(false)}
  }
  return <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Post your night">
    <div className={styles.panel}>
      <div className={styles.panelHeader}><h2>Post your night</h2><button type="button" aria-label="Close" onClick={onClose} disabled={busy}><X/></button></div>
      {!data.uploadConfigured?<p>Video uploads are not configured yet. Check back soon.</p>:!data.events.length?<div className={styles.empty}><ShieldCheck size={32}/><h3>Only from the crowd.</h3><p>Post a clip after checking in at a public dwn2night event. Private parties are protected.</p><Link href="/discover" className={styles.primary}>Find your night <ArrowUpRight size={16}/></Link></div>:
      <form onSubmit={submit} className={styles.form}>
        <label>Event<select value={eventId} onChange={e=>setEventId(e.target.value)} required>{data.events.map(ev=><option value={ev.id} key={ev.id}>{ev.title} · {ev.area}</option>)}</select></label>
        <label className={styles.drop}><Upload size={26}/><strong>{file?.name||'Choose a video'}</strong><small>MP4 / WebM · up to 90 sec · {Math.floor(data.maxBytes/1_000_000)} MB</small><input type="file" accept="video/mp4,video/webm" onChange={e=>setFile(e.target.files?.[0]||null)} required /></label>
        <label>Caption<textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={300} placeholder="A night worth remembering." rows={3}/><span>{caption.length}/300</span></label>
        <label className={styles.consent}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/><span>I agree to publish this clip with my display name and event. I have permission from everyone shown and rights to the audio. It contains no private location or other sensitive details.</span></label>
        <p className={styles.help}>Posts are reviewed before appearing on the feed. You can withdraw a clip at any time.</p>
        {error&&<p role="alert" className={styles.error}>{error}</p>}
        <button type="submit" className={styles.primary} disabled={busy||!file||!consent||!eventId}>{busy?'Uploading…':'Submit for review'} <ArrowUpRight size={16}/></button>
      </form>}
    </div>
  </div>
}

export function ReelsFeed(){
  const [data,setData]=useState<Payload|null>(null),[tab,setTab]=useState<Tab>('feed'),[loading,setLoading]=useState(true)
  const [active,setActive]=useState<string|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [upload,setUpload]=useState(false),[reportId,setReportId]=useState<string|null>(null),[reason,setReason]=useState<Reason>('privacy')
  const [more,setMore]=useState(false),[actionBusy,setActionBusy]=useState(false)
  const [visible,setVisible]=useState(false)
  useEffect(()=>{
    const sync=()=>setVisible(!document.hidden)
    sync();document.addEventListener('visibilitychange',sync)
    return()=>document.removeEventListener('visibilitychange',sync)
  },[])
  const feed=useRef<HTMLDivElement>(null)
  const refresh=useCallback(async()=>{setLoading(true);setError('');try{const payload=await api<Payload>();setData(payload);setActive(null)}catch(e){setError(errText(e))}finally{setLoading(false)}},[])
  useEffect(()=>{void refresh()},[refresh])
  useEffect(()=>{
    if(tab!=='feed'||!feed.current)return
    const obs=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting&&entry.intersectionRatio>=.65)setActive((entry.target as HTMLElement).dataset.reelId||null);else setActive(current=>current===(entry.target as HTMLElement).dataset.reelId?null:current)}},{root:feed.current,threshold:[.65]})
    for(const el of feed.current.querySelectorAll('[data-reel-id]'))obs.observe(el)
    return()=>obs.disconnect()
  },[tab,data?.items])
  useEffect(()=>{
    if(!upload&&!reportId)return
    const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(reportId)setReportId(null);else setUpload(false)}}
    document.addEventListener('keydown',handler);return()=>document.removeEventListener('keydown',handler)
  },[upload,reportId])
  async function loadMore(){
    if(!data?.nextCursor||more)return
    setMore(true);setError('')
    try{const page=await api<Pick<Payload,'items'|'nextCursor'>>(undefined,data.nextCursor);setData(prev=>prev?{...prev,items:[...prev.items,...page.items.filter(item=>!prev.items.some(old=>old.id===item.id))],nextCursor:page.nextCursor}:prev)}catch(e){setError(errText(e))}finally{setMore(false)}
  }
  async function like(id:string,enabled:boolean){
    try{const result=await api<{likes:number;liked:boolean}>({action:'set-like',id,enabled});setData(prev=>prev?{...prev,items:prev.items.map(i=>i.id===id?{...i,...result}:i)}:prev)}catch(e){setError(errText(e))}
  }
  async function takeAction(body:unknown,message:string){
    if(actionBusy)return;setActionBusy(true);setError('')
    try{await api(body);setNotice(message);setReportId(null);await refresh()}catch(e){setError(errText(e))}finally{setActionBusy(false)}
  }
  return <section className={styles.shell} aria-label="dwn2night reels">
    <header className={styles.header}>
      <div><span className={styles.eyebrow}>MUMBAI / AFTER DARK</span><h1>Real nights<span className={styles.pink}>.</span></h1></div>
      {data?.signedIn?<button type="button" className={styles.postBtn} onClick={()=>setUpload(true)}><Plus size={19}/> Post</button>:<Link href="/auth?next=/reels" className={styles.postBtn}><Plus size={19}/> Post</Link>}
    </header>
    <nav className={styles.tabs} aria-label="Reels sections">
      <button className={tab==='feed'?styles.selected:''} type="button" aria-pressed={tab==='feed'} onClick={()=>setTab('feed')}>Latest</button>
      {data?.signedIn&&<button className={tab==='own'?styles.selected:''} type="button" aria-pressed={tab==='own'} onClick={()=>{setActive(null);setTab('own')}}>Your clips</button>}
      {data?.isAdmin&&<button className={tab==='review'?styles.selected:''} type="button" aria-pressed={tab==='review'} onClick={()=>{setActive(null);setTab('review')}}>Review</button>}
    </nav>
    {notice&&<p role="status" className={styles.feedback}><Check size={16}/>{notice}<button aria-label="Dismiss" onClick={()=>setNotice('')}><X size={16}/></button></p>}
    {error&&<p role="alert" className={styles.feedback}>{error}<button onClick={refresh}>Retry</button></p>}
    {loading&&!data?<div className={styles.empty}><div className={styles.spinner}/><p>Finding your nights…</p></div>:
    tab==='feed'?<div className={styles.scroller} ref={feed} tabIndex={0} aria-label="Swipe through reels">
      {!data?.items.length?<div className={styles.empty}>
        <div className={styles.emptyIcon}><CirclePlay size={42}/></div>
        <h2>No reels yet</h2><p>{error?'The feed could not load right now.':'Checked in at a public event? Share a moment from your night. Every clip is reviewed before it goes live.'}</p>
        <Link href="/discover" className={styles.primary}>Discover events <ArrowUpRight size={17}/></Link>
        {data?.signedIn&&<button onClick={()=>setUpload(true)} className={styles.secondary} type="button">Post your night</button>}
      </div>:data.items.map(item=><ReelCard key={item.id} item={item} active={visible&&!reportId&&!upload&&active===item.id} signedIn={data.signedIn} onLike={enabled=>like(item.id,enabled)} onReport={()=>{setReportId(item.id);setReason('privacy')}}/>)}
      {data?.nextCursor&&<button type="button" className={styles.more} onClick={loadMore} disabled={more}>{more?'Loading…':'Load more nights'}</button>}
    </div>:tab==='own'?<div className={styles.list}>
      {!data?.own.length&&<div className={styles.empty}><h2>Your nights, your feed.</h2><p>Your submissions and their review status will appear here.</p><button type="button" className={styles.primary} onClick={()=>setUpload(true)}>Post a clip</button></div>}
      {data?.own.map(item=><div key={item.id} className={styles.listCard}><span className={styles.eyebrow}>{statuses[item.status]||item.status}</span><h3>{item.title}</h3><p>{item.caption||'No caption'}</p>{item.status!=='withdrawn'&&<button type="button" className={styles.secondary} disabled={actionBusy} onClick={()=>takeAction({action:'withdraw',id:item.id},'Clip withdrawn.')}>Withdraw clip</button>}</div>)}
    </div>:<div className={styles.list}>
      {!data?.moderation.length&&<div className={styles.empty}><ShieldCheck size={30}/><h2>Review queue clear.</h2><p>New submissions and reported posts appear here.</p></div>}
      {data?.moderation.map(item=><div key={item.id} className={styles.listCard}><span className={styles.eyebrow}>{item.status==='pending'?'Pending approval':item.reports+' report(s)'}</span><h3>{item.title} · {item.authorName}</h3><p>{item.caption}</p>{item.mediaUrl?<video className={styles.reviewVideo} src={item.mediaUrl} muted playsInline controls preload="metadata"/>:<p>Media unavailable. Do not approve until reviewed.</p>}<p className={styles.help}>Review consent, visible people, location details, audio rights and safety. Approve only after checking the actual clip.</p><div className={styles.reviewActions}><button type="button" className={styles.primary} disabled={actionBusy||!item.mediaUrl} onClick={()=>takeAction({action:'review',id:item.id,decision:'approved'},'Clip approved.')}>Approve</button><button type="button" className={styles.secondary} disabled={actionBusy} onClick={()=>takeAction({action:'review',id:item.id,decision:'rejected'},'Clip rejected.')}>Reject</button></div></div>)}
    </div>}
    {upload&&data&&<UploadPanel data={data} onClose={()=>setUpload(false)} onComplete={()=>{setUpload(false);setTab('own');setNotice('Clip submitted for review.');void refresh()}}/>}
    {reportId&&<div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Report video"><div className={styles.panel}><div className={styles.panelHeader}><h2>Report clip</h2><button aria-label="Close" onClick={()=>setReportId(null)}><X/></button></div><label>Why are you reporting this clip?<select value={reason} onChange={e=>setReason(e.target.value as Reason)}><option value="privacy">Privacy or consent</option><option value="unsafe">Unsafe content</option><option value="rights">Media rights</option><option value="other">Other</option></select></label><button disabled={actionBusy} onClick={()=>takeAction({action:'report',id:reportId,reason},'Report sent to moderators.')} className={styles.primary}>Submit report</button></div></div>}
  </section>
}

