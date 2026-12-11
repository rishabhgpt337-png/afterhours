async function readJson(response:Response){
  const text=await response.text()
  if(!text) return {}
  try{return JSON.parse(text)}catch{return {}}
}
export async function action<T=Record<string,unknown>>(type:string,body:unknown={}):Promise<T>{
  const form=body instanceof FormData
  const response=await fetch('/api/action?type='+type,{method:'POST',headers:form?{}:{'Content-Type':'application/json'},body:form?body:JSON.stringify(body)})
  const data=await readJson(response) as {error?:string}&T
  if(!response.ok) throw new Error(data.error||'Action failed.')
  return data
}
type Checkout={state:string;key?:string;orderId?:string;amount?:number}
declare global { interface Window {Razorpay?:new (options:Record<string,unknown>)=>{open():void;on(name:string,listener:()=>void):void}} }
let loader:Promise<void>|undefined
export async function openCheckout(data:Checkout):Promise<string>{
  if(data.state==='confirmed') return 'Confirmed. Open My Tickets for your QR code.'
  if(data.state==='requested') return 'Request sent. Check My Tickets for approval.'
  if(data.state==='creating') return 'Checkout setup is pending. Try again or contact support.'
  if(!data.orderId||!data.key) throw new Error('Checkout is unavailable.')
  if(!window.Razorpay){
    loader??=new Promise<void>((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='https://checkout.razorpay.com/v1/checkout.js'
      script.onload=()=>resolve()
      script.onerror=()=>{loader=undefined;script.remove();reject(new Error('Could not load Razorpay Checkout.'))}
      document.head.appendChild(script)
    })
    await loader
  }
  return new Promise((resolve,reject)=>{
    const checkout=new window.Razorpay!({key:data.key,order_id:data.orderId,amount:data.amount,currency:'INR',name:'Afterhours',theme:{color:'#d5fa69'},
      handler:()=>resolve('Payment submitted. Your ticket appears after Razorpay verifies it.'),modal:{ondismiss:()=>resolve('Checkout closed. You can reopen it from My Tickets.')}})
    checkout.on('payment.failed',()=>reject(new Error('Razorpay reported a failed payment.')))
    checkout.open()
  })
}
export async function share(title:string,url:string){
  if(navigator.share){await navigator.share({title,url});return 'Shared.'}
  await navigator.clipboard.writeText(url)
  return 'Link copied.'
}