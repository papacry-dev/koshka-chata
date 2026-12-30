// Seasonal and collector sets. One reversible body slot, with native V3 sleeves.
// Pure SVG strings: no player state, timers, storage or network calls. Client and server import the same table,
// the server (src/wardrobe-v3.js) sells and grants by it. The ids live in the players' base: never rename one.
const designs=[
 ['winter_maiden','Снегурочка','f','fold',3,'','Ледяной кокошник','Шубка с вышивкой','Серебряные косы','Брошь-снежинка','39badd 1664a8 9ffbff f7ffff 62def9','c5f5fc'],
 ['winter_cookie','Пряничная фея','f','ragdoll',2,'','Пряничное сердце','Платье с глазурью','Леденцы и малиновая лента','Мятная карамель','ea5779 941d42 ffadbb fff5df e93343','ffdad8'],
 ['winter_fir','Ёлочка','f','angora',3,'','Верхушка со звездой','Многоярусное платье','Ветви с гирляндой','Бант с бубенцами','118064 044937 57d894 ffd566 e72441','cff1e3'],
 ['winter_frost','Дед Мороз','m','siberian',4,'sweet','Колпак с помпоном','Алая шуба','Мешок с подарками','Золотая застёжка','d21e39 791532 ff6976 fff2d5 23cfab','ffd9c7'],
 ['winter_guard','Щелкунчик','m','british',3,'','Кивер с султаном','Гусарский мундир','Плащ и барабан','Золотой аксельбант','bf263c 202549 ef6b55 ffcb54 3670c7','ffe8af'],
 ['winter_stag','Северный олень','m','bengal',2,'','Рожки с огоньками','Замшевая курточка','Хвойное седло','Шарф с колокольчиком','af5b31 6c3424 ffa867 ffe6b5 da283a','f3e3cc'],
 ['jewel_moon','Лунная императрица','f','oriental',3,'','Диадема с полумесяцем','Платье из ночного шёлка','Мантия созвездий','Звёздный аметист','572d9a 1e104f b784ff f8d68b c588ff','48326f'],
 ['jewel_peacock','Павлиний трон','f','siamese',3,'','Венец с павлиньим пером','Изумрудная парча','Веер из павлиньих перьев','Сапфировый медальон','058e82 052f59 42f4c5 ffce57 1bdbb3','094548'],
 ['jewel_rose','Алмазная роза','f','persian',3,'','Розы с бриллиантами','Бальное платье','Шлейф из лепестков','Колье из жемчуга','ed83a7 a52960 ffd8e2 ffe2b8 ff5195','712749'],
 ['jewel_dragon','Золотой дракон','m','mainecoon',4,'','Шлем дракона','Доспех из чёрного золота','Крылья с рубинами','Огненное сердце','352939 170f24 cc4323 f4bb34 f42c21','551d2b'],
 ['jewel_king','Сапфировый король','m','russian',4,'','Корона с сапфиром','Синий бархат','Горностаевая мантия','Орден короны','1844af 0b174a 528dff ffd279 1d9cff','142e60'],
 ['jewel_sun','Солнечный фараон','m','sphynx',3,'sport','Немес с коброй','Лазуритовый доспех','Крылья солнца','Скарабей из бирюзы','118aba 112e60 5be3df ffcd47 20ddce','653b19']
]
const masks=['head','neck','chest','back','face','leash']
// The owner's decision of 31.12: three New Year sets are a gift (src/gifts.js), never sold; the rest cost Telegram Stars.
// Nothing here is sold for coins.
export const ATELIER_GIFTS=['winter_maiden','winter_fir','winter_frost']
const STARS={winter_cookie:99,winter_guard:99,winter_stag:99,jewel_moon:299,jewel_peacock:299,jewel_rose:299,jewel_dragon:299,jewel_king:299,jewel_sun:299}
export const atelierItems=designs.map(([id,name,gender,breed,stage,branch,hat,coat,train,brooch,swatches,bg],i)=>{
 const premium=i>=6,stars=STARS[id]??null
 return {id,name,gender,breed,stage,branch,parts:[hat,coat,train,brooch],
   slot:'body',kind:'wear',model:id,section:premium?'jewels':'winter',premium,covers:[...masks],
   palette:swatches.split(' ').map(v=>'#'+v),tint:'#'+bg,
   gift:ATELIER_GIFTS.includes(id),currency:stars?'XTR':null,price:stars,published:true,index:i+1}
})
const lookup=new Map(atelierItems.map(d=>[d.id,d]))
export const atelierItem=id=>lookup.get(id)
const memo=new Map()
const ink='#35182e',white='#fffbea',gold='#ffcf5f',red='#ec2544',green='#159064'
const P=(d,f,s=ink,w=2.4,extra='')=>'<path d="'+d+'" fill="'+f+'"'+(s?' stroke="'+s+'" stroke-width="'+w+'"':'')+' '+extra+'/>'
const L=(d,c=ink,w=2,more='')=>P(d,'none',c,w,more)
const O=(x,y,rx,ry,f,s=null,w=1.7)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+f+'"'+(s?' stroke="'+s+'" stroke-width="'+w+'"':'')+'/>'
const C=(x,y,r,f,s,w)=>O(x,y,r,r,f,s,w)
const group=(tr,b,attr='')=>'<g transform="'+tr+'" '+attr+'>'+b+'</g>'
const pos=(x,y,b,scale=1,ang=0)=>group('translate('+x+' '+y+') rotate('+ang+') scale('+scale+')',b)
const twin=b=>b+group('scale(-1 1)',b)
const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const op=a=>'opacity="'+a+'"'
const fill=k=>'url(#@at-'+k+')'
const metal=fill('metal'),body=fill('body'),light=fill('light'),ruby=fill('ruby'),pearl=fill('pearl'),night=fill('night'),fur=fill('fur'),gilt=fill('gilt'),jade=fill('jade')
const grad=(name,colors,axis='y')=>{
 const rad=axis==='r',tag=rad?'radialGradient':'linearGradient'
 const coords=rad?'cx=".32" cy=".2" r=".85"':axis==='x'?'x2="1" y2="0"':axis==='d'?'x2=".65" y2="1"':'x2="0" y2="1"'
 return '<'+tag+' id="@at-'+name+'" '+coords+'>'+colors.map((color,i)=>'<stop offset="'+(i/(colors.length-1))+'" stop-color="'+color+'"/>').join('')+'</'+tag+'>'
}
const spark=(x,y,r,c=white)=>pos(x,y,P('M0 -10Q1 -2 7 0Q1 1 0 10Q-1 1 -7 0Q-1 -2 0 -10Z',c,null),r/10)
const flake=(x,y,r,c=white)=>pos(x,y,rep(6,k=>pos(0,0,L('M0 0V-14M-4 -9L0 -6L4 -9',c,2.25),1,k*60))+C(0,0,2.6,white),r/14)
const star=(x,y,r,f=metal,a=0)=>pos(x,y,P('M0 -14L4 -5L14 -4L7 3L9 13L0 8L-9 13L-7 3L-14 -4L-4 -5Z',f,'#6d320f',1.8)+P('M0 -12V0L-12 -4L-3 -4ZM0 0L8 11L6 3L12 -4Z','#fff3ae',null)+L('M-4 1L0 -6',white,1.8),r/14,a)
const gems={blue:['#95fcff','#309ffc','#1733a3'],red:['#ffe1b7','#fb3148','#8e1033'],aqua:['#ebfffd','#6de6f7','#3578c7'],mint:['#d1ffe3','#07e4ae','#06705f'],pink:['#ffe4f1','#ff71b3','#a02761'],violet:['#f8eaff','#cd83ff','#6031bf'],ice:['#ffffff','#d6faff','#779ecf'],sun:['#fffbee','#ffbc27','#b6530b']}
function gem(x,y,r,key='aqua',ratio=1.18,angle=0){
 const [a,b,c]=gems[key]
 return pos(x,y,group('scale(1 '+ratio+')',
   P('M0 -13L9 -7L11 2L0 14L-11 2L-9 -7Z',gilt,ink,1.8)+
   P('M0 -10L7 -6L8.6 1L0 11L-8.6 1L-7 -6Z',c,ink,.84)+
   P('M0 -10L7 -6L4 2L0 11L-1 3L-8.6 1L-7 -6Z',b,null)+
   P('M0 -10L-4 -1L-8.6 1L-7 -6ZM0 -10L7 -6L2 -4Z',a,null)+
   P('M-8 1L-3 1L0 10ZM5 1L8.5 1L1 9Z',a,null,0,op(.66))+
   L('M-5 -4L-3 -6',white,2.5)+C(4,1,1.2,white)),r/11,angle)
}
const dots=(d,color=pearl,w=3.2,step=5)=>L(d,color,w,'stroke-dasharray=".08 '+step+'"')
const orb=(x,y,r,color=red)=>C(x,y,r,color,ink,1.6)+O(x-r*.28,y-r*.39,r*.38,r*.26,'#ffffffc4')+C(x+r*.45,y+r*.4,r*.13,'#fff7be')
const chain=(d,c=gold)=>L(d,'#491833',3.2)+L(d,c,1.95)
const bead=(x,y,r)=>C(x,y,r,pearl,'#7b4954',.94)+C(x-.31*r,y-.29*r,.28*r,'white')
const furstrip=(d,w=12)=>L(d,ink,w+3.8)+L(d,'#efe6ef',w)+dots(d,'#fff6ef',w+1.2,w*.63)+L(d,'#fffef7',w*.46)
const leaf=(x,y,a,scale=1,c=jade)=>pos(x,y,P('M0 3Q-11 -11 0 -24Q10 -9 0 3Z',c,ink,1.3)+L('M0 0L-1 -17','#fff79b',1.1),scale,a)
function rose(x,y,s=1,a=0){
 return pos(x,y,rep(5,j=>pos(0,0,P('M0 5Q-21 -7 -8 -14Q4 -20 9 -9Q13 1 0 5Z',fill('rose'),'#862148',1.5)+L('M-9 -10Q-7 -14 -2 -13','#ffd5df',1.8),1,j*72))+
 P('M-9 3C-14 -12 6 -13 8 -3C14 6 -2 15 -7 7Q-13 0 -2 -5Q6 -6 3 2L0 4L-2 0',fill('rose'),'#96254a',2)+L('M-5 -6Q-2 -10 3 -7M-5 5L-1 4','#ffd5dc',1.8),s,a)
}
const holly=(x,y,s=1,a=0)=>pos(x,y,twin(pos(3,0,P('M0 2Q-8 -7 -7 -11Q-2 -9 1 -25Q4 -16 10 -16Q6 -8 12 -6Q5 -7 0 2Z',jade,'#3e2430',1.4)+L('M1 -1L1 -16','#abf17b',1.6),1,54))+orb(-5,-1,5,ruby)+orb(4,-4,5.5,ruby)+orb(1,4,5.4,ruby),s,a)
function bow(x,y,s=1,f=ruby,a=0){
 return pos(x,y,twin(P('M-2 -2Q15 8 24 19L15 18L12 24Q8 14 -2 4Z',f,ink,1.8))+
 twin(P('M2 -3C27 -21 34 -16 30 7Q29 18 4 6Z',f,ink,2)+L('M7 1Q15 -5 23 -4','#fff1d5',2,op(.65))+L('M7 3L18 6','#671633',1.8))+
 O(0,1,7,8,f,ink,1.8)+L('M-3 2V-2','#fff7e2',1.6),s,a)
}
const bell=(x,y,s=1,a=0)=>pos(x,y,C(0,-9,4,metal,ink)+C(0,8,4,gilt,ink)+P('M-10 7Q-7 4 -7 -2C-7 -13 7 -13 7 -2Q7 4 10 7Z',metal,ink,1.8)+L('M-10 7Q0 10 10 7',gold,3)+L('M-4 -1Q-4 -4 -1 -5',white,2.1),s,a)
function sweet(x,y,r){
 return pos(x,y,C(0,0,13,white,ink,2)+rep(6,k=>pos(0,0,P('M0 0Q-5 -3 -3 -12L3 -12Q-3 -6 0 0Z','#ec2341',null),1,k*60))+L('M-8 -4L-6 -7','#fff',3),r/13)
}
function defs(i,a,b,c,d){
 const pale=i===1||i===9
 const s=grad('metal',pale?['#96b4dc','#ffffff','#bbd6fc','#708cb9','#f7ffff']:['#ae540c','#fff299','#f6b638','#bf6414','#ffe991'],'d')+
 grad('gilt',pale?['#9eabdb','#effaff','#6385ae','#eaf9ff']:['#e39123','#ffed85','#ffc447','#984011','#ffe89d'],'x')+
 grad('body',[c,a,b],'d')+grad('light',[white,c,a],'d')+grad('night',[a,b,'#190e31'],'d')+
 grad('jade',['#85f1a4','#129774','#024335'],'d')+grad('ruby',['#ff7480','#e61e3c','#820c2c'],'d')+
 grad('pearl',['#fff','#fff0ce','#bd8a9c'],'r')+grad('fur',['#fffffc','#fff4e7','#d3bfd1'])+
 grad('rose',['#ffdbdf','#f5779c','#c32a65'],'r')
 const motif=[null,flake(9,9,6),C(7,7,3.1,white)+C(16,16,2,red),L('M0 1Q6 12 12 1T24 1','#9eff97',2),spark(7,8,6),L('M4 8L11 11M4 13L11 16',gold,1.8),P('M9 2L14 9L9 15L4 9Z',white,null),spark(7,6,5)+C(14,15,1.5,white),P('M0 2Q10 24 20 2Q10 13 0 2Z',gold,null),C(9,9,3,white)+C(3,3,1.9,'#ffbe56'),L('M0 1L10 9L20 1M0 11L10 19L20 11',gold,2.4),L('M0 10L10 0L20 10L10 20Z','#b7cdff',1.55),L('M0 3H20M0 9H20M0 14H20',gold,2.6)][i]
 return '<defs>'+s+'<pattern id="@wd-body-pattern" width="20" height="20" patternUnits="userSpaceOnUse">'+motif+'</pattern></defs>'
}
const flashes=(pts,c=white)=>pts.map(([x,y,r])=>spark(x,y,r,c)).join('')
const arcs=(y,c1,c2)=>twin(L('M0 '+y+'q36 16 75 -5',ink,5)+L('M0 '+y+'q36 16 75 -5',c1,3.4)+dots('M0 '+(y+6)+'q36 16 75 -5',c2,3.6,6))
const crescent=(x,y,r,a=0)=>pos(x,y,P('M6 -20A21 21 0 1 0 19 8C1 19 -14 -5 6 -20Z',metal,'#5f2b36',1.8)+L('M-6 -14Q-15 -10 -16 -1',white,2.6),r/20,a)
const scroll=(x,y,r,ang=0)=>pos(x,y,L('M-3 12 C23 3 10 -17 -1 -10 C-12 -4 -2 9 3 2 Q5 -2 1 -3',ink,4.8)+L('M-3 12 C23 3 10 -17 -1 -10 C-12 -4 -2 9 3 2 Q5 -2 1 -3',gold,2.8),r/13,ang)
function fleur(x,y,s=1){
 return pos(x,y,P('M0 -16Q-8 -5 -2 2C-13 -17 -18 5 -8 5Q-11 -1 -4 4L-1 5L-6 12L0 10L6 12L1 5Q11 -1 8 5C18 5 13 -17 2 2Q8 -5 0 -16Z',metal,'#683316',1.4)+L('M-5 4H5',white,1.7),s)
}
const starJewels=['','aqua','pink','red','mint','red','red','violet','mint','pink','red','blue','mint']

