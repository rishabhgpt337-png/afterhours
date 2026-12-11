'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { action } from '@/lib/client'
import type { User } from '@/lib/auth'
import { Button,Status,useTask } from './ui'
export function Profile({user,demo,authFailed}:{user?:User;demo:boolean;authFailed?:boolean}){
  const task=useTask()
  const router=useRouter()
  return <main className="page subpage stack"><div><h1>{user?'Your profile':'Sign in'}</h1>{demo&&<p>Local demo account</p>}</div>
  {authFailed&&!user&&!task.notice&&<Status text="Sign-in failed or expired. Please try again."/>}
  {user?<><form className="panel stack" onSubmit={event=>{event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));task.run(async()=>{await action('profile',data);task.setNotice('Profile saved.');router.refresh()})}}>
    {user.avatar&&<img src={user.avatar} className="avatar" alt="Your profile photo"/>}
    <div className="grid2"><label>Name<input name="name" defaultValue={user.name} required maxLength={80}/></label><label>City<input name="city" defaultValue={user.city??''} maxLength={80}/></label>
    <label>Instagram<input name="instagram" defaultValue={user.instagram??''} maxLength={80}/></label><label>Avatar URL<input name="avatar" type="url" defaultValue={user.avatar??''}/></label></div>
    <label>Bio<textarea name="bio" defaultValue={user.bio??''} maxLength={400}/></label><Button className="accent" disabled={task.busy}>Save profile</Button>
    </form><div className="row"><Link className="btn outline" href="/host">Host dashboard</Link>{user.role==='admin'&&<Link className="btn outline" href="/admin">Admin panel</Link>}
    {!demo&&<Button onClick={()=>task.run(async()=>{await action('logout');localStorage.removeItem('afterhours:offline-tickets:v1');location.reload()})}>Sign out</Button>}</div></>:
  <form className="panel stack" onSubmit={event=>{event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));task.run(async()=>{await action(data.token?'otp':'email',data);if(data.token) location.reload();else task.setNotice('Check your email for a sign-in link or code.')})}}>
    <label>Email address<input type="email" name="email" required autoComplete="email"/></label><label>Email code, if received<input name="token" inputMode="numeric" autoComplete="one-time-code"/></label>
    <div className="row"><Button className="accent" disabled={task.busy}>Continue with email</Button>
    <Button type="button" disabled={task.busy} onClick={()=>task.run(async()=>{const {url}=await action<{url:string}>('google');location.assign(url)})}>Continue with Google</Button></div></form>}
    <Status text={task.notice}/>
  </main>
}