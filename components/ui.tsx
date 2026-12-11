'use client'
import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
export { Button } from './ui/button'
export function useTask(){
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  async function run<T>(work:()=>Promise<T>){
    setBusy(true);setNotice('')
    try{return await work()}catch(error){setNotice(error instanceof Error?error.message:'Try again.')}
    finally{setBusy(false)}
  }
  return {busy,notice,setNotice,run}
}
export function Status({text}:{text:string}){return text?<p className="notice" role="status">{text}</p>:null}
export function Spinner(){return <LoaderCircle className="spinner" size={18}/>}
export function Empty({title,children}:{title:string;children:React.ReactNode}){return <div className="empty"><h2>{title}</h2>{children}</div>}