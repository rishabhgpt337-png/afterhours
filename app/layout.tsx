import type { Metadata,Viewport } from 'next'
import { Shell } from '@/components/shell'
import './style.css'
const baseUrl=process.env.APP_URL||(process.env.VERCEL_URL?'https://'+process.env.VERCEL_URL:'http://localhost:3100')
export const metadata:Metadata={metadataBase:new URL(baseUrl),title:{default:'Afterhours — Small gatherings close to home',template:'%s · Afterhours'},description:'Find dinner clubs, game nights and rooftop get-togethers hosted by people in your city.',manifest:'/manifest.webmanifest',icons:{icon:'/icon-192.png'}}
export const viewport:Viewport={themeColor:[{media:'(prefers-color-scheme: light)',color:'#f7f4ee'},{media:'(prefers-color-scheme: dark)',color:'#1c1a17'}],width:'device-width',initialScale:1}
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en"><body><Shell>{children}</Shell></body></html>
}