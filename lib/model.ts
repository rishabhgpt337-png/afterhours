export type EventCard={id:string;title:string;description:string;category:string;cover:string;starts_at:string;city:string;area:string;capacity:number;age:number;approval:boolean;tags:string[];host_id:string;host:string;host_bio:string;host_rating:number|null;price:number;remaining:number;status:string;refund_bps:number}
export type Tier={id:string;name:string;price:number;quantity:number;remaining:number}
export type Ticket={id:string;title:string;starts_at:string;area:string;address:string;city:string;checked_in_at:string|null;qr:string;code:string}
export const categories=['Music','Food & Drink','Games','Creative','Community','House Party']
export const vibes=['High energy','Intimate','Low-key','Outdoors']
export const money=(paise:number)=>paise ? new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:paise%100?2:0}).format(paise/100) : 'Free'
export const dateLabel=(date:string,short=false)=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'short',month:'short',day:'numeric',...(!short&&{hour:'numeric',minute:'2-digit'})}).format(new Date(date))