function peacock(x,y,s,ang){
 return pos(x,y,
 P('M0 4Q-6 -15 -20 -23L-13 -23Q-31 -41 -23 -58L-20 -49Q-24 -75 1 -88Q32 -65 23 -50L26 -55Q27 -33 16 -26L22 -29Q9 -18 0 4Z',jade,'#192140',2.65)+
 twin(L('M0 -3Q8 -16 18 -18M0 -10Q9 -26 18 -28M0 -16Q12 -35 17 -35',gold,1.5))+
 L('M0 3L0 -37',gold,3)+
 P('M0 -75C-30 -48 -19 -28 0 -28C17 -28 28 -46 0 -75Z',metal,'#081d4d',1.6)+
 O(0,-48,14,16,'#04d5cf','#116977',1.3)+O(0,-46,11,12,'#124b9e')+O(0,-43,7.7,9,'#140e3b')+
 O(-3,-49,3.2,4.1,'#89f4ff')+C(3,-44,1.6,'#e8ffff')+L('M-15 -58L-6 -68','#fffee3',1.7),s,ang)
}
function headDesign(i){
 const band=(color=metal)=>P('M-54 -11Q-20 0 54 -11L52 3Q0 17 -52 3Z',color,ink,2.7)+L('M-50 -8Q0 3 50 -8',white,1.65)
 switch(i){
 case 1: return (
   twin(L('M47 0Q56 20 78 27Q83 42 88 55','#633d73',4)+dots('M47 0Q56 20 78 27Q83 42 88 55',white,5.4,6.6)+gem(88,60,5.3,'aqua'))+
   P('M-56 -4Q-69 -36 -48 -38Q-43 -57 -24 -51Q-13 -70 0 -81Q13 -70 24 -51Q43 -57 48 -38Q69 -36 56 -4Q0 22 -56 -4Z',metal,ink,3.4)+
   P('M-52 -7Q-60 -28 -43 -34Q-37 -51 -21 -44Q-10 -61 0 -71Q10 -61 21 -44Q37 -51 43 -34Q60 -28 52 -7Q0 13 -52 -7Z',body,'#436294',2)+
   twin(flake(34,-25,12)+L('M18 -12Q18 -38 9 -49',white,2.3)+bead(21,-40,3.4)+bead(46,-15,3.2))+
   flake(0,-32,22)+gem(0,-32,9,'aqua')+gem(0,-65,6,'ice')+
   band()+dots('M-49 3Q0 15 49 3',white,5.8,7)+
   twin(gem(31,3,5.8,'aqua',.94))+gem(0,9,8,'blue')+flashes([[-44,-32,7],[17,-49,8],[46,-8,6]]))
 case 2: return (
   pos(-4,-12,P('M-48 16Q-65 -26 -33 -31Q-21 -53 0 -32Q26 -50 37 -31Q66 -21 47 14Z','#a95127',ink,3)+
   P('M-51 -4Q-43 -29 -30 -25Q-16 -45 2 -28Q20 -41 35 -26Q54 -23 52 -8Q40 -5 34 3Q23 12 19 -8Q5 -9 0 0Q-6 14 -15 -5Q-24 -11 -38 4Z',fur,'#8b3d36',2)+
   L('M-47 -16Q-24 -31 2 -17T44 -15','#ffbcda',4)+bead(-33,-16,3.6)+holly(37,-25,.82),1,-9)+
   pos(-7,-34,P('M0 23C-44 -3 -16 -30 0 -13C19 -30 43 -3 0 23Z','#e59447','#612531',3.1)+L('M0 16C-30 -4 -13 -19 0 -7C15 -19 30 -4 0 16Z',white,3.4)+C(0,2,3.4,red),1.22,-13)+
   band('#d83448')+L('M-46 -2Q0 6 44 -2',white,3.3,'stroke-dasharray="4 6"')+
   bow(28,-2,1.04,ruby,13)+sweet(28,-1,10.4)+spark(-18,-52,7))
 case 3: return (
   pos(0,-2,P('M0 -64Q-17 -32 -52 -18L-34 -18Q-38 -8 -58 0Q-37 11 -22 6Q0 20 19 6Q40 12 57 1L34 -16L51 -14Q24 -33 0 -64Z',jade,ink,3.4)+
   P('M0 -65Q-9 -45 -36 -33Q-21 -26 -11 -31Q-3 -21 5 -28Q18 -24 33 -30Q11 -39 0 -65Z',jade,ink,2.6)+
   L('M-36 -32Q0 -14 31 -33M-47 -10Q4 7 42 -16','#ffdc77',3.5)+
   [[-32,-14],[-3,-4],[35,-13],[13,-30],[-13,-34]].map(([x,y],j)=>orb(x,y,5.6,[red,metal,'#5ee4f1',ruby,metal][j])).join(''))+
   star(0,-66,18)+bow(-21,0,.87,ruby,-13)+bell(-20,6,.6)+spark(37,-34,7))
 case 4: return (
   P('M-55 0Q-64 -38 -39 -58Q-20 -72 21 -63Q55 -58 72 -27Q51 -36 40 -28L53 0Z',ruby,ink,3.5)+
   L('M-42 -27Q-40 -49 -21 -52','#ff9385',4)+L('M30 -52Q28 -44 40 -28','#9d1028',3.5)+
   flake(-12,-34,15,white)+dots('M-43 -18Q-23 -27 32 -17',gold,3,6)+
   C(72,-29,15,fur,ink,2.6)+C(69,-34,7,white)+
   furstrip('M-50 -4Q1 10 50 -3',19)+holly(32,-5,.9,14)+bell(32,5,.68))
 case 5: return (
   pos(5,-57,P('M-4 4Q-16 -24 8 -42L11 -39L13 -42Q31 -12 -4 6Z',ruby,ink,2.7)+L('M0 0L11 -33',gold,2.5)+L('M8 -21L14 -28M7 -18L1 -25',white,1.6),.93,16)+
   P('M-43 -59Q0 -69 43 -59L37 -4Q0 10 -38 -4Z',night,ink,3.4)+
   P('M-47 -61Q0 -72 47 -61L44 -50Q0 -60 -44 -50Z',metal,ink,2.2)+
   L('M-35 -49L-30 -7M35 -49L30 -7','#db4346',6)+
   twin(chain('M0 -23Q28 -16 40 -44')+dots('M2 -19Q30 -12 40 -39',gold,2.6,4))+
   P('M-44 -9Q0 -15 44 -9L42 1H-42Z',metal,ink,2)+P('M-42 1Q0 -2 42 1Q6 24 -42 1Z','#231c33',ink,2)+L('M-29 4Q0 12 29 4',gold,1.4)+star(0,-32,16)+C(0,-32,4,ruby))
 case 6: return (
   twin(L('M31 -5Q38 -37 51 -42Q72 -48 70 -71M52 -43Q43 -55 48 -70M64 -49Q88 -51 89 -66','#5a2c31',14)+
     L('M31 -5Q38 -37 51 -42Q72 -48 70 -71M52 -43Q43 -55 48 -70M64 -49Q88 -51 89 -66','#cb8145',9)+
     L('M32 -11Q38 -32 50 -41M48 -70L46 -58M69 -66L67 -57M80 -56L87 -63','#fddb97',3)+
     L('M29 -28Q72 -17 80 -55',ink,1.8)+orb(51,-27,4.5,ruby)+orb(72,-37,4.6,metal))+
   P('M-48 -7Q0 -38 48 -7L52 5Q0 10 -52 5Z',body,ink,2.3)+
   furstrip('M-49 -2Q0 7 49 -2',12)+holly(0,-12,1.23)+bow(0,6,.65,ruby))
 case 7: return (
   twin(P('M2 -8L27 -52L29 -26L51 -42L48 -18L70 -28L54 4Z',metal,ink,2.6)+
    P('M8 -6L26 -37L27 -13L48 -30L42 -8L55 -16L51 -1Z',night,'#693765',1.3)+
    gem(37,-12,6,'violet',1.05,21)+chain('M58 -11Q74 6 93 9L96 49')+dots('M60 -10Q77 18 92 13',white,3.4,6.1)+
    star(96,42,6.5)+gem(97,58,5.2,'violet')+spark(69,-30,6.5))+
   crescent(0,-48,34,-18)+star(10,-51,14)+band()+gem(0,-8,13,'violet')+
   twin(dots('M0 9Q24 24 54 4',white,3.5,5.1)+bead(56,-2,4.3))+
   gem(0,16,5,'ice')+flashes([[-29,-56,9],[22,-73,6],[-46,-5,7],[46,-30,7]]))
 case 8:return (
   twin(peacock(5,-10,.63,55)+peacock(4,-12,.87,28))+peacock(0,-5,1.04,0)+
   twin(P('M0 4Q25 -19 61 -17Q56 -1 13 9Z',metal,ink,2.2)+scroll(33,-7,9,34)+gem(51,-5,5,'mint')+
   chain('M55 -2Q92 -3 96 44')+bead(91,19,3)+gem(96,48,6,'mint',1.6))+
   band()+twin(dots('M0 10Q20 19 46 4',gold,3.8,5.6))+gem(0,1,13,'mint')+gem(0,21,5,'blue')+flashes([[34,-51,7],[-16,-54,7],[6,-6,7]]))
 case 9: return (
   twin(P('M0 -42Q10 -53 26 -27L44 -42Q56 -25 52 -4L0 9Z',metal,ink,2)+gem(25,-32,8,'ice')+
    gem(44,-35,6,'pink')+leaf(48,-10,48,1,metal)+
    chain('M36 -5Q97 -17 94 47')+dots('M34 2Q75 -6 86 18L94 41',pearl,5.7,6.1)+gem(94,53,7,'ice',1.45))+
    gem(0,-48,15,'ice',1.58)+twin(rose(48,-7,.93,22)+rose(24,-15,1.18,-25))+rose(0,-8,1.24)+
    twin(dots('M0 6Q19 27 52 5',pearl,5.5,6.5))+gem(0,16,6,'pink',1.3)+flashes([[6,-58,11],[-37,-29,7],[25,13,5]]))
 case 10:return (
   P('M-52 -3L-40 -38L0 -61L40 -38L52 -3Q0 18 -52 -3Z',night,ink,3)+
   twin(P('M15 -20Q70 -35 83 -84Q89 -15 29 -4Z',metal,ink,3)+L('M38 -18Q66 -28 78 -59',white,2.8)+
    P('M40 -14L75 -24L59 -5L72 -8L55 7L65 8L50 16L36 0Z',gilt,ink,2.4)+
    P('M4 -35Q17 -57 47 -52L31 -35L43 -29L19 -15Z',ruby,ink,2)+
    P('M3 -17L45 -39L33 -15L13 -7Z',metal,ink,1.9)+
    P('M9 -12L38 -21L24 -7Z','#ff4029',ink,1.9)+L('M21 -12L28 -15','#fff489',2.7)+
    scroll(43,0,8,30)+gem(56,15,6,'red'))+
   P('M0 -70L14 -41L9 -6L0 13L-9 -6L-14 -41Z',metal,ink,2.4)+gem(0,-32,10,'red',1.64)+flashes([[-53,-26,9],[7,-43,8],[54,0,6]]))
 case 11:return (
   P('M-45 -4L-55 -49Q-44 -68 -16 -56L0 -63L16 -56Q44 -68 55 -49L45 -4Z',body,ink,3.3)+
   twin(L('M0 -57Q31 -80 48 -46L38 -5',ink,10)+L('M0 -57Q31 -80 48 -46L38 -5',metal,7)+
    dots('M2 -58Q32 -74 46 -45L40 -14',white,3.4,5.5)+P('M4 -8Q22 -47 31 -34L36 -18L53 -38L49 -6Z',metal,ink,2.2)+
    gem(29,-19,6.6,'blue')+fleur(50,-37,.63)+gem(49,-50,5.6,'blue'))+
   L('M0 -61V-7',ink,13)+L('M0 -61V-7',gold,10)+dots('M0 -57V-28',white,4.1,6.3)+
   fleur(0,-76,.85)+gem(0,-62,7,'blue',.92)+band()+dots('M-46 -2Q0 9 46 -2',white,3.3,6)+gem(0,-10,13,'blue')+flashes([[8,-20,8],[36,-56,9],[-43,1,6]]))
 case 12:return (
   twin(P('M6 -20Q40 -45 83 -7L110 30L101 115L115 147L77 144L79 106L94 51L63 16L19 4Z',night,ink,3.3)+
    L('M58 -15L93 18L102 37L93 114L102 139',gold,12,'stroke-dasharray="5 6"')+
    P('M75 137L108 137L113 151L75 151Z',metal,ink,2)+L('M82 145H108','#07bbcb',3)+gem(95,145,6,'blue',.88)+
    L('M96 42L83 108',gold,3)+P('M94 5L84 -17L73 11L87 31Z',metal,ink,2.2)+gem(83,6,6,'mint'))+
   P('M-79 -12Q0 -63 79 -12L69 6Q0 -9 -69 6Z',metal,ink,3)+
   L('M-66 -9Q0 -39 66 -9','#0b548c',7)+dots('M-66 -9Q0 -39 66 -9',gold,4,7)+
   C(0,-49,22,gilt,ink,2.7)+C(0,-49,16,ruby,'#fff5ba',2)+
   P('M-2 6C-37 -37 -4 -56 9 -45Q22 -33 2 -29Q32 -13 4 8Z',metal,ink,2.6)+
   C(4,-38,2.1,ink)+L('M-9 -29L-9 -18','#176591',2.6)+gem(0,0,11,'mint')+flashes([[19,-59,8],[-48,-17,7]]))
 }
}

