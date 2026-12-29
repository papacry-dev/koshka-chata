/* Fitting room. The try-on is local and private. Buying, wearing and toys go only through the callbacks
   the game passes in (`actions`): this module itself never calls payment, inventory or bot APIs. */
import { mountCat } from '../cat-live.js';
import { visibleGear, thumbnail } from './render.js';
import { choices, categories } from './preview-data.js';
import { LOOKS } from './looks.js';
import { ITEMS, rewardLevel } from '../shared.js';

// Price pictures instead of «мон.» and a black «★»: a gold coin and a Telegram-style gold star.
const COIN='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="17" r="14" fill="#c8811c"/><circle cx="16" cy="15" r="14" fill="#ffc83a"/><circle cx="16" cy="15" r="10.5" fill="#ffdc6a" stroke="#e39b22" stroke-width="2"/><path d="M11 12.5c0-2 2.3-3.4 5-3.4s5 1.4 5 3.4" fill="none" stroke="#fff3b8" stroke-width="2.2" stroke-linecap="round"/><path d="M16 10.5v9" stroke="#d48a1d" stroke-width="2.6" stroke-linecap="round"/></svg>');
const STAR='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#ff9f1a"/></linearGradient></defs><path d="M16 2.5l4.1 8.6 9.4 1.2-6.9 6.5 1.8 9.3L16 23.6l-8.4 4.5 1.8-9.3-6.9-6.5 9.4-1.2z" fill="url(#g)" stroke="#d9771a" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 11.5l2.6-.4" stroke="#fff6c4" stroke-width="2" stroke-linecap="round"/></svg>');

const SURPRISE_MS=2500; // a thing just put on: how long the cat in the fitting room looks surprised

