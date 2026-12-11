'use client'
import { useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronDown, MapPin, Search, SlidersHorizontal, X } from 'lucide-react'
import { categories, type EventCard, money, vibes } from '@/lib/model'
import { Empty } from './ui'

const chips = ['All events', ...categories]
const timeZone = 'Asia/Kolkata'
const dayNumber = new Intl.DateTimeFormat('en-IN', {day:'numeric', timeZone})
const month = new Intl.DateTimeFormat('en-IN', {month:'short', timeZone})
const dayTime = new Intl.DateTimeFormat('en-IN', {weekday:'short', hour:'numeric',minute:'2-digit', timeZone})

function DateStamp({date}:{date:string}){
  const value = new Date(date)
  return <time className="date-stamp" dateTime={value.toISOString()}>
    <span>{month.format(value)}</span><strong>{dayNumber.format(value)}</strong>
  </time>
}

export function EventTile({event}:{event:EventCard}){
  return <Link href={'/event/'+event.id} className="event-card">
    <div className="card-photo"><img src={event.cover} alt="" loading="lazy"/></div>
    <div className="card-content">
      <DateStamp date={event.starts_at}/>
      <div className="card-main">
        <p className="card-kicker">{event.category} <span>·</span> {dayTime.format(new Date(event.starts_at))}</p>
        <h3>{event.title}</h3>
        <p className="card-area">{event.area}, {event.city}</p>
      </div>
    </div>
    <div className="card-footer"><span>{event.remaining<=0?'Sold out':money(event.price)}</span><ArrowUpRight aria-hidden="true"/></div>
  </Link>
}

export function Explore({events}:{events:EventCard[]}){
  const cities=[...new Set(events.map(e=>e.city))]
  const [city,setCity]=useState(cities.includes('Bengaluru')?'Bengaluru':'')
  const [category,setCategory]=useState('All events')
  const [search,setSearch]=useState('')
  const [price,setPrice]=useState('')
  const [vibe,setVibe]=useState('')
  const [when,setWhen]=useState('')
  const [filters,setFilters]=useState(false)
  const localEvents=events.filter(event=>!city||event.city===city)
  const featured=localEvents.find(event=>event.category==='Food & Drink')||localEvents[0]
  const displayed=localEvents.filter(e=>{
    const text=(e.title+' '+e.area+' '+e.description+' '+e.host).toLowerCase()
    return (category==='All events'||e.category===category)&&text.includes(search.trim().toLowerCase())
      &&(!price||(price==='free'?e.price===0:e.price>0))&&(!vibe||e.tags.includes(vibe))&&(!when||new Date(e.starts_at).getTime()-Date.now()<Number(when)*86400000)
  })
  const resetExtra=()=>{setPrice('');setWhen('');setVibe('')}
  const activeFilters=[price,vibe,when].filter(Boolean).length
  return <main className="page explore">
    <header className="topbar">
      <span className="topbar-title">Explore</span>
      <label className="city"><MapPin aria-hidden="true"/><select aria-label="City" value={city} onChange={e=>setCity(e.target.value)}><option value="">All cities</option>{cities.map(c=><option key={c}>{c}</option>)}</select><ChevronDown aria-hidden="true"/></label>
    </header>
    <section className="hero" aria-labelledby="explore-title">
      <div className="hero-body">
        <p className="hero-location">{city?'Going out in '+city:'Going out near you'}</p>
        <h1 id="explore-title">Small gatherings<br className="hero-break"/> close to home</h1>
        <p className="hero-description">Find dinner clubs, game nights and rooftop get-togethers hosted by people in your city.</p>
        <a className="btn accent" href="#events">Browse events <ArrowDown aria-hidden="true"/></a>
      </div>
      {featured&&<Link className="hero-feature" href={'/event/'+featured.id} aria-label={'Featured event: '+featured.title}>
        <div className="hero-photo"><img src={['supper-club','dusk-tables'].includes(featured.id)&&featured.cover==='/photos/dinner.jpg'?'/photos/supper-feature.jpg':featured.cover} alt="" fetchPriority="high"/></div>
        <div className="hero-caption">
          <DateStamp date={featured.starts_at}/><div className="hero-caption-text"><span>Featured in {featured.city}</span><strong>{featured.title}</strong></div><ArrowUpRight aria-hidden="true"/>
        </div>
      </Link>}
    </section>
    <section className="feed" id="events" aria-labelledby="upcoming">
      <div className="section-heading">
        <div><h2 id="upcoming">Upcoming events</h2><p aria-live="polite">{displayed.length} {displayed.length===1?'event':'events'}{city?' in '+city:''}</p></div>
        <div className="filter-tools">
          <label className="search"><Search aria-hidden="true"/><input placeholder="Search events" aria-label="Search events" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button aria-label="Clear search" onClick={()=>setSearch('')}><X aria-hidden="true"/></button>}</label>
          <button className="btn outline filter-toggle" aria-expanded={filters} aria-controls="extra-filters" onClick={()=>setFilters(!filters)}><SlidersHorizontal aria-hidden="true"/> Filters{activeFilters>0&&<span aria-label={activeFilters+' active filters'}>{activeFilters}</span>}</button>
        </div>
      </div>
      <div className="chips" aria-label="Categories">{chips.map(label=><button className="chip" key={label} aria-pressed={category===label} onClick={()=>setCategory(label)}>{label}</button>)}</div>
      {filters&&<div className="extra-filters panel" id="extra-filters">
        <label>Price<select value={price} onChange={e=>setPrice(e.target.value)}><option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option></select></label>
        <label>Date<select value={when} onChange={e=>setWhen(e.target.value)}><option value="">Any date</option><option value="7">Next 7 days</option><option value="30">Next 30 days</option></select></label>
        <label>Vibe<select value={vibe} onChange={e=>setVibe(e.target.value)}><option value="">Any vibe</option>{vibes.map(v=><option key={v}>{v}</option>)}</select></label>
        <button className="btn outline" onClick={resetExtra}>Reset filters</button>
      </div>}
      {displayed.length?<div className="cards">{displayed.map(event=><EventTile key={event.id} event={event}/>)}</div>:
        <Empty title="No matching events"><button className="btn outline" onClick={()=>{setCity('');setCategory('All events');setSearch('');resetExtra()}}>Clear filters <ArrowRight aria-hidden="true"/></button></Empty>}
    </section>
  </main>
}