function present(x,y,k,a,f,r){
 return pos(x,y,P('M-20 -1H20V33H-20Z',f,ink,2)+P('M-23 -5H23V5H-23Z',f,ink,2)+
 P('M-4 -5H4V33H-4Z',r,ink,1.35)+L('M-18 -2H-7',white,1.8)+bow(0,-7,.59,r),k,a)
}
const scallop=(x,y,s)=>pos(x,y,P('M-21 -4Q-16 20 0 12Q16 19 21 -4',body,ink,2),s)
function skirt(i){
 const d='M-52 -94C-87 -96 -83 -47 -119 -24Q-110 2 -55 -9L55 -9Q110 2 119 -24C83 -47 87 -96 52 -94Z'
 return P(d,night,ink,3)+P(d,'url(#@wd-body-pattern)',null,0,op(.32))
}
function train(i){
 switch(i){
 case 1: return skirt(i)+twin(
   P('M43 -105Q83 -95 81 -76Q96 -33 116 -22Q92 -11 57 -16Z',body)+
   L('M78 -53Q86 -26 92 -18','#46a0dc',4)+
   flake(87,-41,10)+spark(100,-28,5)+furstrip('M46 -13Q97 -7 114 -22',13)+
   P('M56 -103Q94 -92 91 -44L78 -38L69 -88Z',gilt)+
   rep(4,j=>pos(75+j*3,-89+j*14,twin(P('M0 8Q-17 2 -9 -11Q0 -9 0 8Z',fur,'#7e6682',1.5)),1,-24+j*5))+
   P('M84 -48Q93 -44 94 -31L90 -33L88 -27Q73 -37 84 -48Z',fur)+bow(84,-48,.59,body,-16)+gem(84,-48,5.8)
 )
 case 2: return twin(
   pos(69,-70,L('M-4 42V-39C-4 -80 44 -79 40 -42',ink,18)+
   L('M-4 42V-39C-4 -80 44 -79 40 -42',white,13.5)+
   L('M-4 37V-39C-4 -80 44 -79 40 -42',red,13.4,'stroke-linecap="butt" stroke-dasharray="9 9"')+
   L('M-7 24V-39C-7 -84 47 -84 43 -43',white,2.8,op(.64)),1,27)+
   bow(86,-62,1.09,ruby,42)+sweet(89,-63,10))+
   skirt(i)+twin(P('M38 -93Q90 -92 114 -35Q134 -17 99 -12Q84 -2 69 -10L41 -29Z',body)+
   L('M80 -45Q94 -36 111 -36',white,6)+dots('M73 -11Q106 -5 118 -25',white,9.4,7.3)+
   L('M82 -34Q89 -24 98 -34Q106 -21 113 -30',white,3.4)+sweet(94,-40,9)+orb(113,-22,4,ruby))
 case 3: return twin(
   rep(3,j=>pos(0,-j*22,
     P('M39 -71Q78 -76 99 -43Q115 -23 131 -22Q121 -4 100 -11Q82 3 62 -8L32 -19Z',body,ink,3)+
     L('M77 -28Q106 -11 123 -22',gold,2.6)+L('M79 -42Q92 -20 112 -19','#6de996',2.8)+
     orb(102,-21,7,[ruby,metal,ruby][j])+star(82,-26,7.4)+C(116,-25,3.2,white),1-j*.106,0))+
   bow(83,-53,.62,ruby,26)+orb(86,-33,8,metal)+spark(112,-44,7))
 case 4: return twin(P('M27 -96Q73 -109 84 -65L108 -17Q95 -3 54 -9L33 -41Z',body)+
   furstrip('M53 -13Q94 -8 103 -19',13)+scroll(85,-31,9)+spark(78,-49,5))+
   pos(-105,-67,
    P('M12 -10C-27 -15 -48 22 -39 52C-24 67 28 65 39 52Q43 -6 12 -10Z',ruby,ink,3)+
    present(-12,-24,.77,-23,body,metal)+present(17,-31,.71,21,jade,metal)+
    P('M-20 -2Q-40 -14 -3 -8L37 -15L26 4Z',ruby)+
    L('M-17 1Q0 9 23 -3',ink,8)+L('M-17 1Q0 9 23 -3',gold,4.8)+
    L('M-10 5Q-33 9 -31 29','#ff8f79',3)+bow(2,2,.61,metal)+star(-9,33,14)+spark(-22,45,6)+spark(8,23,4),1,-5)
 case 5: return twin(P('M31 -97Q72 -105 84 -66Q95 -25 122 -13Q86 3 47 -20Z',fill('night'),ink,3)+
   chain('M74 -76Q94 -22 112 -15Q91 -9 72 -16')+star(88,-27,9)+
   rep(8,j=>L('M'+(49+j*4)+' -79l6 20',gilt,5.1))+P('M45 -83Q87 -103 87 -76L46 -70Z',metal,ink,2.2))+
   pos(-102,-39,P('M-30 -18H30V19Q0 37 -30 19Z','#153572')+
    L('M-29 -15L-16 22L0 -11L16 22L29 -15',gold,3.6)+
    L('M-30 17Q0 33 30 17',ink,10)+L('M-30 17Q0 33 30 17',red,6)+
    O(0,-16,32,10,ruby,ink,2.5)+O(0,-18,30,7,white,ink,1.9)+
    rep(5,j=>orb(-28+j*14,19-Math.pow(j-2,2)*1.7,2.8,metal))+
    twin(L('M-9 -20L16 -54',ink,6.4)+L('M-9 -20L16 -54',gold,3.6)+orb(16,-54,5.2,metal)),1,-15)
 case 6: return twin(pos(70,-69,
    rep(6,j=>leaf(4,12,13+17*j,1.8))+
    P('M-28 -9Q8 16 36 -5V38Q22 53 -18 39Z',body,ink,3)+
    P('M-29 -3Q16 16 41 -3L39 13Q9 29 -28 14Z',ruby)+
    L('M-21 35Q17 49 32 34',white,3.5)+holly(22,13,.88,0)+bell(24,28,.8,-12),1,8))+
   present(-100,-86,.81,-19,jade,ruby)+present(-88,-51,.85,14,ruby,metal)+holly(-96,-52,.83)
 case 7: return twin(
   P('M44 -92C114 -120 95 -25 158 -38Q128 7 24 -9Z',night,ink,3)+
   P('M66 -113Q104 -81 144 -123Q124 -72 160 -54Q131 -36 70 -66Z',night,ink,3)+
   L('M80 -103Q114 -88 140 -116Q122 -74 154 -55Q134 -49 107 -59',metal,3)+
   L('M85 -93L107 -76L123 -89L136 -64L120 -57','#e3b6ff',1.7)+
   flashes([[108,-76,5],[123,-89,7],[136,-64,6],[120,-57,5]])+star(142,-115,8.8)+
   P('M47 -116C111 -94 74 -44 144 -51Q112 -13 70 -28L45 -50Z',body)+
   L('M48 -107Q98 -97 92 -64Q99 -42 136 -50Q110 -18 33 -37',metal,3)+
   L('M65 -96Q97 -94 89 -64Q98 -30 132 -41','#cc9cff',2.1)+
   L('M72 -14Q133 -18 155 -36',gold,3.8)+
   dots('M74 -19Q125 -20 138 -33','#ffe6b0',2.7,5.4)+
   L('M79 -47L108 -29L122 -43L95 -56L79 -47','#ffd991',1.2)+
   flashes([[78,-46,7],[107,-28,5],[122,-42,6],[95,-56,5]])+
   crescent(102,-80,17,9)+gem(116,-65,6.4,'violet')+star(136,-74,8)+
   chain('M86 -94Q80 -26 138 -50')+gem(107,-43,6,'violet')+spark(123,-84,9,gold))
 case 8: return twin(
   P('M25 -91L107 -177Q157 -130 151 -52L111 -15L21 -8Z',night,ink,3)+
   [[69,-101,1.22,25],[73,-97,1.23,47],[78,-83,1.20,70],[76,-63,1.14,87],[67,-46,1.06,107],
    [50,-66,.84,51],[45,-45,.83,79],[32,-32,.79,104]].map(args=>peacock(...args)).join('')+
   chain('M63 -60Q107 -15 128 -60')+gem(97,-39,7,'mint')+star(125,-55,6)+
   spark(107,-118,11)+spark(148,-75,8))
 case 9: return twin(
   rep(5,j=>pos(31,-43,P('M8 7C-10 -79 -63 -87 -22 -126Q0 -144 23 -127C61 -91 5 -84 8 7Z',j%2?body:fill('rose'),'#692244',2.4)+
     L('M0 0Q-11 -82 0 -120M4 -21Q28 -75 24 -106','#ffead2',2)+
     dots('M-20 -120Q1 -91 21 -118',white,4,6)+gem(1,-107,6.2,'ice'),[.86,.96,.98,.89,.76][j],41+j*16))+
   P('M46 -78Q64 -47 134 -25Q132 -1 47 -9Z',body,ink,2.6)+
   L('M67 -14Q115 -6 132 -25',white,4)+dots('M69 -24Q94 -11 116 -25',pearl,5,6)+
   dots('M95 -60Q128 -36 145 -62',white,4.2,6)+gem(128,-50,6,'ice')+leaf(98,-41,71,1.22)+rose(105,-36,.92,0)+rose(83,-40,.7,-32)+
   gem(130,-27,6,'ice')+spark(120,-77,9))
 case 10: return twin(
   P('M43 -68Q101 -93 103 -123Q113 -150 163 -165Q145 -142 165 -61Q141 -75 137 -29Q97 -46 72 -13Z',ruby,ink,3.1)+
   P('M57 -62Q103 -120 109 -124C115 -151 146 -159 163 -165Q133 -129 161 -71Q118 -86 136 -36Q107 -61 77 -37Z',night,ink,2.8)+
   P('M57 -65L110 -130L154 -159Q113 -125 157 -74Q134 -79 124 -113Q118 -90 137 -34L99 -89L80 -38Z','#991731')+
   L('M74 -70L114 -129L155 -160Q126 -125 159 -70M115 -121Q108 -96 135 -37M113 -122L90 -43',metal,4.8)+
   P('M89 -107L125 -160L121 -132L141 -142L125 -111L106 -100Z',metal,ink,2.3)+
   gem(112,-117,10,'red',1.25,26)+
   rep(3,j=>pos(66,-62+j*16,P('M-11 -9Q18 -9 47 -26Q45 9 13 17L-7 7Z',night)+
     L('M1 6L14 10Q34 2 44 -21',gold,3.4),1-j*.14,0))+
   gem(90,-61,8,'red',1,31)+spark(141,-136,8))
 case 11: return twin(
   P('M40 -104Q94 -119 101 -81C118 -29 113 -24 144 -20Q118 8 36 -14Z',body,ink,3.3)+
   P('M55 -99Q81 -81 99 -31Q76 -10 47 -25Z',night)+
   L('M69 -75Q91 -51 87 -25M87 -80Q89 -47 111 -24','#719efd',3)+
   L('M79 -19Q128 -10 137 -24',metal,4.6)+fleur(98,-39,.84)+
   furstrip('M45 -93Q93 -118 100 -66Q107 -27 137 -19',19)+
   [[77,-95],[90,-88],[96,-73],[103,-58],[107,-43],[116,-29],[132,-21]].map(([x,y],j)=>pos(x,y,P('M0 -5L3 4L0 2L-3 4Z','#292139',null),1,-j*9)).join('')+
   chain('M68 -87Q103 -45 103 -70')+gem(99,-70,8,'blue')+spark(95,-24,6))
 case 12: return twin(
   P('M37 -74Q120 -96 172 -179C176 -108 149 -40 68 -34Z',night,ink,3.5)+
   rep(8,j=>pos(54,-69,P('M-3 0C-19 -63 -17 -122 0 -151Q24 -116 14 -76L7 0Z',j%2?body:night,ink,2.5)+
     P('M-12 -108Q-10 -137 0 -151Q13 -128 14 -107Q0 -111 -12 -108Z',metal,ink,2)+
     L('M-2 -42L0 -106','#69f5ef',2.55)+L('M-9 -98Q-1 -102 12 -98',gold,3.3),1-j*.066,45+j*9.9))+
   P('M49 -64Q74 -121 149 -127Q133 -101 53 -41Z',metal,ink,2.5)+
   P('M69 -69Q87 -103 137 -122L88 -72Z',body,ink,2)+
   gem(107,-93,9,'mint',1.33,46)+C(82,-66,8,metal,ink)+spark(150,-150,11))
 }
}