export function mountWardrobePreview(target,own,close,actions={}){
 if(!target || own?.status!=='alive')return;
 let pet=own;
 const root=target.attachShadow({mode:'open'});
 const add=(name,text,cls)=>{
   const n=document.createElement(name);
   if(text)n.textContent=text;
   if(cls)n.className=cls;
   if(name==='button')n.type='button';
   return n;
 };
 const css=add('style');
// In the game's own style (public/style.css .btn): rounded, a pressed-down shadow, the coral→pink gradient.
 css.textContent=
  '[hidden]{display:none!important}:host{display:flex;flex-direction:column;height:100%;min-height:0;color:#2b2d42;font:14px/1.3 ui-rounded,"SF Pro Rounded",-apple-system,system-ui,sans-serif}*{box-sizing:border-box}'+
  'button,select,input{font:inherit;color:inherit;min-width:0}'+
  'button,select{cursor:pointer;border:2px solid #f0e6da;background:#fff;border-radius:14px;padding:8px 10px;font-weight:800;box-shadow:0 3px 0 #e5d8c8;transition:transform .08s}'+
  'button:active{transform:translateY(2px);box-shadow:0 1px 0 #e5d8c8}button:disabled{opacity:.45;filter:grayscale(.6);transform:none}'+
  'select{appearance:none;-webkit-appearance:none;padding-right:28px;background:#fff url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 8%27%3E%3Cpath d=%27M1 1l5 5 5-5%27 fill=%27none%27 stroke=%27%23ff4d8d%27 stroke-width=%272.4%27 stroke-linecap=%27round%27/%3E%3C/svg%3E") no-repeat right 10px center/12px 8px}'+
  'button[aria-pressed=true]{border-color:#ff4d8d;background:#fff0f6;box-shadow:0 3px 0 #f3b5cc}'+
  '.buy,.close{background:linear-gradient(135deg,#ff7a59,#ff4d8d);color:#fff;border:0;box-shadow:0 4px 0 #c43b6b}'+
  '.cartbtn{background:linear-gradient(135deg,#ffc83d,#ff9f1c);color:#5a3300;border:0;box-shadow:0 4px 0 #d17a00}'+
  '.green{background:linear-gradient(135deg,#3ad29f,#20a87e);color:#fff;border:0;box-shadow:0 4px 0 #13855f}'+
  '.top{display:flex;justify-content:space-between;align-items:center;gap:6px;flex:0 0 auto}.top b{font-size:18px;font-weight:900}.top button{font-size:13px;min-height:44px}'+
  '.hero{flex:0 0 auto;height:clamp(110px,22vh,180px);position:relative;text-align:center;background:linear-gradient(160deg,#fff6e1,#ffeef5);border-radius:18px;margin:6px 0;overflow:hidden}.hero svg{height:100%;width:100%}.hero img{position:absolute;left:63%;bottom:6%;height:31%}'+
  '.poses{position:absolute;left:6px;right:6px;bottom:6px;display:flex;justify-content:space-between;gap:6px;pointer-events:none}.poses>*{pointer-events:auto;min-height:44px;font-size:12px;padding:5px 9px;border-radius:12px;background-color:#ffffffd9}.poses .raise{background:linear-gradient(135deg,#3ad29f,#20a87e);color:#fff;border:0;box-shadow:0 3px 0 #13855f}'+
  '.choices{display:grid;grid-template-columns:1.3fr 1fr;gap:6px;margin:4px 0;flex:0 0 auto}'+
  '.grid{flex:1 1 auto;min-height:150px;display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));grid-auto-rows:max-content;align-content:start;gap:8px;overflow-y:auto;padding:4px 2px 10px;overscroll-behavior:contain}'+
  // a card grows with its name (two lines at most), the price always stays inside the card;
  // rows take the tallest card and the name never shrinks, else the second word is cut (PR #45)
  '.card{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:3px;min-height:118px;height:auto;padding:8px 6px 10px;font-size:12px;border-radius:16px;overflow:hidden}.card img{width:72px;height:56px;object-fit:contain;flex:none}.card>b{flex:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.15;text-align:center;hyphens:auto;overflow-wrap:normal}.card span{font-size:11px;color:#62526d;margin-top:auto}'+
  '.name{font-weight:800;min-height:20px;text-align:center;overflow-wrap:anywhere;flex:0 0 auto}.note{text-align:center;color:#8d8fa3;font-size:12px;margin-top:4px;flex:0 0 auto}'+
  '.colors{display:flex;justify-content:center;gap:6px;margin:4px 0;flex:0 0 auto}.colors img{width:36px;height:32px;object-fit:contain}.colors button{padding:3px 5px;flex:0 1 56px}'+
  '.tools{display:grid;grid-template-columns:1fr auto;gap:6px;margin:4px 0;flex:0 0 auto}.tools input{border:2px solid #f0e6da;border-radius:14px;padding:8px 10px;background:#fff}'+
  '.deal{flex:0 0 auto;background:#fff8ef;border:2px solid #f6dfc4;border-radius:16px;padding:8px 10px;margin:4px 0;font-size:13px}.deal b{display:block}.deal .row{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}.deal .row button{flex:1 1 30%}'+
  '.cartlist{list-style:none;margin:6px 0 0;padding:0;max-height:22vh;overflow-y:auto}.cartlist li{display:flex;align-items:center;gap:6px;padding:3px 0;border-bottom:1px dashed #f0e6da}.cartlist li span:first-child{flex:1}.cartlist button{padding:2px 8px;box-shadow:none}'+
  '.cartbar{flex:0 0 auto;display:flex;align-items:center;gap:8px;margin-top:6px;padding:6px 6px 6px 12px;border-radius:16px;background:#fff3c4;font-weight:800}.cartbar .sum{flex:1;display:flex;gap:8px;align-items:center}'+
  '.card.mine::after{content:"✓";position:absolute;margin:-4px 0 0 70px;color:#2f8a57;font-weight:800}.card{position:relative}.look{width:100%;margin:4px 0;flex:0 0 auto}'+
  '.price{display:inline-flex;align-items:center;gap:3px;vertical-align:middle;font-weight:800}.price img{width:1.15em;height:1.15em;display:block}.card .price{font-size:12px;color:#62526d;margin-top:auto}';
 let eq={...pet.equipped},under=null,section='hats',picked=null,toy=null;
 const label=add('div','','name'),hero=add('div','','hero'),grid=add('div','','grid'),colors=add('div','','colors');
 const top=add('div','','top'),quit=add('button','Готово','close'),reset=add('button','Сбросить');
 const coin=add('select'),tabs=add('select'),filters=add('div','','choices'),note=add('div','Примерка видна только вам.','note');
 label.setAttribute('aria-live','polite');
 tabs.setAttribute('aria-label','Раздел');coin.setAttribute('aria-label','Валюта');
 for(const [id,name] of Object.entries(categories))tabs.add(new Option(name,id));
 tabs.value=section;
 for(const [name,id] of [['Все цены',''],['Монеты','coins'],['Stars','XTR']])coin.add(new Option(name,id));
 top.append(add('b','Примерка'),reset,quit);filters.append(tabs,coin);
 const actor=add('div'),raise=add('button','🐾 Поднять лапу','raise'),mode=add('select'),moves=add('div','','poses')
 actor.style.cssText='position:absolute;inset:0;touch-action:pan-y'
 mode.setAttribute('aria-label','Поза питомца')
 for(const [key,name] of Object.entries({idle:'Покой',want:'Просьба',happy:'Радость',play:'Игра',eat:'Еда',sleep:'Сон',pet:'Ласка',litter:'Лоток'}))mode.add(new Option(name,key))
 moves.append(raise,mode)
 hero.append(actor,moves) // pose controls sit on the picture: more room for the things below
 const tools=add('div','','tools'),search=add('input'),mine=add('button','Мои вещи'),look=add('select','','look'),deal=add('div','','deal');
 search.type='search';search.placeholder='Поиск: «матроска», «мята»…';search.setAttribute('aria-label','Поиск');
 mine.setAttribute('aria-pressed','false');
 look.setAttribute('aria-label','Готовый образ');
 look.add(new Option('Мой питомец',''));
 for(const [i,x] of LOOKS.entries())look.add(new Option('№'+x.number+' '+x.title+' · '+x.breed+' · '+x.price+(x.currency==='coins'?' 🪙':' ⭐'),String(i)));
 tools.append(search,mine);deal.hidden=true;
 const cartbar=add('div','','cartbar');cartbar.hidden=true;
 root.append(css,top,hero,label,colors,deal,filters,tools,grid,cartbar,note);
 if(actions.devLooks!==false)root.insertBefore(look,hero);
 let preset=null; // a gallery look is applied to a local copy of the cat only
 const shown=()=>preset?{...pet,look:undefined,big:undefined,...preset.pet,status:'alive'}:pet; // the look comes from the breed, as in the gallery
 const fits=x=>x.gender==='any'||x.gender===shown().gender;
 const has=x=>x.slot==='toy'?(pet.toys?.[x.id]===-1||pet.toys?.[x.id]>0):!!pet.items?.includes(x.id);
 let data=choices.filter(fits);
 // 🛒 Корзина: several things picked, then bought in one go. Kept on this phone for this cat.
 const byId=id=>choices.find(c=>c.id===id);
 const cartKey='wd-cart:'+pet.id;
 let cart=[];try{cart=JSON.parse(localStorage.getItem(cartKey)||'[]').filter(id=>byId(id)&&!has(byId(id)))}catch{}
 let showCart=false;
 const cost=x=>!x.price?'Игрушка':x.currency==='coins'?x.price+' монет':x.price+' звёзд'; // words: for screen readers
 const coinOf=c=>c==='coins'?COIN:STAR;
 // a price as a picture and a number
 const price=(n,currency)=>{const w=add('span','','price');const i=add('img');i.src=coinOf(currency);i.alt=currency==='coins'?'монет':'звёзд';w.append(String(n),i);return w};
 const priceOf=x=>rewardLevel(x.id)?add('span','🏆 ур. '+rewardLevel(x.id),'price'):!x.price?add('span','Игрушка'):price(x.price,x.currency); // a level reward is not sold
 const image=x=>{
   const n=add('img');n.alt='';n.loading='lazy';
   n.src=x.slot==='toy'?new URL('./svg/toys/'+x.id+'.svg',import.meta.url).href:
     'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(thumbnail(x.id));
   return n;
 };
 const serial=Math.random().toString(36).slice(2);
 const live=mountCat(actor,{...shown(),sleeping:false,emotion:null,equipped:eq},{prefix:'try'+serial,onStroke(){},onError(){note.textContent='Поза недоступна. Попробуйте ещё раз.'}});
 const pause=()=>live.pause(document.hidden)
 document.addEventListener('visibilitychange',pause)
 let stopped=false;
 let surprisedUntil=0,surpriseTimer; // a thing has just gone on: wide eyes for a moment
 function dispose(){
  if(stopped)return
  stopped=true
  clearTimeout(surpriseTimer)
  document.removeEventListener('visibilitychange',pause)
  live.destroy()
  root.replaceChildren()
 }
 function surprise(){
   surprisedUntil=Date.now()+SURPRISE_MS;
   clearTimeout(surpriseTimer);surpriseTimer=setTimeout(()=>{if(!stopped)move()},SURPRISE_MS);
 }
 function move(){
   const pose=mode.value;
   const emotion=pose!=='sleep'&&Date.now()<surprisedUntil?'surprised':null;
   live.update({...shown(),sleeping:pose==='sleep',emotion:null,equipped:eq},pose,emotion)
   raise.textContent=pose==='want'?'Опустить лапу':'Поднять лапу'
   raise.setAttribute('aria-pressed',String(pose==='want'))
 }
 mode.onchange=move
 raise.onclick=()=>{mode.value=mode.value==='want'?'idle':'want';move()}
 function paint(){
   move()
   hero.querySelector('img')?.remove()
   if(toy){const t=image(toy);t.loading='eager';t.alt=toy.name;hero.append(t)}
   if(picked)label.replaceChildren(picked.name+' · ',priceOf(picked));else label.textContent='Выберите вещь или игрушку';
   colors.replaceChildren();
   if(picked&&picked.slot!=='toy'){
     for(const x of data.filter(v=>v.model===picked.model)){
       const b=add('button');
       b.title=x.name;b.setAttribute('aria-label',x.name+' · '+cost(x));
       b.setAttribute('aria-pressed',String(x.id===picked.id));b.append(image(x));
       b.onclick=()=>choose(x);colors.append(b);
     }
   }
   for(const b of grid.children)b.setAttribute('aria-pressed',String(b.dataset.model===picked?.model));
   offer();
 }
 // What the buyer sees before confirming: the try-on on the cat, price, currency, who gets it, what it hides or replaces.
 function sums(ids){const t={coins:0,XTR:0};for(const id of ids){const x=byId(id);if(x)t[x.currency]+=x.price}return t}
 function drawCart(){
   cart=cart.filter(id=>byId(id)&&!has(byId(id)));
   try{localStorage.setItem(cartKey,JSON.stringify(cart))}catch{}
   cartbar.replaceChildren();cartbar.hidden=!cart.length||!actions.buy||!!preset;
   if(cartbar.hidden)return;
   const t=sums(cart),sum=add('span','','sum');sum.append('🛒 '+cart.length);
   if(t.coins)sum.append(price(t.coins,'coins'));if(t.XTR)sum.append(price(t.XTR,'XTR'));
   const open=add('button',showCart?'Скрыть':'Корзина','cartbtn');open.onclick=()=>{showCart=!showCart;paint()};
   cartbar.append(sum,open);
 }
 function cartView(){
   deal.replaceChildren();deal.hidden=false;
   deal.append(add('b','🛒 Корзина → '+pet.name));
   const ul=add('ul','','cartlist');
   for(const id of cart){const x=byId(id),li=add('li'),del=add('button','✕');li.append(add('span',x.name),priceOf(x),del);
     del.setAttribute('aria-label','Убрать '+x.name);del.onclick=()=>{cart=cart.filter(c=>c!==id);if(!cart.length)showCart=false;paint()};ul.append(li)}
   deal.append(ul);
   const t=sums(cart),row=add('div','','row');
   const tryAll=add('button','Примерить всё');tryAll.onclick=()=>{eq={...pet.equipped};for(const id of cart)eq[byId(id).slot]=id;picked=null;note.textContent='Примерка всей корзины.';move()};
   const buyAll=add('button','','buy');buyAll.append('Купить всё');
   if(t.XTR&&!t.coins)buyAll.append(' · ',price(t.XTR,'XTR'));else if(t.coins)buyAll.append(' · ',price(t.coins,'coins'));
   const lack=t.coins>pet.coins;buyAll.disabled=lack;if(lack)deal.append(add('div','Не хватает монет на всю корзину'));
   if(t.XTR)deal.append(add('div','Вещи за звёзды оплачиваются по очереди, каждая своим счётом'));
   buyAll.onclick=()=>buyCart(buyAll);
   row.append(tryAll,buyAll);deal.append(row);
 }
 async function buyCart(btn){
   btn.disabled=true;let n=0;
   // coins first (one tap, no payment window), then each Stars thing
   const order=[...cart].sort((a,b)=>(byId(a).currency==='coins'?0:1)-(byId(b).currency==='coins'?0:1));
   for(const id of order){
     const x=byId(id);if(!x||has(x))continue;
     try{const next=await actions.buy(id,x.currency);if(stopped)return;if(next)pet=next;n++;cart=cart.filter(c=>c!==id)}
     catch(e){if(!stopped)note.textContent=(n?'Куплено: '+n+'. ':'')+(e?.message||'Не получилось');break}
   }
   if(stopped)return;
   if(!cart.length){showCart=false;note.textContent='Куплено: '+n+' 🎉'}
   if(n)surprise(); // the bought things are on her now
   eq={...pet.equipped};under=null;list();
 }
 function offer(){
   drawCart();
   if(showCart&&cart.length&&!preset&&actions.buy)return cartView();
   deal.replaceChildren();deal.hidden=!picked||!actions.buy;
   if(deal.hidden)return;
   const x=picked,owned=has(x),row=add('div','','row');
   if(preset){deal.append(add('b','Это образ из галереи: здесь только примерка. Вернитесь к своему питомцу, чтобы купить.'));return}
   if(x.slot==='toy'){
     if(!owned){deal.append(add('b',x.name),add('span',actions.devToys?'В DEV игрушки выдаёт кнопка «Все игрушки».':'Скоро в магазине'))}
     else{
       const on=pet.activeToy===x.id,b=add('button',on?'Играет с ней':'Играть с этой игрушкой',on?'':'buy');
       b.disabled=on;b.onclick=()=>run(()=>actions.toy(x.id),'Игрушка выбрана');
       row.append(b);deal.append(add('b',x.name),row);
     }
     if(actions.devToys){const all=add('button','Все игрушки (DEV)');all.onclick=()=>run(()=>actions.devToys(),'50 игрушек у питомца');row.append(all);if(!row.isConnected)deal.append(row)}
     return;
   }
   const worn=pet.equipped?.[x.slot]===x.id;
   const nameOf=id=>choices.find(c=>c.id===id)?.name||ITEMS[id]?.name||'другая вещь';
   const replaced=pet.equipped?.[x.slot]&&!worn?nameOf(pet.equipped[x.slot]):null;
   const hidden=Object.keys(pet.equipped||{}).filter(k=>visibleGear({...pet.equipped,[x.slot]:x.id})[k]===undefined&&k!==x.slot)
     .map(k=>nameOf(pet.equipped[k]));
   const blocked=visibleGear({...pet.equipped,[x.slot]:x.id})[x.slot]!==x.id;
   const art=x.slot==='toy'||thumbnail(x.id);
   {const head=add('b');head.append(x.name+' · ',priceOf(x),' → '+pet.name);deal.append(head)}
   if(replaced)deal.append(add('div','Заменит: '+replaced));
   if(hidden.length)deal.append(add('div','Скроет под костюмом: '+hidden.join(', ')));
   if(owned){
     const b=add('button',worn?'Снять':'Надеть',worn?'':'buy');
     b.disabled=!worn&&blocked;
     b.onclick=()=>run(()=>actions.equip(x.id,!worn),worn?'Снято':'Надето',!worn);
     row.append(b);
   }else if(rewardLevel(x.id)){
     deal.append(add('div','Награда за '+rewardLevel(x.id)+'-й уровень тапов — её не купить. Тапайте кошку всем чатом!'));
   }else{
     const b=add('button','','buy');b.append('Купить за ',price(x.price,x.currency));b.setAttribute('aria-label','Купить за '+cost(x));
     const why=blocked?'Костюм закрывает это место':!art?'Рисунок не загрузился':x.currency==='coins'&&pet.coins<x.price?'Не хватает монет':'';
     b.disabled=!!why;if(why)deal.append(add('div',why));
     b.onclick=()=>{b.disabled=true;run(()=>actions.buy(x.id,x.currency),'Куплено',true)}; // a bought thing goes on at once
     const inCart=cart.includes(x.id),c=add('button',inCart?'✓ В корзине':'🛒 В корзину','cartbtn');
     c.disabled=inCart||blocked||!art;
     // one thing per place: a new hat replaces the hat already in the basket
     c.onclick=()=>{cart=cart.filter(id=>byId(id).slot!==x.slot);cart.push(x.id);note.textContent='В корзине: '+cart.length;paint()};
     row.append(b,c);
   }
   const undo=add('button','Отмена');undo.style.flex='0 1 auto';undo.onclick=()=>{eq={...pet.equipped};picked=null;under=null;list();note.textContent='Примерка отменена.'};
   row.append(undo);deal.append(row);
 }
 async function run(fn,done,wornNow=false){
   try{
     const next=await fn();
     if(stopped)return;
     if(next)pet=next;
     eq={...pet.equipped};under=null;
     if(wornNow)surprise();
     note.textContent=done;list();
   }catch(e){if(!stopped){note.textContent=e?.message||'Не получилось';offer()}}
 }
 function choose(x){
   if(x.slot==='toy'){toy=x;note.textContent='Игрушка появится рядом с лапами.'}
   else{
     let message='';
     if(x.slot==='body'&&x.section==='costumes'&&!String(eq.body||'').startsWith('costumes_'))under=eq.body;
     if(x.slot==='body'&&x.section==='clothes')under=null;
     const next={...eq,[x.slot]:x.id};
     if(visibleGear(next)[x.slot]!==x.id){
       if(under)next.body=under;else delete next.body;
       under=null;message='Костюм снят на время примерки.';
     }
     eq=next;
     const effective=visibleGear(eq);
     if(Object.keys(eq).some(k=>!effective[k]))message='Костюм временно закрывает часть аксессуаров.';
     note.textContent=message||'Примерка видна только вам.';
   }
   picked=x;paint();
 }
 function list(){
   section=tabs.value;coin.disabled=section==='toys';
   const families=new Map();
   const q=search.value.trim().toLowerCase(),only=mine.getAttribute('aria-pressed')==='true';
   for(const x of data)if(x.section===section&&(coin.disabled||!coin.value||coin.value===x.currency)
     &&(!q||x.name.toLowerCase().includes(q))&&(!only||has(x))){
     if(!families.has(x.model))families.set(x.model,[]);
     families.get(x.model).push(x);
   }
   grid.replaceChildren();
   for(const [model,options] of families){
     const x=options.find(r=>r.id===picked?.id)||options.find(has)||options[0],b=add('button','',options.some(has)?'card mine':'card');
     b.dataset.model=model;
     b.append(image(x),add('b',x.name.split(' · ')[0]),priceOf(x));
     b.onclick=()=>choose(x);grid.append(b)
   }
   if(!grid.children.length)grid.append(add('div',only?'Здесь пока ничего нет':'Ничего не нашлось','note'));
   grid.scrollTop=0;paint();
 }
 search.oninput=()=>list();
 mine.onclick=()=>{mine.setAttribute('aria-pressed',String(mine.getAttribute('aria-pressed')!=='true'));list()};
 look.onchange=()=>{
   preset=look.value===''?null:LOOKS[Number(look.value)];
   eq={...(preset?preset.pet.equipped:pet.equipped)};under=null;picked=null;
   data=choices.filter(fits);
   mode.value=preset?.pose||'idle';
   note.textContent=preset?'№'+preset.number+' «'+preset.title+'»: '+preset.items.map(i=>i.name+' '+i.price).join(', ')+' · всего '+preset.price+(preset.currency==='coins'?' 🪙':' ⭐')+' · только примерка, без покупки':'Снова ваш питомец.';
   list();
 };
 const change=()=>{picked=null;list()};
 tabs.onchange=change;coin.onchange=change;
 reset.onclick=()=>{preset=null;look.value='';data=choices.filter(fits);eq={...pet.equipped};under=toy=picked=null;mode.value='idle';note.textContent='Исходный образ восстановлен.';list()};
 quit.onclick=()=>{dispose();close()};
 list();
 return dispose;
}
