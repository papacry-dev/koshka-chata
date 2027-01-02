/* Fitting room. The try-on is local and private. Buying, wearing and toys go only through the callbacks
   the game passes in (`actions`): this module itself never calls payment, inventory or bot APIs.
   Messages («Куплено», payment errors) go to the game's toast, `actions.toast`.
   What does not need the DOM (tabs, a card's word, poses, trying on, the bottom) is in ./fitting.js. */
import { mountCat, catSVG, headAnchor, EMOTIONS } from '../cat-live.js';
import { visibleGear, thumbnail } from './render.js';
import { choices } from './preview-data.js';
import { LOOKS } from './looks.js';
import { ITEMS, rewardLevel } from '../shared.js';
import { SECTIONS, fittingTabs, tabOf, openTab, cardTag, nextPose, poseName, rewardNote, rewardStrip, REWARD_HINT, coinsShort, playAsk, PLAY_ASK, tryOn, swapOf, zoomView, bottomOf, basketTotals, buyAllLabel, ATELIER_CHOICES } from './fitting.js';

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
 const say=text=>{if(text)actions.toast?.(text)}; // the game's toast: over the sheet, never below the edge
 const css=add('style');
// In the game's own style (public/style.css .btn, .shop-tab, .coins): rounded, a pressed-down shadow, the coral→pink gradient.
// From the top: the title with my coins → the cat (pose and «видно только вам» in its corners) → the sections → the things →
// the picked thing or the basket at the bottom. The grid takes what is left, so nothing goes below the edge at 320 px.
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
  '.top{display:flex;align-items:center;gap:8px;flex:0 0 auto}.top b{flex:1;min-width:0;font-size:18px;font-weight:900}.top .close{font-size:13px;min-height:44px;padding:8px 14px}'+
  '.coins{background:#fff3c4;color:#8a6100;padding:6px 12px;border-radius:99px;font-weight:800;font-size:15px;white-space:nowrap;box-shadow:0 2px 0 #f2d77c}'+
  '.look{width:100%;margin:6px 0 0;flex:0 0 auto}'+
  '.hero{flex:0 0 auto;height:clamp(110px,22vh,180px);position:relative;text-align:center;background:linear-gradient(160deg,#fff6e1,#ffeef5);border-radius:18px;margin:6px 0;overflow:hidden}.hero svg{height:100%;width:100%}.hero img{position:absolute;left:63%;bottom:6%;height:31%}'+
  // close to a hat, glasses, a collar or a pendant (idea 31): the stage with the cat is scaled, a tap shows the whole cat and back
  '.stage{position:absolute;inset:0;transform-origin:0 0;transition:transform .35s ease}.hero.zoom{cursor:zoom-in}.hero.zoom.near{cursor:zoom-out}@media (prefers-reduced-motion:reduce){.stage{transition:none}}'+
  // the pose: one small chip in the corner, the finger gets 48 px (::before), the cat is not covered
  '.pose{position:absolute;right:8px;top:8px;min-height:36px;padding:4px 10px;border-radius:18px;font-size:12px;background:#ffffffd9;box-shadow:0 2px 0 #e5d8c8}.pose::before{content:"";position:absolute;inset:-6px}'+
  '.only{position:absolute;left:8px;bottom:8px;padding:3px 8px;border-radius:10px;background:#ffffffc7;color:#8d8fa3;font-size:11px;font-weight:800;pointer-events:none}'+
  '.tabs{flex:0 0 auto;position:relative;display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;padding:2px 2px 6px;margin:0 -2px;scrollbar-width:none;overscroll-behavior-x:contain}.tabs::-webkit-scrollbar{display:none}'+
  '.tab{flex:0 0 auto;position:relative;min-height:46px;min-width:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px 8px;font-size:11px;color:#6b6d82;box-shadow:0 3px 0 #efe3d4;white-space:nowrap;line-height:1.15}'+
  '.tab .em{font-size:19px;line-height:1.1}.tab[aria-pressed=true]{color:#c2185b;box-shadow:0 3px 0 #ffc2d8}'+
  '.tab i{position:absolute;top:3px;right:4px;width:8px;height:8px;border-radius:50%;background:#ff4d8d}'+
  '.tab small{position:absolute;left:50%;top:calc(100% - 4px);transform:translateX(-50%);font-size:9px;font-weight:800;color:#fff;background:#b9bccb;border-radius:6px;padding:0 5px;line-height:10px;box-shadow:0 0 0 1.5px #fff}'+
  // three cards in a row at 320 px; a card grows with its name (two lines at most), the word under it always stays inside;
  // rows take the tallest card and the name never shrinks, else the second word is cut (PR #45)
  '.grid{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));grid-auto-rows:max-content;align-content:start;gap:6px;overflow-y:auto;padding:2px 2px 8px;overscroll-behavior:contain}'+
  '.card{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;min-height:98px;height:auto;padding:5px 4px 7px;font-size:12px;border-radius:16px;overflow:hidden}.card img{width:64px;height:46px;object-fit:contain;flex:none}.card>b{flex:none;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.15;padding-top:2px;text-align:center;hyphens:auto;overflow-wrap:normal}.card>span{margin-top:auto}'+
  '.tag{font-size:12px;font-weight:900;padding:1px 8px;border-radius:9px;white-space:nowrap}.tag.gift{color:#b02a5b;background:#fff0d6;padding:1px 5px}.tag.on{color:#c2185b;background:#ffe3ee}.tag.my{color:#1f8a57;background:#e7f8ef}.tag.cart{color:#8a5a00;background:#fff3c4}.tag.soon{color:#9a9cb0;background:#f3f1ee}'+
  '.empty{grid-column:1/-1;text-align:center;color:#8d8fa3;font-size:12px;margin-top:12px}'+
  '.sub{grid-column:1/-1;margin:2px 2px -2px;font-size:12px;font-weight:900;color:#6b6d82}'+
  '.card.set{min-height:0;padding:4px 4px 7px}.card.set>img{width:100%;height:86px;object-fit:cover;object-position:50% 30%;border-radius:12px;background:linear-gradient(160deg,#fff6e1,#ffeef5)}'+
  // the bottom panel: the picked thing (its colours, the name once, one row of buttons) or the basket
  '.deal{flex:0 0 auto;margin-top:6px;background:#fff;border:2px solid #f0e6da;border-radius:18px;padding:8px 10px;box-shadow:0 -6px 16px rgba(120,70,30,.08);font-size:13px}'+
  '.deal>b{display:block;font-size:15px;font-weight:900;line-height:1.25}.deal .was{color:#8d8fa3;font-size:12px;font-weight:700;margin-top:2px}.deal .lack{color:#bc2459;font-size:12px;font-weight:800;margin-top:2px}'+
  '.deal .swap{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:6px;color:#8d8fa3;font-size:12px;font-weight:800}.swap img,.swap .old{width:34px;height:30px;padding:2px;border-radius:9px;background:#f6f1ea;opacity:.75}.swap img{object-fit:contain}.swap .old{display:inline-flex;align-items:center;justify-content:center;font-size:17px}@media (max-width:340px){.swap img,.swap .old{width:30px;height:28px}}'+
  '.deal .row{display:flex;gap:6px;margin-top:8px}.deal .row button{min-height:44px;padding:6px;font-size:14px;line-height:1.15;text-wrap:balance}.deal .row>:first-child{flex:1 1 auto}'+
  '.deal .row .buy{flex:1 1 auto;font-size:15px}.deal .row .tryall{flex:none;width:min-content}.deal .row .add{flex:0 0 52px;position:relative;padding:6px;font-size:15px}.deal .row .x{flex:0 0 44px;padding:0;margin-left:auto;font-size:16px}'+
  '.deal .head{display:flex;align-items:center;gap:8px}.deal .head b{flex:1;min-width:0;font-size:15px;font-weight:900}.deal .head .x{flex:0 0 44px;min-height:44px;padding:0;font-size:16px}.deal .buy .sum{white-space:nowrap}'+
  '.badge{position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#ff4d8d;color:#fff;font-size:12px;line-height:20px;text-align:center}'+
  '.colors{display:flex;gap:6px;margin:0 0 6px;padding:2px 2px 4px;overflow-x:auto;scrollbar-width:none}.colors::-webkit-scrollbar{display:none}.colors button{flex:0 0 44px;height:44px;padding:2px;border-radius:12px;box-shadow:0 2px 0 #e5d8c8}.colors img{width:36px;height:32px;object-fit:contain;display:block;margin:auto}'+
  '.cartlist{list-style:none;margin:6px 0 0;padding:0;max-height:22vh;overflow-y:auto}.cartlist li{display:flex;align-items:center;gap:6px;padding:3px 0;border-bottom:1px dashed #f0e6da}.cartlist li span:first-child{flex:1}.cartlist button{padding:2px 8px;box-shadow:none}'+
  '.cartbar{flex:0 0 auto;display:flex;align-items:center;gap:8px;margin-top:6px;padding:6px 6px 6px 12px;border-radius:16px;background:#fff3c4;font-weight:800}.cartbar .sum{flex:1;display:flex;gap:8px;align-items:center}.cartbar button{min-height:44px}'+
  '.price{display:inline-flex;align-items:center;gap:3px;vertical-align:middle;font-weight:800}.price img{width:1.15em;height:1.15em;display:block}.card .price{font-size:12px;color:#62526d}'+
  // idea 32: a price the cat cannot pay yet is grey; the cat asks to play over its picture; a reward says how many purrs are left
  '.card .price.short{color:#a9abbb}.price.short img{filter:grayscale(1);opacity:.55}'+
  '.ask{position:absolute;left:8px;top:8px;max-width:calc(100% - 150px);min-height:44px;padding:6px 10px;border-radius:16px 16px 16px 4px;border:2px solid #ffc2d8;background:#fff;color:#c2185b;font-size:12px;font-weight:900;line-height:1.2;text-align:left;box-shadow:0 3px 0 #f3b5cc;animation:ask .3s ease-out}'+
  '@keyframes ask{from{opacity:0;transform:translateY(4px) scale(.9)}}@media (prefers-reduced-motion:reduce){.ask{animation:none}}'+
  '.deal .tapleft{display:block;width:100%;margin-top:6px;min-height:36px;padding:6px 10px;text-align:left;font-size:12px;color:#8a5a00;background:#fff3c4;border:0;box-shadow:0 2px 0 #f2d77c}';
 let eq={...pet.equipped},under=null,section=SECTIONS[0].id,picked=null,toy=null,pose='idle'; // opens on the sets, the New Year first
 let near=true; // a small thing picked: the picture comes close to it; a tap on the picture shows the whole cat and back
 const top=add('div','','top'),quit=add('button','Готово','close'),coins=add('span','','coins');
 top.append(add('b','Примерка'),coins,quit);
 const hero=add('div','','hero'),stage=add('div','','stage'),actor=add('div'),poseChip=add('button','','pose'),only=add('div','👁 видно только вам','only');
 const ask=add('button',PLAY_ASK,'ask');ask.hidden=true; // short of coins: «Мур! Хочу такую 😻 Поиграем?», once a fitting
 let asking={done:false,for:null};
 actor.style.cssText='position:absolute;inset:0;touch-action:pan-y';
 poseChip.title='Сменить позу';
 stage.append(actor); // the cat and a toy by her paws: the stage comes close to a small thing, the chips stay where they are
 hero.append(stage,poseChip,only,ask);
 const tabs=add('div','','tabs'),grid=add('div','','grid'),deal=add('div','','deal'),cartbar=add('div','','cartbar'),look=add('select','','look');
 tabs.setAttribute('aria-label','Разделы');
 deal.setAttribute('aria-live','polite');deal.hidden=true;cartbar.hidden=true;
 look.setAttribute('aria-label','Готовый образ');
 look.add(new Option('Мой питомец',''));
 for(const [i,x] of LOOKS.entries())look.add(new Option('№'+x.number+' '+x.title+' · '+x.breed+' · '+x.price+(x.currency==='coins'?' 🪙':' ⭐'),String(i)));
 root.append(css,top,hero,tabs,grid,deal,cartbar);
 if(actions.devLooks!==false)root.insertBefore(look,hero);
 let preset=null; // a gallery look is applied to a local copy of the cat only
 const shown=()=>preset?{...pet,look:undefined,big:undefined,...preset.pet,status:'alive'}:pet; // the look comes from the breed, as in the gallery
 const fits=x=>x.gender==='any'||x.gender===shown().gender;
 const has=x=>x.slot==='toy'?(pet.toys?.[x.id]===-1||pet.toys?.[x.id]>0):!!pet.items?.includes(x.id);
 const catalog=[...ATELIER_CHOICES,...choices]; // «Зимнее ателье» (atelier.js) and the V3 wardrobe
 let data=catalog.filter(fits);
 // 🛒 Корзина: several things picked, then bought in one go. Kept on this phone for this cat.
 const byId=id=>catalog.find(c=>c.id===id);
 const cartKey='wd-cart:'+pet.id;
 let cart=[];try{cart=JSON.parse(localStorage.getItem(cartKey)||'[]').filter(id=>byId(id)&&!has(byId(id)))}catch{}
 let showCart=false;
 const cost=x=>!x.price?'Игрушка':x.currency==='coins'?x.price+' монет':x.price+' звёзд'; // words: for screen readers
 const coinOf=c=>c==='coins'?COIN:STAR;
 // a price as a picture and a number
 const price=(n,currency)=>{const w=add('span','','price');const i=add('img');i.src=coinOf(currency);i.alt=currency==='coins'?'монет':'звёзд';w.append(String(n),i);return w};
 const priceOf=x=>x.gift?add('span','🎁 Подарок','price'):rewardLevel(x.id)?add('span','🏆 ур. '+rewardLevel(x.id),'price'):!x.price?add('span','Игрушка'):price(x.price,x.currency); // a level reward is not sold
 const image=x=>{
   const n=add('img');n.alt='';n.loading='lazy';
   // an atelier set is a whole outfit: the card shows this very cat in it
   if(x.atelier){n.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(catSVG({...shown(),health:100,hunger:100,mood:80,sleeping:false,emotion:null,equipped:{body:x.id}},'idle','card'));return n}
   n.src=x.slot==='toy'?new URL('./svg/toys/'+x.id+'.svg',import.meta.url).href:
     'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(thumbnail(x.id));
   return n;
 };
 const serial=Math.random().toString(36).slice(2);
 const live=mountCat(actor,{...shown(),sleeping:false,emotion:null,equipped:eq},{prefix:'try'+serial,onStroke(){},onError(){say('Поза недоступна. Попробуйте ещё раз.')}});
 const pause=()=>live.pause(document.hidden)
 document.addEventListener('visibilitychange',pause)
 const resized=typeof ResizeObserver==='function'?new ResizeObserver(()=>frame()):null; // the frame is counted in px
 resized?.observe(hero);
 let stopped=false;
 let surprisedUntil=0,surpriseTimer; // a thing has just gone on: wide eyes for a moment
 function dispose(){
  if(stopped)return
  stopped=true
  clearTimeout(surpriseTimer)
  document.removeEventListener('visibilitychange',pause)
  resized?.disconnect()
  live.destroy()
  root.replaceChildren()
 }
 function surprise(){
   surprisedUntil=Date.now()+SURPRISE_MS;
   clearTimeout(surpriseTimer);surpriseTimer=setTimeout(()=>{if(!stopped)move()},SURPRISE_MS);
 }
 function move(){
   const emotion=pose!=='sleep'&&Date.now()<surprisedUntil?'surprised':null;
   live.update({...shown(),sleeping:pose==='sleep',emotion:null,equipped:eq},pose,emotion)
   poseChip.textContent='🐾 '+poseName(pose);
   frame(EMOTIONS[emotion]?.base||pose);
 }
 poseChip.onclick=()=>{pose=nextPose(pose);move()}; // through all 8 poses
 // Close to a hat, glasses, a collar or a pendant, the face in the frame (fitting.js zoomView); the whole cat for the rest.
 let drawn='idle';
 function frame(state=drawn){
   if(stopped)return;
   drawn=state;
   const chip={left:only.offsetLeft,top:only.offsetTop,right:only.offsetLeft+only.offsetWidth,bottom:only.offsetTop+only.offsetHeight};
   const z=picked?zoomView(picked.slot,headAnchor({...shown(),equipped:eq},state),{width:hero.clientWidth,height:hero.clientHeight,avoid:chip}):null;
   hero.classList.toggle('zoom',!!z);hero.classList.toggle('near',!!z&&near);
   stage.style.transform=z&&near?'translate('+z.x+'px,'+z.y+'px) scale('+z.k+')':'';
 }
 hero.onclick=e=>{if(!hero.classList.contains('zoom')||e.target.closest('.pose,.ask'))return;near=!near;frame()};
 ask.onclick=()=>{dispose();actions.games()}; // to «Игры»: the fitting room closes, the game opens the tab
 function paint(){
   move()
   stage.querySelector(':scope>img')?.remove()
   if(toy){const t=image(toy);t.loading='eager';t.alt=toy.name;stage.append(t)}
   coins.textContent='🪙 '+pet.coins;
   const short=!!actions.games&&!preset&&!showCart&&!!picked&&!has(picked)&&coinsShort(picked,pet.coins);
   asking=playAsk(asking,picked,short);ask.hidden=!asking.for;
   for(const b of grid.querySelectorAll('.card'))b.setAttribute('aria-pressed',String(b.dataset.id?b.dataset.id===picked?.id:b.dataset.model===picked?.model));
   offer();
 }
 // What the buyer sees before confirming: the try-on on the cat, price, currency, what it hides or replaces.
 function drawCart(show){
   cartbar.replaceChildren();cartbar.hidden=!show;
   if(!show)return;
   const t=basketTotals(cart,byId),sum=add('span','','sum');sum.append('🛒 '+cart.length);
   if(t.coins)sum.append(price(t.coins,'coins'));if(t.XTR)sum.append(price(t.XTR,'XTR'));
   const open=add('button','Корзина','cartbtn');open.onclick=()=>{showCart=true;paint()};
   cartbar.append(sum,open);
 }
 function cartView(){ // the open basket closes with ✕ in its head or by picking any thing
   const head=add('div','','head'),hide=add('button','✕','x');
   hide.setAttribute('aria-label','Скрыть корзину');hide.onclick=()=>{showCart=false;paint()};
   head.append(add('b','🛒 Корзина → '+pet.name),hide);deal.append(head);
   const ul=add('ul','','cartlist');
   for(const id of cart){const x=byId(id),li=add('li'),del=add('button','✕');li.append(add('span',x.name),priceOf(x),del);
     del.setAttribute('aria-label','Убрать '+x.name);del.onclick=()=>{cart=cart.filter(c=>c!==id);if(!cart.length)showCart=false;paint()};ul.append(li)}
   deal.append(ul);
   const t=basketTotals(cart,byId),row=add('div','','row');
   const tryAll=add('button','Примерить всё','tryall');tryAll.onclick=()=>{eq={...pet.equipped};for(const id of cart)eq[byId(id).slot]=id;picked=null;paint()};
   // «Купить всё · 30 🪙 + 5 ⭐»: every sum of the basket; a narrow phone wraps after «·», the sums stay on one line
   const buyAll=add('button','','buy'),[words,total]=buyAllLabel(t,price),sum=add('span','','sum');
   sum.append(...total);buyAll.append(words,sum);
   const lack=t.coins>pet.coins;buyAll.disabled=lack;if(lack)deal.append(add('div','Не хватает монет на всю корзину','lack'));
   if(t.XTR)deal.append(add('div','Вещи за звёзды оплачиваются по очереди, каждая своим счётом','was'));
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
     catch(e){if(!stopped)say((n?'Куплено: '+n+'. ':'')+(e?.message||'Не получилось'));break}
   }
   if(stopped)return;
   if(!cart.length){showCart=false;say('Куплено: '+n+' 🎉')}
   if(n)surprise(); // the bought things are on her now
   eq={...pet.equipped};under=null;list();
 }
 // ✕ on the panel: back to what the cat really wears, nothing picked, no toy by the paws
 function cancel(){eq={...pet.equipped};picked=null;under=null;toy=null;list()}
 function offer(){
   cart=cart.filter(id=>byId(id)&&!has(byId(id)));
   try{localStorage.setItem(cartKey,JSON.stringify(cart))}catch{}
   const where=bottomOf({picked,showCart,cartSize:cart.length,canBuy:!!actions.buy,preset:!!preset});
   drawCart(where.bar);
   deal.replaceChildren();deal.hidden=!where.panel;
   if(where.panel==='cart')return cartView();
   if(where.panel!=='item')return;
   const x=picked,owned=has(x),row=add('div','','row'),undo=add('button','✕','x');
   undo.setAttribute('aria-label','Отмена');undo.onclick=cancel;
   if(preset){deal.append(add('b','Это образ из галереи: здесь только примерка. Вернитесь к своему питомцу, чтобы купить.'));return}
   if(x.slot==='toy'){
     deal.append(add('b',x.name));
     if(!owned)deal.append(add('div',actions.devToys?'В DEV игрушки выдаёт кнопка «Все игрушки».':'Скоро в магазине','was'));
     else{
       const on=pet.activeToy===x.id,b=add('button',on?'Играет с ней':'Играть с этой игрушкой',on?'':'buy');
       b.disabled=on;b.onclick=()=>run(()=>actions.toy(x.id),'Игрушка выбрана');
       row.append(b);
     }
     if(actions.devToys){const all=add('button','Все игрушки (DEV)');all.onclick=()=>run(()=>actions.devToys(),'50 игрушек у питомца');row.append(all)}
     row.append(undo);deal.append(row);
     return;
   }
   const colors=add('div','','colors');
   for(const v of data.filter(v=>v.model===x.model)){
     const b=add('button');
     b.title=v.name;b.setAttribute('aria-label',v.name+' · '+cost(v));
     b.setAttribute('aria-pressed',String(v.id===x.id));b.append(image(v));
     b.onclick=()=>choose(v);colors.append(b);
   }
   const worn=pet.equipped?.[x.slot]===x.id,swap=swapOf(x,pet.equipped||{});
   // another colour of the same thing is named in full, another thing by its model: «вместо «Ромашковый луг»»
   const nameOf=id=>{const c=byId(id);return c?(c.model===x.model?c.name:c.name.split(' · ')[0]):ITEMS[id]?.name||'другая вещь'};
   const blocked=visibleGear({...pet.equipped,[x.slot]:x.id})[x.slot]!==x.id;
   const art=x.atelier||thumbnail(x.id);
   if(x.atelier)deal.append(add('b',x.name),add('div',x.parts.join(' · '),'was')); // one set, no colours: what is in it
   else deal.append(colors,add('b',x.name));
   // a costume or a set: one row «вместо [👕] · скроет [🎩][👓][🎒]» with the cat's own things; another thing: «вместо «…»»
   if(x.atelier||x.section==='costumes'){if(swap.instead||swap.hides.length)deal.append(swapRow(swap,nameOf))}
   else if(swap.instead)deal.append(add('div','вместо «'+nameOf(swap.instead)+'»','was'));
   if(owned){
     const b=add('button',worn?'Снять':'Надеть',worn?'':'buy');
     b.disabled=!worn&&blocked;
     b.onclick=()=>run(()=>actions.equip(x.id,!worn),worn?'Снято':'Надето',!worn);
     row.append(b);
   }else if(rewardLevel(x.id)){
     const level=rewardLevel(x.id),clicker=actions.clicker?.(),strip=rewardStrip(level,clicker);
     deal.append(add('div',rewardNote(level,pet.gender,!!clicker?.pair),'was'));
     if(strip){const t=add('button','💗 '+strip,'tapleft');t.onclick=()=>say(REWARD_HINT);deal.append(t)} // a tap: where purrs come from
   }else if(x.gift){ // the server refuses to sell it as well
     deal.append(add('div','🎁 Новогодний подарок, не продаётся','was'));
   }else{
     const b=add('button','','buy');b.append('Купить за ',price(x.price,x.currency));b.setAttribute('aria-label','Купить за '+cost(x));
     const why=blocked?'Костюм закрывает это место':!art?'Рисунок не загрузился':x.currency==='coins'&&pet.coins<x.price?'Не хватает монет':'';
     b.disabled=!!why;if(why)deal.append(add('div',why,'lack'));
     b.onclick=()=>{b.disabled=true;run(()=>actions.buy(x.id,x.currency),'Куплено',true)}; // a bought thing goes on at once
     // «+🛒» with the number of things in the basket: the basket's strip is hidden while a thing is picked
     const inCart=cart.includes(x.id),c=add('button',inCart?'✓🛒':'+🛒','cartbtn add');
     c.setAttribute('aria-label',(inCart?'В корзине':'В корзину')+(cart.length?', в корзине '+cart.length:''));
     if(cart.length)c.append(add('span',String(cart.length),'badge'));
     c.disabled=inCart||blocked||!art;
     // one thing per place: a new hat replaces the hat already in the basket
     c.onclick=()=>{cart=cart.filter(id=>byId(id).slot!==x.slot);cart.push(x.id);paint()};
     row.append(b,c);
   }
   row.append(undo);deal.append(row);
 }
 // a thing of the cat as a small picture: a V3 thing or a set as the fitting room draws it, a thing of the old shop by its emoji
 function mini(id,name){
   const c=byId(id);
   if(c){const i=image(c);i.alt=i.title=name;return i}
   const o=add('span',ITEMS[id]?.emoji||'🎁','old');o.title=name;o.setAttribute('role','img');o.setAttribute('aria-label',name);return o;
 }
 function swapRow({instead,hides},nameOf){
   const row=add('div','','swap');
   if(instead)row.append('вместо',mini(instead,nameOf(instead)));
   if(instead&&hides.length)row.append(add('span','·','dot'));
   if(hides.length)row.append('скроет',...hides.map(id=>mini(id,nameOf(id))));
   return row;
 }
 async function run(fn,done,wornNow=false){
   try{
     const next=await fn();
     if(stopped)return;
     if(next)pet=next;
     eq={...pet.equipped};under=null;
     if(wornNow)surprise();
     say(done);list();
   }catch(e){if(!stopped){say(e?.message||'Не получилось');offer()}}
 }
 function choose(x){
   const next=tryOn({eq,under,toy,picked,showCart},x,preset?{}:pet.equipped||{}); // the panel names what a costume hides: no toast
   ({eq,under,toy,picked,showCart}=next);
   say(next.note);paint();
 }
 // The cards of the open tab: a section shows a card per model (the colour picked, worn, in the basket or bought first);
 // «Моё» shows every bought thing of every section; «✨ Наборы» its groups in order, the New Year first.
 function cards(){
   if(section==='mine')return data.filter(has).map(x=>({x,ids:[x.id],one:true}));
   const on=Object.values(pet.equipped||{}),families=new Map(),groups=SECTIONS.find(s=>s.id===section)?.groups||[];
   const rank=x=>groups.findIndex(g=>g.id===x.section);
   for(const x of data.filter(x=>tabOf(x.section)===section).sort((a,b)=>rank(a)-rank(b))){if(!families.has(x.model))families.set(x.model,[]);families.get(x.model).push(x)}
   return [...families.values()].map(options=>({ids:options.map(r=>r.id),
     x:options.find(r=>r.id===picked?.id)||options.find(r=>on.includes(r.id))||options.find(r=>cart.includes(r.id))||options.find(has)||options[0]}));
 }
 function drawTabs(row){
   const left=tabs.scrollLeft;tabs.replaceChildren();
   for(const t of row){
     const b=add('button','','tab');
     b.append(add('span',t.emoji,'em'),t.count?t.name+' '+t.count:t.name);
     if(t.dot)b.append(add('i'));
     if(t.soon)b.append(add('small','скоро'));
     b.setAttribute('aria-pressed',String(t.id===section));
     b.setAttribute('aria-label',(t.count?t.name+' '+t.count:t.name)+(t.dot?', что-то надето':'')+(t.soon?', скоро':''));
     b.onclick=()=>{if(section===t.id)return;section=t.id;picked=null;list();grid.scrollTop=0;showTab()};
     tabs.append(b);
   }
   tabs.scrollLeft=left;
 }
 function showTab(){ // the open tab in view: the row is scrolled by hand, scrollIntoView would move the sheet too
   const b=[...tabs.children].find(c=>c.getAttribute('aria-pressed')==='true');if(!b)return;
   if(b.offsetLeft<tabs.scrollLeft)tabs.scrollLeft=b.offsetLeft-8;
   else if(b.offsetLeft+b.offsetWidth>tabs.scrollLeft+tabs.clientWidth)tabs.scrollLeft=b.offsetLeft+b.offsetWidth-tabs.clientWidth+8;
 }
 function list(){ // the grid keeps its scroll: after «Купить» the card is where it was, now «на ней»
   const tabList=fittingTabs(data,{has,equipped:pet.equipped}),y=grid.scrollTop;
   section=openTab(section,tabList);
   grid.replaceChildren();
   const gender=pet.gender,on=Object.values(pet.equipped||{}),groups=SECTIONS.find(s=>s.id===section)?.groups;
   let group=null;
   for(const {x,ids,one} of cards()){
     // «✨ Наборы»: a caption over each group, the cat in the set drawn big
     if(groups&&x.section!==group){group=x.section;const g=groups.find(g=>g.id===group);if(g)grid.append(add('div',g.emoji+' '+g.name,'sub'))}
     const b=add('button','',groups&&x.atelier?'card set':'card');
     b.dataset.model=x.model;if(one)b.dataset.id=x.id;
     const tag=cardTag(ids,{on,cart,gender,mine:id=>has(byId(id)),toy:x.slot==='toy',gift:!!x.gift});
     const label=tag?add('span',tag.text,'tag '+tag.kind):priceOf(x);
     if(!tag&&coinsShort(x,pet.coins))label.classList.add('short'); // not enough coins yet: a grey price
     b.append(image(x),add('b',x.name.split(' · ')[0]),label);
     b.onclick=()=>choose(x);grid.append(b)
   }
   if(!grid.children.length)grid.append(add('div','Здесь пока ничего нет','empty'));
   if(grid.scrollTop!==y)grid.scrollTop=y;drawTabs(tabList);paint();
 }
 look.onchange=()=>{
   preset=look.value===''?null:LOOKS[Number(look.value)];
   eq={...(preset?preset.pet.equipped:pet.equipped)};under=null;picked=null;
   data=catalog.filter(fits);
   pose=preset?.pose||'idle';
   say(preset?'№'+preset.number+' «'+preset.title+'»: '+preset.items.map(i=>i.name+' '+i.price).join(', ')+' · всего '+preset.price+(preset.currency==='coins'?' 🪙':' ⭐')+' · только примерка, без покупки':'Снова ваш питомец.');
   list();grid.scrollTop=0;
 };
 quit.onclick=()=>{dispose();close()};
 list();
 return dispose;
}
