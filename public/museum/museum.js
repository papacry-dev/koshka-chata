/* Museum layer for «Кошка чата» (from Koshka_Museum.zip; sizes in cqh so it can fill a wider screen). No API calls or game state changes.
   Game additions: settings.extra(i) → [{text, onClick}] adds buttons on the open exhibit (44 px or more, like «К экспозиции»); settings.emptyButton=false hides the eye;
   exhibits[i].badge (an emoji) → the award in a round badge like the crown, on a side portrait; a long heading of the open exhibit shrinks to fit.
   settings.title → the hall's heading (the home's name, shrinks to fit); settings.medals → [{emoji, plate, me, free, title, note, extra}]
   on the four lower panels: a tap opens the medal alone, without arrows or swipes to the pictures. */
(function(global){
'use strict'
let nextId=0
const svg=(body,view='0 0 100 100')=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>'
const arrow=right=>svg('<path d="'+(right?'M20 7L67 55L20 103':'M52 7L5 55L52 103')+'" stroke="currentColor" stroke-width="11"/>','-3 -4 78 118')
const medal='<circle cx="50" cy="50" r="46" stroke="#873b0d" stroke-width="8" fill="#8e1629"/><circle cx="50" cy="50" r="45" stroke="#ffcf58" stroke-width="6"/>'
const crown=svg(medal+'<path d="M18 33L36 47L50 20L64 47L82 33L74 65H26Z" fill="#ffcb37" stroke="#fff3a8" stroke-width="3"/><path d="M30 73H70" stroke="#ffdd64" stroke-width="7"/><g fill="#fff2a1"><circle cx="18" cy="33" r="5"/><circle cx="50" cy="20" r="5"/><circle cx="82" cy="33" r="5"/></g>')
// the emoji is SVG text, so it grows with the frame on the wall and in the open portrait alike
const medalArt=(emoji,on)=>svg('<circle cx="50" cy="50" r="46" stroke="#873b0d" stroke-width="8" fill="'+(on?'#8e1629':'#5a2a22')+'"/><circle cx="50" cy="50" r="45" stroke="#ffcf58" stroke-width="6"/><text x="50" y="54" fill="#fff" font-size="54" text-anchor="middle" dominant-baseline="central">'+String(emoji).replace(/[<&>"]/g,'')+'</text>')
const badge=emoji=>svg(medal+'<text x="50" y="54" fill="#fff" font-size="60" text-anchor="middle" dominant-baseline="central">'+String(emoji).replace(/[<&>"]/g,'')+'</text>')
const ornament=svg('<g stroke="#efbe63" stroke-width="2.1"><path d="M4 18H113C143 18 148 3 128 6C113 9 135 33 166 17M356 18H247C217 18 212 3 232 6C247 9 225 33 194 17"/><path d="M180 4L190 18L180 31L170 18Z" fill="#ffdf87"/></g><g fill="#ffe296"><circle cx="3" cy="18" r="3"/><circle cx="357" cy="18" r="3"/></g>','0 0 360 36')
const eye=hidden=>svg('<path d="M5 50 Q48 -12 95 50 Q48 112 5 50Z" stroke="currentColor" stroke-width="7"/><circle cx="50" cy="50" r="14" fill="currentColor"/>'+(hidden?'<path d="M11 12 L89 88" stroke="currentColor" stroke-width="8"/>':''))
const frameCrop=[[79,3,726,879],[928,82,769,724]]
const pos=(n,x,y,w,h)=>{
 // Centres follow the hall (x in % of the width), sizes follow its height (cqh): on a screen wider than 9:20 the walls
 // stretch to the edges while frames, the cat and the buttons keep their shape.
 Object.assign(n.style,{left:'calc('+x/10.8+'% - '+w/48+'cqh)',top:(y-h/2)/24+'%',width:w/24+'cqh',height:h/24+'%'})
 return n
}
// a long heading (a full name, «🤲 Мастер почёсываний» on a 320 px phone) gets smaller before it loses its end
const fitLine=el=>{let k=1;el.style.removeProperty('--fit');while(k>.6&&el.scrollWidth>el.clientWidth+1){k=Math.round((k-.05)*100)/100;el.style.setProperty('--fit',k)}}
const add=(parent,cls,tag='div',text)=>{
 const node=document.createElement(tag)
 node.className=cls
 if(text!=null)node.textContent=text
 if(parent)parent.append(node)
 return node
}
const setTitle=(n,s)=>n.setAttribute('aria-label',s)
const button=(p,cls,desc,click)=>{
 const n=add(p,cls,'button')
 n.type='button'
 setTitle(n,desc)
 n.onclick=click
 return n
}
const image=(p,url,cls='')=>{
 const img=add(p,cls,'img')
 img.alt=''
 img.draggable=false
 img.src=url
 return img
}
function mount(host,settings={}){
 if(typeof settings.catSVG!=='function')throw Error('Pass the game catSVG renderer')
 const id='museum'+(++nextId)+'x'
 const root=add(host,'cm')
 const dir=new URL(settings.assetBase||'./',document.baseURI)
 const src=file=>new URL(file,dir).href
 const proof=!!settings.artworkOnly
 const scene=add(root,'scene')
 const layer=add(scene,'layer')
 scene.style.backgroundImage='url("'+src(settings.background||'gallery-hall.webp')+'")'
 const demo={breed:'',gender:'m',stage:3,look:{fur:'#f39a4c',pattern:'tabby',eyes:'#79bc62',nose:'#f79c9e',ears:'normal',tail:'normal',coat:'short'},health:90,mood:82,hunger:80,clean:95,status:'alive',equipped:{neck:'scarf'}}
 const pet={...demo,...settings.pet}
 const def=[
  {name:'Лиза',note:'Портрет из коллекции чата'},
  {name:'Соня',note:'Почётное место в галерее'},
  {name:'Лев',note:'Портрет из коллекции чата'},
  {name:'Котёнок',title:'Первые шаги',note:'В тот день мы познакомились',stage:1,bg:['#ffe7bc','#f1a285'],equip:{},pose:'idle'},
  {name:'Юность',title:'Розовый бант',note:'Время игр и приключений',stage:2,bg:['#ffeded','#e3a2b7'],equip:{head:'bow'},pose:'happy'},
  {name:'Зрелость',title:'Красный шарф',note:'Портрет в любимом шарфе',stage:3,bg:['#e7f2d6','#7aaf9c'],equip:{neck:'scarf'},pose:'idle'}
 ]
 const items=def.map((it,i)=>({...it,...settings.exhibits?.[i]}))
 const art=(parent,i,large)=>{
  const it=items[i],oval=i<3
  const mount=add(parent,'mat','span')
  const holder=add(mount,oval?'portrait':'canvas','span')
  const painting=add(holder,oval?'art':'painting','span')
  if(oval){
    const local=()=>{const p=image(painting,src('assets/portraits.png'));p.style.transform='translateX(-'+((2*i+1)*100/6)+'%)'}
    if(it.src){
      const im=image(painting,it.src,'avatar')
      im.onerror=()=>{im.remove();local()}
    }else local()
  }else{
    holder.style.background='radial-gradient(ellipse at 48% 32%,'+it.bg[0]+','+it.bg[1]+' 97%)'
    const paint=()=>{
     const snap={...pet,stage:it.stage,equipped:it.equip,emotion:null,...it.snapshot}
     painting.innerHTML=settings.catSVG(snap,it.pose,id+(large?'big':'row')+i)
     // Portraits use the actual native vector artwork. The crop is fixed per growth stage.
     const view=[null,large?'-175 -336 390 390':'-201 -363 442 442','-170 -333 390 390','-170 -342 390 390']
     painting.firstElementChild.setAttribute('viewBox',it.viewBox||view[it.stage]||view[3])
    }
    if(it.src){
      const im=image(painting,it.src,'avatar')
      im.onerror=paint
    }else paint()
  }
  const frame=add(mount,'frame','span')
  const [x,y,w,h]=frameCrop[+!oval]
  Object.assign(image(frame,src('assets/frames.webp')).style,{
   left:(-100*x/w)+'%',top:(-100*y/h)+'%',width:(177400/w)+'%',height:(88700/h)+'%'
  })
  if(i===1)add(mount,'crown','span').innerHTML=crown
  else if(oval&&it.badge)add(mount,'crown award','span').innerHTML=badge(it.badge)
 }
 const buttons=[]
 const wire=(x,top,w,h)=>{
   const a=add(layer,'nail'),dz=top-445+.22*h,r=w*.24
   pos(a,x,445+dz/2,2*r+8,dz+4)
   const line='M4 '+dz+' L'+(r+4)+' 1 L'+(2*r+4)+' '+dz
   a.innerHTML=svg('<path d="'+line+'" stroke="#642508" stroke-width="3.8"/><path d="'+line+'" stroke="#ffe28d" stroke-width="1.5"/>','0 0 '+(r*2+8)+' '+(dz+4))
 }
 let curr=0,origin=null,paused=false,removed=false,empty=false,actor=null,medal=false,titleWatch=null
 const X=[270,540,810]
 for(let i=0;i<6;i++){
  const x=X[i%3],oval=i<3,important=i===1
  const y=oval?(important?651:664):1165
  const w=oval?(important?258:224):246,h=oval?(important?315:272):246
  if(oval)wire(x,y-h/2,w,h)
  const n=button(layer,'piece','Рассмотреть · '+items[i].name,()=>open(i))
  buttons.push(pos(n,x,y,w,h))
  art(n,i,false)
  const label=pos(add(layer,oval?'plate':'label'),x,oval?853:1337,oval?174:186,oval?47:56)
  label.style.pointerEvents='none'
  if(!proof)add(label,'','span',items[i].name)
 }
 pos(add(layer,'carpet'),551,2108,692,114)
 const medals=proof?[]:(settings.medals||[]).slice(0,4)
 // the medals stand on the four drawn panels of the wainscot; the cat steps back a little so they show
 const medalButtons=medals.map((m,j)=>{
  const b=pos(button(layer,'medal'+(m.me?' me':'')+(m.free?' free':''),m.emoji+' '+m.title+' · '+m.plate,()=>openMedal(j)),[137,405,675,943][j],1560,150,230)
  b.innerHTML=medalArt(m.emoji,!m.free)
  add(b,'mp','span',m.plate)
  return b
 })
 const floor=medals.length?pos(add(layer,'stand'),542,1935,600,555):pos(add(layer,'stand'),542,1823,744,688.2)
 if(settings.mountCat&&!proof){
  actor=settings.mountCat(floor,pet,{prefix:id+'floor',onStroke(){},onError(){floor.innerHTML=settings.catSVG(pet,'happy',id+'still')}})
  actor.update(pet,settings.pose||'happy')
 }else floor.innerHTML=settings.catSVG(pet,settings.pose||'happy',id+'still')
 let mode=null
 if(!proof){
  const title=pos(add(layer,'cap','div'),540,252,723,145)
  const words=add(title,'words','span',settings.title||'Галерея')
  title.innerHTML+=ornament
  // a long home name gets smaller before it loses its end
  const fitTitle=()=>{const w=title.querySelector('.words');if(!w)return;let k=1;w.style.removeProperty('--fit');while(k>.45&&w.scrollWidth>w.clientWidth){k=Math.round((k-.05)*100)/100;w.style.setProperty('--fit',k)}}
  if(global.ResizeObserver){titleWatch=new ResizeObserver(fitTitle);titleWatch.observe(title)}else requestAnimationFrame(fitTitle)
  pos(add(layer,'bubble','div',settings.line||'Узнаёшь меня на детском портрете?'),540,2255,831,137)
  if(settings.onBack){
    const back=pos(button(layer,'exit',settings.title?'К моим котикам':'Назад',settings.onBack),94,236,110,110)
    back.innerHTML=arrow(false)
  }
  if(settings.emptyButton!==false){
  mode=pos(button(root,'mode','Посмотреть пустой зал',()=>setEmpty(!empty)),980,235,118,118)
  mode.innerHTML=eye(false)
  }
 }
 const focus=add(root,'focus')
 focus.hidden=true
 focus.setAttribute('role','dialog')
 focus.setAttribute('aria-modal','true')
 const veil=add(focus,'veil')
 veil.onclick=()=>close()
 const lamp=pos(add(focus,'lamp'),540,492+164*3.04,440*3.04,514*3.04)
 image(lamp,src('assets/lamp.svg'))
 const artwork=add(focus,'stand')
 // the plaque, the game's buttons and «К экспозиции» stand in one column under the picture (sizes in museum.css):
 // a note in two lines moves the buttons down instead of hiding the heading
 const dock=add(focus,'dock')
 const label=add(dock,'label')
 label.setAttribute('aria-live','polite')
 const extra=add(dock,'extras')
 extra.hidden=true
 const done=button(dock,'return','Вернуться к экспозиции',()=>close())
 if(!proof)done.textContent='К экспозиции'
 const closeBtn=pos(button(focus,'close','Закрыть',()=>close()),951,178,113,113)
 closeBtn.innerHTML=svg('<path d="M12 12L88 88M12 88L88 12" stroke="currentColor" stroke-width="12"/>')
 const prev=pos(button(focus,'arrow','Предыдущая картина',()=>open(curr-1)),60,1038,111,213)
 const next=pos(button(focus,'arrow','Следующая картина',()=>open(curr+1)),1020,1038,111,213)
 prev.innerHTML=arrow(false)
 next.innerHTML=arrow(true)
 function pause(){
   const v=empty||!focus.hidden||document.hidden
   if(paused!==v){actor?.pause(v);paused=v}
 }
 function setEmpty(v){
  if(!focus.hidden)close()
  empty=!!v
  layer.hidden=empty
  if(mode){mode.innerHTML=eye(empty);setTitle(mode,empty?'Вернуть картины':'Посмотреть пустой зал')}
  pause()
 }
 function show(){
  scene.inert=true
  scene.classList.add('defocused')
  if(mode)mode.hidden=true
  focus.hidden=false
  prev.hidden=next.hidden=medal
  artwork.replaceChildren()
  label.replaceChildren()
 }
 function openMedal(j){
  const m=medals[j]
  if(removed||!m)return
  const wasClosed=focus.hidden
  if(wasClosed)origin=medalButtons[j]
  medal=true
  show()
  pos(artwork,540,1040,520,520)
  add(artwork,'medal-big','span').innerHTML=medalArt(m.emoji,!m.free)
  fitLine(add(label,'','strong',m.title))
  add(label,'','small',m.note)
  extras([].concat(m.extra||[]))
  setTitle(focus,m.title)
  if(wasClosed)closeBtn.focus({preventScroll:true})
  pause()
 }
 function extras(more){
  extra.replaceChildren()
  extra.hidden=!more.length
  for(const m of more){const b=button(extra,'return extra',m.text,m.onClick);b.textContent=m.text}
 }
 function open(i){
  if(removed||!Number.isInteger(i))return
  if(empty)setEmpty(false)
  const wasClosed=focus.hidden
  medal=false
  curr=((i%items.length)+items.length)%items.length
  const it=items[curr]
  if(wasClosed)origin=buttons[curr]
  show()
  pos(artwork,540,1040,curr<3?706:813,curr<3?854:813)
  art(artwork,curr,true)
  if(!proof){
    fitLine(add(label,'','strong',it.title||it.name))
    add(label,'','small',it.note)
  }
  extras(proof?[]:[].concat(settings.extra?.(curr)||[]))
  setTitle(focus,(it.title||it.name)+' · '+(curr+1)+' из 6')
  if(wasClosed&&!proof)closeBtn.focus({preventScroll:true})
  pause()
 }
 function close(){
  if(focus.hidden)return
  focus.hidden=true
  scene.classList.remove('defocused')
  scene.inert=false
  if(mode)mode.hidden=false
  if(!proof)origin?.focus({preventScroll:true})
  artwork.replaceChildren()
  pause()
 }
 const key=e=>{
  if(focus.hidden){
   if(e.key==='Escape'&&empty){setEmpty(false);e.preventDefault()}
   return
  }
  if(medal&&(e.key==='ArrowRight'||e.key==='ArrowLeft'))return
  if(e.key==='ArrowRight')open(curr+1)
  else if(e.key==='ArrowLeft')open(curr-1)
  else if(e.key==='Escape')close()
  else if(e.key==='Tab'){
    const els=[done,closeBtn,...extra.querySelectorAll('button'),...(medal?[]:[prev,next])],index=els.indexOf(document.activeElement)
    els[(index+(e.shiftKey?els.length-1:1))%els.length].focus({preventScroll:true})
  }else return
  e.preventDefault()
 }
 let touch=null
 focus.addEventListener('touchstart',e=>{
    const t=e.touches[0];touch=e.touches.length===1?[t.clientX,t.clientY]:null
 },{passive:true})
 focus.addEventListener('touchend',e=>{
    if(!touch||medal)return
    const t=e.changedTouches[0],dx=t.clientX-touch[0],dy=t.clientY-touch[1]
    if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(dy)*1.4){
       if(e.cancelable)e.preventDefault()
       open(curr+(dx<0?1:-1))
    }
    touch=null
 },{passive:false})
 root.addEventListener('keydown',key)
 document.addEventListener('visibilitychange',pause)
 return {open,close,empty:setEmpty,isOpen:()=>!focus.hidden,destroy(){
  removed=true
  titleWatch?.disconnect()
  document.removeEventListener('visibilitychange',pause)
  root.removeEventListener('keydown',key)
  actor?.destroy()
  root.remove()
 }}
}
global.CatMuseum={mount}
})(window)
