'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowUpRight, Compass, Plus, Ticket, UserRound } from 'lucide-react'
import { useEffect } from 'react'

const links=[
  {href:'/',label:'Explore',Icon:Compass},
  {href:'/create',label:'Create',Icon:Plus},
  {href:'/tickets',label:'My Tickets',Icon:Ticket},
  {href:'/profile',label:'Profile',Icon:UserRound}
]

export function Shell({children}:{children:React.ReactNode}){
  const path=usePathname()
  useEffect(()=>{if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{})},[])
  return <div className="shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar">
      <Link className="brand" href="/"><Ticket aria-hidden="true"/> <span>afterhours</span></Link>
      <nav aria-label="Primary" className="nav">{links.map(({href,label,Icon})=>{
        const current=href==='/'?path==='/'||path.startsWith('/event/'):path.startsWith(href)
        return <Link key={href} href={href} aria-current={current?'page':undefined}><Icon aria-hidden="true"/><span>{label}</span></Link>
      })}</nav>
      <div className="sidebar-footer"><Link href="/host" aria-current={path==='/host'?'page':undefined}><span>Host dashboard</span><ArrowUpRight aria-hidden="true"/></Link></div>
    </aside>
    <div className="workspace" id="main-content" tabIndex={-1}>{children}</div>
  </div>
}