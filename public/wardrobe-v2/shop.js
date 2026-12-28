/* Fitting room. The try-on is local and private. Buying, wearing and toys go only through the callbacks
   the game passes in (`actions`): this module itself never calls payment, inventory or bot APIs. */
import { mountCat } from '../cat-live.js';
import { visibleGear, thumbnail } from './render.js';
import { choices as v3Choices, categories } from './preview-data.js';
import { NB_CHOICES } from '../wardrobe-nb/catalog.js';
import { nbSrc } from '../wardrobe-nb/art.js';
import { LOOKS } from './looks.js';
import { ITEMS } from '../shared.js';

const choices=[...NB_CHOICES,...v3Choices]; // the new pictures come first in every section
const isNbId=id=>id.startsWith('nb_');

// Price pictures instead of «мон.» and a black «★»: a gold coin and a Telegram-style gold star.
const COIN='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="17" r="14" fill="#c8811c"/><circle cx="16" cy="15" r="14" fill="#ffc83a"/><circle cx="16" cy="15" r="10.5" fill="#ffdc6a" stroke="#e39b22" stroke-width="2"/><path d="M11 12.5c0-2 2.3-3.4 5-3.4s5 1.4 5 3.4" fill="none" stroke="#fff3b8" stroke-width="2.2" stroke-linecap="round"/><path d="M16 10.5v9" stroke="#d48a1d" stroke-width="2.6" stroke-linecap="round"/></svg>');
const STAR='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#ff9f1a"/></linearGradient></defs><path d="M16 2.5l4.1 8.6 9.4 1.2-6.9 6.5 1.8 9.3L16 23.6l-8.4 4.5 1.8-9.3-6.9-6.5 9.4-1.2z" fill="url(#g)" stroke="#d9771a" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 11.5l2.6-.4" stroke="#fff6c4" stroke-width="2" stroke-linecap="round"/></svg>');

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
 css.textContent=
  ':host{display:block;color:#382640;font:14px/1.3 system-ui,sans-serif}*{box-sizing:border-box}button,select{min-width:0;background:#f6f3f7;color:inherit;font:inherit;border:1px solid #e4dceb;border-radius:13px;padding:9px;cursor:pointer}button[aria-pressed=true]{background:#fcf1e5;border-color:#ad4072;box-shadow:inset 0 0 0 1px #ad4072}'+
  '.top{display:flex;justify-content:space-between;align-items:center;gap:6px}.top b{font-size:17px}.top button{font-size:13px}.hero{height:clamp(108px,24vh,195px);position:relative;text-align:center;background:linear-gradient(160deg,#fff6e1,#f5effa);border-radius:16px;margin:6px 0;overflow:hidden}.hero svg{height:100%;width:100%}.hero img{position:absolute;left:63%;bottom:6%;height:31%}.choices{display:grid;grid-template-columns:1.3fr 1fr;gap:5px;margin:6px 0}.grid{max-height:30vh;display:grid;grid-template-columns:repeat(auto-fit,minmax(102px,1fr));gap:6px;overflow-y:auto;padding:1px 2px 10px;overscroll-behavior:contain}'+
  '.card{display:flex;flex-direction:column;align-items:center;gap:3px;overflow-wrap:anywhere;min-height:107px;font-size:12px}.card img{width:74px;height:58px;object-fit:contain}.card span{font-size:11px;color:#62526d;margin-top:auto}.name{font-weight:620;min-height:20px;text-align:center;overflow-wrap:anywhere}.note{text-align:center;color:#775274;font-size:12px;margin-top:4px}.colors{display:flex;justify-content:center;gap:5px;margin:5px 0}.colors img{width:38px;height:35px;object-fit:contain}.colors button{padding:3px 5px;flex:0 1 57px}.close{background:#884469;color:#fff}.tools{display:grid;grid-template-columns:1fr auto;gap:5px;margin:6px 0}.tools input{min-width:0;border:1px solid #e4dceb;border-radius:13px;padding:9px;font:inherit}.deal{background:#fff8ef;border:1px solid #f0d9c0;border-radius:14px;padding:8px 10px;margin:6px 0;font-size:13px}.deal b{display:block}.deal .row{display:flex;gap:6px;margin-top:6px}.deal .row button{flex:1}.buy{background:#ad4072;color:#fff}.card.mine::after{content:"✓";position:absolute;margin:-4px 0 0 70px;color:#2f8a57;font-weight:800}.card{position:relative}.look{width:100%;margin:4px 0}.price{display:inline-flex;align-items:center;gap:3px;vertical-align:middle;font-weight:700}.price img{width:1.15em;height:1.15em;display:block}.card .price{font-size:12px;color:#62526d;margin-top:auto}.buy .price img{filter:drop-shadow(0 0 1px #fff8)}';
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
 const actor=add('div'),raise=add('button','Поднять лапу'),mode=add('select'),moves=add('div','','choices')
 actor.style.cssText='position:absolute;inset:0;touch-action:pan-y'
 mode.setAttribute('aria-label','Поза питомца')
 for(const [key,name] of Object.entries({idle:'Покой',want:'Просьба',happy:'Радость',play:'Игра',eat:'Еда',sleep:'Сон',pet:'Ласка',litter:'Лоток'}))mode.add(new Option(name,key))
 raise.style.cssText='color:white;background:#385849;font-size:13px'
 moves.append(raise,mode)
 hero.append(actor)
 const tools=add('div','','tools'),search=add('input'),mine=add('button','Мои вещи'),look=add('select','','look'),deal=add('div','','deal');
 search.type='search';search.placeholder='Поиск: «матроска», «мята»…';search.setAttribute('aria-label','Поиск');
 mine.setAttribute('aria-pressed','false');
 look.setAttribute('aria-label','Готовый образ');
 look.add(new Option('Мой питомец',''));
 for(const [i,x] of LOOKS.entries())look.add(new Option('№'+x.number+' '+x.title+' · '+x.breed+' · '+x.price+(x.currency==='coins'?' 🪙':' ⭐'),String(i)));
 tools.append(search,mine);deal.hidden=true;
 root.append(css,top,hero,moves,label,colors,deal,filters,tools,grid,note);
 if(actions.devLooks!==false)root.insertBefore(look,hero);
 let preset=null; // a gallery look is applied to a local copy of the cat only
 const shown=()=>preset?{...pet,look:undefined,big:undefined,...preset.pet,status:'alive'}:pet; // the look comes from the breed, as in the gallery
 const fits=x=>x.gender==='any'||x.gender===shown().gender;
 const has=x=>x.slot==='toy'?(pet.toys?.[x.id]===-1||pet.toys?.[x.id]>0):!!pet.items?.includes(x.id);
 let data=choices.filter(fits);
 const cost=x=>!x.price?'Игрушка':x.currency==='coins'?x.price+' монет':x.price+' звёзд'; // words: for screen readers
 const coinOf=c=>c==='coins'?COIN:STAR;
 // a price as a picture and a number
 const price=(n,currency)=>{const w=add('span','','price');const i=add('img');i.src=coinOf(currency);i.alt=currency==='coins'?'монет':'звёзд';w.append(String(n),i);return w};
 const priceOf=x=>!x.price?add('span','Игрушка'):price(x.price,x.currency);
 const image=x=>{
   const n=add('img');n.alt='';n.loading='lazy';
   n.src=isNbId(x.id)?nbSrc(x.id):x.slot==='toy'?new URL('./svg/toys/'+x.id+'.svg',import.meta.url).href:
     'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(thumbnail(x.id));
   return n;
 };
 const serial=Math.random().toString(36).slice(2);
 const live=mountCat(actor,{...shown(),sleeping:false,emotion:null,equipped:eq},{prefix:'try'+serial,onStroke(){},onError(){note.textContent='Поза недоступна. Попробуйте ещё раз.'}});
 const pause=()=>live.pause(document.hidden)
 document.addEventListener('visibilitychange',pause)
 let stopped=false;
 function dispose(){
  if(stopped)return
  stopped=true
  document.removeEventListener('visibilitychange',pause)
  live.destroy()
  root.replaceChildren()
 }
 function move(){
   const pose=mode.value;
   live.update({...shown(),sleeping:pose==='sleep',emotion:null,equipped:eq},pose)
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
 function offer(){
   deal.replaceChildren();deal.hidden=!picked||!actions.buy;
   if(deal.hidden)return;
   const x=picked,owned=has(x),row=add('div','','row');
   if(preset){deal.append(add('b','Это образ из галереи: здесь только примерка. Вернитесь к своему питомцу, чтобы купить.'));return}
   if(x.slot==='toy'&&(owned||!x.price)){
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
   const blocked=x.slot!=='toy'&&visibleGear({...pet.equipped,[x.slot]:x.id})[x.slot]!==x.id;
   const art=x.slot==='toy'||isNbId(x.id)||thumbnail(x.id);
   {const head=add('b');head.append(x.name+' · ',priceOf(x),' → '+pet.name);deal.append(head)}
   if(replaced)deal.append(add('div','Заменит: '+replaced));
   if(hidden.length)deal.append(add('div','Скроет под костюмом: '+hidden.join(', ')));
   if(owned){
     const b=add('button',worn?'Снять':'Надеть',worn?'':'buy');
     b.disabled=!worn&&blocked;
     b.onclick=()=>run(()=>actions.equip(x.id,!worn),worn?'Снято':'Надето');
     row.append(b);
   }else{
     const b=add('button','','buy');b.append('Купить за ',price(x.price,x.currency));b.setAttribute('aria-label','Купить за '+cost(x));
     const why=blocked?'Костюм закрывает это место':!art?'Рисунок не загрузился':x.currency==='coins'&&pet.coins<x.price?'Не хватает монет':'';
     b.disabled=!!why;if(why)deal.append(add('div',why));
     b.onclick=()=>{b.disabled=true;run(()=>actions.buy(x.id,x.currency),'Куплено')};
     row.append(b);
   }
   const undo=add('button','Отмена');undo.onclick=()=>{eq={...pet.equipped};picked=null;under=null;list();note.textContent='Примерка отменена.'};
   row.append(undo);deal.append(row);
 }
 async function run(fn,done){
   try{
     const next=await fn();
     if(stopped)return;
     if(next)pet=next;
     eq={...pet.equipped};under=null;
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
