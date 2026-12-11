const key='afterhours:offline-tickets:v1';
const list=document.querySelector('#tickets');
const clear=document.querySelector('#clear');
function render(){
  list.replaceChildren();
  let tickets=[];
  try{tickets=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
  clear.hidden=!tickets.length;
  if(!tickets.length) list.textContent='No tickets saved on this device.';
  for(const ticket of tickets){
    const article=document.createElement('article');
    for(const [tag,text] of [['h2',ticket.title],['p',new Date(ticket.starts_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})],['p',ticket.address]]){
      const element=document.createElement(tag);element.textContent=text;article.append(element);
    }
    if(/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(ticket.qr)){
      const image=new Image();image.src=ticket.qr;image.alt='Entry QR code';article.append(image);
    }
    list.append(article);
  }
}
clear.addEventListener('click',()=>{localStorage.removeItem(key);render()});
render();