const shield=(x,y,f=metal)=>pos(x,y,P('M-11 -14L0 -10L11 -14L8 7L0 15L-8 7Z',f,ink,2)+L('M-7 -7L0 -3L7 -7',white,1.9)+star(0,4,6,ruby))
function scarab(x,y,s){
 return pos(x,y,
   twin(P('M6 -4L25 -10L18 1L5 6Z',metal,ink,1.9)+L('M9 0L19 -5','#245192',2.6))+
   C(0,-9,6,metal,ink)+O(0,3,10,12,jade,ink,2.3)+L('M-8 1Q0 -4 8 1M0 -2V14',gold,2.3)+C(-4,4,1.9,white),s)
}
function jacket(i,d){
 const outline='M-43 -126Q-67 -89 -77 -52Q-89 -9 -51 -9Q0 -3 51 -9Q89 -9 77 -52Q67 -89 43 -126Z'
 const fillBase=P(outline,body,ink,3.4)+P(outline,'url(#@wd-body-pattern)',null,0,op(.44))+
 P('M-79 -38Q-70 -5 0 -20Q68 -4 79 -38C78 -14 71 -5 0 -7C-67 -5 -80 -14 -79 -38Z',ink,null,0,op(.27))
 const seam='M-76 -28Q-68 -11 0 -15Q68 -11 76 -28'
 const edge=L(seam,ink,6.4)+L(seam,d,4)+dots('M-72 -34Q-63 -17 0 -21Q63 -17 72 -34',white,3.5,6.3)
 const belt=(b)=>L('M-76 -47Q0 -29 76 -47',ink,13)+L('M-76 -47Q0 -29 76 -47',b,9.4)
 const detail=()=>{
 switch(i){
 case 1: return furstrip(seam,13)+furstrip('M0 -100V-15',12)+twin(flake(62,-47,11)+flake(57,-29,6)+
    L('M12 -88L12 -21',white,2.2))+rep(3,j=>gem(0,-33-16*j,5.3,'blue',1))
 case 2: return edge+L('M-72 -28Q-59 -14 -43 -24T-12 -22T17 -22T48 -23T75 -31',white,7)+
    belt(ruby)+sweet(0,-38,11)+twin(sweet(65,-41,9.5))+L('M-15 -70Q0 -55 15 -70',white,4)
 case 3: return twin(rep(3,j=>pos(0,-j*22,
    P('M-1 -36L52 -57Q60 -34 80 -27Q70 -10 56 -15Q37 -3 22 -19Q9 -9 -1 -16Z',body,ink,2.3)+
    L('M0 -25Q17 -11 36 -29Q59 -15 78 -27',gold,3)+orb(64,-24,6,j%2?metal:ruby)+spark(51,-33,4),1-.075*j)))+
    rep(3,j=>orb(0,-25-j*21,5.6,j%2?metal:ruby))
 case 4: return furstrip(seam,13)+furstrip('M0 -100V-17',13)+twin(scroll(62,-42,11)+L('M11 -80V-22',gold,2.5))+
    belt('#3e222e')+P('M-10 -46H10V-31H-10Z',metal)+P('M-5 -42H5V-35H-5Z',ink,null)
 case 5: return edge+P('M-21 -98L-18 -25L0 -15L18 -25L21 -98Z',night,ink,2.4)+
    rep(4,j=>pos(0,-76+j*14,twin(chain('M0 1Q10 2 27 -5')+orb(12,0,3.6,metal))))+
    twin(P('M46 -96Q67 -101 77 -78L50 -70Z',metal)+dots('M56 -74L76 -79',gold,5,4))
 case 6: return furstrip(seam,12)+belt(ruby)+twin(flake(66,-51,9)+L('M10 -26V-74',white,2.6,'stroke-dasharray="4 5"'))+
    P('M0 -54L14 -39L0 -24L-14 -39Z',white,ink,1.9)+C(0,-39,6.8,ruby,ink)
 case 7: return edge+arcs(-33,gold,white)+twin(P('M0 -97Q33 -56 79 -62Q84 -21 26 -26L0 -44Z',night,ink,2.8)+
    chain('M0 -46Q34 -33 74 -52')+chain('M0 -54Q29 -12 75 -38')+star(64,-45,9)+spark(60,-26,7))+
    crescent(0,-40,11)+gem(0,-23,5,'violet')
 case 8: return edge+twin(pos(0,0,peacock(56,-24,.58,9)))+
    rep(3,j=>pos(0,-63+18*j,P('M-18 -13Q-18 7 0 13Q18 7 18 -13L0 -7Z',jade,ink,2.2)+
    L('M-16 -8Q-14 5 0 10Q14 5 16 -8',gold,2.8)+gem(0,0,5,'blue',1)))
 case 9: return edge+twin(P('M32 -75Q60 -73 73 -26Q36 -6 0 -34Z',fill('rose'))+dots('M8 -32Q42 -6 71 -28',white,6.2,7)+
    rose(63,-41,.78)+L('M-10 -77L10 -62L-10 -47L10 -32',white,2.3))+gem(0,-27,7,'pink')
 case 10: return edge+twin(rep(3,j=>pos(0,-69+j*19,P('M-1 -16L22 -6L70 -24L72 -7L18 10L-1 4Z',night,ink,2.7)+
   L('M0 -11L22 -1L69 -19',metal,4)+L('M32 2L68 -9','#d22f22',2.3)+C(61,-10,3.2,gold,ink),1-j*.018)))+shield(0,-37)
 case 11: return edge+twin(fleur(61,-43,.88)+L('M10 -69L10 -24',gold,2.4))+belt(night)+
    chain('M-63 -80Q-18 -10 48 -68')+fleur(0,-38,.85)
 case 12: return edge+rep(3,j=>pos(0,-71+j*18,P('M-70 -19Q0 0 70 -19V0Q0 16 -70 0Z',night,ink,2.5)+
   L('M-67 -12Q0 6 67 -12',metal,5.1)+L('M-65 -5Q0 11 65 -5','#22ecde',2)))+
   P('M-14 -70H14L10 -21L0 -12L-10 -21Z',metal)+gem(0,-34,7,'blue')
 }
 }
 return fillBase+detail()
}
function collar(i,d){
 const band='M-52 -8Q0 18 52 -8'
 const flat=(c,f,w=14)=>L(band,ink,w+5)+L(band,c,w)+L('M-49 -9Q0 13 49 -9',f,2.7)
 const gems=(type)=>twin([19,35,49].map((x,k)=>gem(x,5-k*4,6-k*.45,type,1.04,-k*9)).join(''))
 switch(i){
 case 1:return furstrip(band,19)+dots('M-48 -2Q0 26 48 -2',white,4.4,6)+flake(0,11,18,'#2d7bb7')+flake(0,11,15.6,white)+gem(0,11,7.3,'aqua')
 case 2:return flat(fur,red,16)+dots('M-45 2Q0 20 45 2',white,6,6)+bow(0,10,1.13)+sweet(0,10,11)
 case 3:return flat(jade,gold)+twin(holly(39,1,.74)+bell(9,23,.89,-16))+bow(0,8,.95,ruby)+gem(0,8,6,'red',.89)
 case 4:return furstrip(band,19)+twin(scroll(20,9,11,78))+holly(-40,1,.86)+C(0,9,12,metal,ink,2)+star(0,9,10)+gem(0,9,4.8,'mint',1)
 case 5:return flat(night,gold)+twin(chain('M0 6Q16 34 50 -3')+chain('M0 12Q24 42 54 4')+orb(49,1,5.7,metal))+star(0,12,15)+gem(0,13,5,'red',1)
 case 6:return P('M25 0L46 7L33 41L26 37L19 41L12 36Z',ruby)+L('M16 24L36 30M18 19L38 25',white,2.6)+flat(ruby,'#ff9274',18)+
   L('M-49 -8Q0 18 49 -8','#ffe0ad',18,'stroke-linecap="butt" stroke-dasharray="3 16"')+
   holly(-35,4,.73)+bell(0,18,1.21)
 case 7:return flat(night,gold)+twin(chain('M0 13Q26 36 52 -1')+dots('M3 26Q22 31 44 11',gold,3.5,5)+star(44,2,8))+
   P('M0 -2L7 7L20 10L9 18L0 33L-9 18L-20 10L-7 7Z',metal)+gem(0,12,10,'violet')+spark(-7,5,5)
 case 8:return flat(metal,'#065857',18)+gems('mint')+twin(leaf(0,17,58,.92))+C(0,12,15,gilt,ink,2.4)+
   C(0,12,11.8,night)+gem(0,12,9.1,'blue')+gem(0,30,4.8,'mint')+spark(8,5,5)
 case 9:return flat(fill('rose'),white)+dots('M-51 -5Q0 29 51 -5',pearl,8.2,8.8)+
   dots('M-50 0Q0 44 50 0',white,4.3,5.8)+twin(rose(25,10,.63))+gem(0,14,13,'ice',1.07)+spark(-9,7,7)
 case 10:return flat(night,red,16)+twin(P('M2 12Q21 6 32 -8L31 -2L55 -11Q42 15 10 23Z',metal)+
   L('M11 18L41 3','#6e2120',2.9))+gem(0,14,13,'red',1.16)+spark(-5,5,6)
 case 11:return furstrip(band,18)+twin(C(34,3,2.8,ink)+C(47,-2,2.7,ink)+chain('M0 9Q22 38 46 4')+orb(43,1,5,metal))+
   rep(8,k=>pos(0,13,P('M-6 -8L0 -20L6 -8Z',metal,ink,1.2),1,45*k))+C(0,13,13,metal,ink)+gem(0,13,10,'blue',1.04)
 case 12:return L('M-50 -5Q0 49 50 -5',ink,24)+L('M-50 -5Q0 49 50 -5',metal,20)+
   L('M-50 -5Q0 49 50 -5','#104591',12,'stroke-linecap="butt" stroke-dasharray="6 3"')+flat(body,gold,12)+scarab(0,11,1.24)
 }
}
export function atelierMotif(item,side){
 switch(item.index){
 case 1:return flake(0,0,11.8)+gem(0,0,4.1,'ice',1)
 case 2:return sweet(0,0,10.8)
 case 3:return holly(0,2,.57,4)
 case 4:return scroll(0,0,10,40)+spark(-8,5,4)
 case 5:return L('M-12 -8L0 -2L12 -8M-12 -1L0 6L12 -1M-12 5L0 12L12 5',metal,3.8)
 case 6:return flake(0,0,11)
 case 7:return crescent(0,0,11,-14)+spark(5,-4,6)
 case 8:return peacock(0,16,.36,0)
 case 9:return rose(0,0,.65,21*side)
 case 10:return shield(0,0)
 case 11:return fleur(0,0,.86)
 case 12:return gem(0,0,9,'mint')
 }
}
export function atelierTrim(item){
 const i=item.index
 if([1,4,6].includes(i))return furstrip('M-16 1Q0 6 16 1',10)
 if(i===2||i===9)return L('M-17 -1Q0 6 17 -1','#c42658',2.6)+dots('M-17 6Q0 12 17 6',white,5.5,6)
 return L('M-18 0Q0 6 18 0',item.palette[1],3.1)+gem(0,3,5.2,starJewels[i],.85)
}
export function atelierCut(item,width){
 const i=item.index,[a,d,c,b,e]=item.palette
 const size=Math.max(.91,Math.min(1.22,1+(width-1)*.56))
 return {n:100+i,id:item.id,v:0,atelier:item,shell:false,sweater:false,sailor:false,flare:false,
  col:{a,b,d,light:white,ink,gold,e},sleeveBase:a,r:(i===1||i===4?18.6:17.9)*size,size}
}
function pieces(item){
 if(!memo.has(item.id)){
  const i=item.index, [a,b,c,d]=item.palette
  memo.set(item.id,{
   head:headDesign(i)+(item.premium?'<g data-part="atGleam">'+flashes([[],[],[],[],[],[],[],[[-6,-14,8],[12,-57,7]],[[6,-5,9],[-15,-62,6]],[[7,-58,9],[-36,-19,6]],[[5,-37,8],[-64,-42,7]],[[6,-17,10],[-32,-62,7]],[[7,-54,9],[-78,7,6]]][i])+'</g>':''),
   neck:pos(0,78,collar(i,d)),
   back:train(i),
   body:defs(i,a,b,c,d)+jacket(i,d)
  })
 }
 return memo.get(item.id)
}
export function atelierPart(item,slot,look={},p={}){
 const art=pieces(item)[slot]
 if(!art)return ''
 const y=p.bare?-71:look.ears==='fold'?-73:-75
 const scale=p.bare?.94:look.ears==='fold'?1.03:look.ears==='big'?.955:1
 return '<g pointer-events="none" '+(slot==='body'?'data-wear':'data-outfit-'+slot)+'="'+item.id+'">'+(slot==='head'?pos(0,y,art,scale):art)+'</g>'
}
