import {atelierItem,atelierPart,atelierCut,atelierMotif,atelierTrim} from './atelier.js'
import { packGear, packImage } from '../packs.js'
// Pure ESM. Runtime vector art for the 960 wearables. Static PNG/SVG thumbnails can stay lazy.
// Wardrobe artwork. Each layer is expressed in local rig coordinates.
function wear(section, n, v, c) {
  'use strict'
  const {a,b,d,e,f,ink:k,light:w,shade:s,gold:y}=c
  const g='url(#fabric)', pat='url(#pattern)', none='none'
  const paint=(fill,sw)=>` fill="${fill}" stroke-width="${sw}"`
  const P=(shape,col=g,sw=4)=>`<path d="${shape}"${paint(col,sw)}/>`
  const L=(shape,col=k,sw=3)=>`<path d="${shape}" fill="none" stroke="${col}" stroke-width="${sw}"/>`
  const O=(x,h,r,col=w,sw=2.5,ry=r)=>`<ellipse cx="${x}" cy="${h}" rx="${r}" ry="${ry}"${paint(col,sw)}/>`
  const R=(x,h,width,height,r,col=g,sw=3)=>`<rect x="${x}" y="${h}" width="${width}" height="${height}" rx="${r}"${paint(col,sw)}/>`
  const alpha=(o,t)=>`<g opacity="${o}">${t}</g>`
  const T=(x,h,t,r=0,q=1)=>`<g transform="translate(${x} ${h}) rotate(${r}) scale(${q})">${t}</g>`
  const rep=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join('')
  const pair=(t,mid=120)=>t+`<g transform="translate(${mid*2} 0) scale(-1 1)">${t}</g>`
  const fan=(x,h,ct,fn,start=0,arc=360)=>rep(ct,i=>T(x,h,fn(i),start+i*arc/ct))
  const tint=(shape,fill=g,op=.42,sw=4)=>P(shape,fill,sw)+alpha(op,P(shape,pat,0))
  const shine=(shape,sw=4)=>alpha(.73,L(shape,w,sw))
  const shadow=(shape)=>alpha(.23,P(shape,k,0))
  const stitch=(shape,col=w)=>`<path d="${shape}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 5"/>`
  const dot=(x,h,r=5,col=y)=>O(x,h,r,col,2.3)+O(x-r*.24,h-r*.34,r*.31,w,0)
  const star=(x,h,r=10,col=y,sw=2)=>T(x,h,P('M0-11 3-4 11-3 5 3 7 11 0 7-7 11-5 3-11-3-3-4Z',col,sw*11/r),0,r/11)
  const glint=(x,h,r=7,col=w)=>T(x,h,P('M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10Z',col,0),0,r/10)
  const drop=(x,h,r,col,ang=0)=>T(x,h,P('M0-14C-5-4-10 0-10 5A10 10 0 0 0 10 5Q10 0 0-14Z',col,2.5)+shine('M-6 5L-4 1',2.8),ang,r/10)
  const gem=(x,h,r=12,col=d)=>T(x,h,P('M0-14 10-2 0 14-10-2Z',col,2.5)+P('M0-14V-2H-10Z',w,0)+shadow('M0 14V-2H10Z'),0,r/12)
  const petal=(col)=>P('M0 0C-25-10-9-31 0-34C9-31 25-10 0 0Z',col,1.45)+shine('M-6-17Q-6-22-2-26',1.75)
  const leaf=(x,h,ang,q=1,col=b)=>T(x,h,P('M0 0Q-18-20 1-36Q17-13 0 0Z',col,2.6)+L('M0-2Q-4-15 0-24',k,1.9),ang,q)
  function flower(x,h,q=1,col=w,mid=y,ct=7) {
    return T(x,h,fan(0,0,ct,()=>O(0,-10,6,col,2.2,8))+dot(0,0,7,mid),0,q)
  }
  const rose=(x,h,q=1,col=b)=>T(x,h,fan(0,0,5,()=>O(0,-8,11,col,2.5,10))+O(0,0,11,col)+L('M-10 0Q-4 5 3 0Q5-6-1-5Q-5-5-4-1M4-10Q12 0 2 10',k,2.3)+shine('M-11-8Q-9-12-6-13',2),0,q)
  const wing=(x,h,ang,q,col=w)=>T(x,h,P('M0 0Q-37 6-42-11L-32-11Q-48-15-47-25L-37-22Q-51-32-48-41Q-37-34-12-29Q4-27 0 0Z',col,3)+L('M-35-22L-15-17M-32-11L-16-9',k,2),ang,q)
  const plume=(x,h,ang,q,col=d)=>T(x,h,P('M0 0Q-26-17-15-36L-9-29Q-17-44 2-58Q16-50 13-33L8-24L16-29Q15-8 0 0Z',col,3)+L('M0 1Q-4-21 2-44',k,2)+shine('M-7-41L-4-46',2),ang,q)
  const bow=(x,h,q=1,col=b,ang=0)=>T(x,h,pair(P('M0 0Q-31-26-30-10L-28 11Q-26 18 0 0Z',col,3)+L('M-17-2L-6 0',k,2.5),0)+R(-7,-8,14,16,5,d),ang,q)
  const rosette=(x,h,q=1)=>T(x,h,P('M-11 2L-16 27-4 21 0 30 4 21 16 27 11 2Z',b,2.7)+fan(0,0,10,i=>P('M-6-7L-7-17 0-20 7-17 6-7Z',i%2?d:b,2))+dot(0,0,11,y)+star(0,0,6,w,1.2),0,q)
  const fish=(x,h,q=1,col=d,ang=0)=>T(x,h,P('M-20-11L-10-4Q8-21 21 0Q8 21-10 4L-20 11Z',col,2.8)+O(10,-2,2.2,k,0)+L('M4-8Q-2 0 4 8',k,2),ang,q)
  const anchor=(x,h,q,col=w)=>T(x,h,O(0,-13,5,col,2.7)+L('M0-8V19M-10-3H10M-17 6Q0 30 17 6',col,5)+P('M-21 1L-11 5-20 11ZM21 1L11 5 20 11Z',col,0),0,q)
  const cloud=(x,h,q,col=w)=>T(x,h,P('M-26 10C-40 9-40-11-23-9C-18-29 9-28 11-11C30-21 43 8 24 10Z',col,2.8)+shadow('M-34 1Q-13 9 29 3L24 9H-25Z'),0,q)
  const moon=(x,h,q,col=y)=>T(x,h,P('M6-17C-24-20-24 18 0 18Q16 18 19 1Q-7 15 6-17Z',col,2.7),0,q)
  const flakes=(x,h,q=1,col=w)=>T(x,h,fan(0,0,6,()=>L('M0 0V-16M-5-12L0-7 5-12',col,3)),0,q)
  const chain=(ct,fn,r=3,col=w)=>rep(ct,i=>{const [x,h]=fn(i); return dot(x,h,r,col)})
  function clothing(){
    const cut = [
      'M86 21Q59 29 51 54L34 160Q29 191 58 195Q120 205 182 195Q211 191 206 160L189 54Q181 29 154 21Z',
      'M90 22Q53 28 44 66L25 158Q17 185 47 191Q120 210 193 191Q223 185 215 158L196 66Q187 28 150 22Z',
      'M83 23Q42 31 38 69L35 151Q29 171 44 181L56 192Q120 205 184 192L196 181Q211 171 205 151L202 69Q198 31 157 23Z',
      'M82 20L53 33Q41 42 44 75L55 114L32 176Q27 188 55 194Q120 204 185 194Q213 188 208 176L185 114L196 75Q199 42 187 33L158 20Z'
    ]
    const arm=[
      'M81 28Q55 22 35 53L17 90Q23 107 56 111L81 80Z',
      'M80 27Q33 23 27 74L14 138Q16 151 53 155L81 90Z',
      'M85 29Q32 13 16 70Q5 105 37 120L68 108L90 69Z',
      'M87 27L44 28Q22 35 20 61L15 131Q28 145 52 144L82 77Z'
    ]
    const ends=['M22 82Q31 94 57 97','M17 121Q27 131 54 132','M24 109Q37 115 64 100','M17 114Q35 128 51 125']
    const body=(i=0,j=0,col=g,accent=col,op=.5)=>{
      const sleeve=j<0?'':pair(tint(arm[j],accent,.32)+L(ends[j],b,7)+L(ends[j],k,2)+shine('M35 62Q39 48 51 42'))
      return (c.live?'':sleeve)+tint(cut[i],col,op)+shadow('M53 163Q87 190 177 167L186 117L193 174L176 192Q121 201 63 192Z')+shine('M65 54Q68 44 78 40')+stitch('M52 178Q120 197 188 178')
    }
    const band=(col=b)=>P('M44 172Q120 188 196 172L194 190Q120 208 46 190Z',col,3)+rep(17,i=>L(`M${56+8*i} ${181+7*Math.sin(i*Math.PI/16)}l1 6`,k,1.65))
    const neck=(col=b)=>P('M79 23Q120 15 161 23Q156 64 120 65Q84 64 79 23Z',col,3.5)+P('M90 22Q120 14 150 22Q145 51 120 52Q95 51 90 22Z',s,3)
    const roll=(col=b)=>P('M77 24Q75 14 91 14Q120 19 149 14Q165 14 163 24L161 47Q120 63 79 47Z',col,3.5)+L('M83 27Q120 38 157 27',k,2.5)+rep(10,i=>L(`M${87+7.3*i} ${35+5*Math.sin(i*Math.PI/9)}v8`,k,1.8))
    const lapels=(col=b)=>pair(P('M85 16Q92 36 120 62L95 52L75 69L67 33Z',col,3.5)+shine('M76 36L80 51',2.6))
    const placket=(ct=4)=>L('M120 58V185',k,3)+rep(ct,i=>dot(120,80+i*28,5,y))
    const patch=(x,h,q=1,col=b)=>T(x,h,P('M-21-18H21L18 12Q0 31-18 12Z',col,3.3)+stitch('M-16-11H16M-12 10Q0 20 12 10'),0,q)
    const paw=(x,h,q,col=w)=>T(x,h,O(0,4,8,col,1.5,6)+rep(3,i=>O(-8+i*8,i===1?-8:-4,3.4,col,1.2,4)),0,q)
    const seam='M49 153Q120 169 191 153'
    const trim=[
      ()=>P('M51 174Q120 190 189 174Q194 195 158 197Q120 201 82 197Q46 195 51 174Z',a,2.5)+stitch('M62 186Q120 201 178 186'),
      ()=>pair(L('M49 143L25 167M49 143L42 173',k,6)+L('M49 143L25 167M49 143L42 173',d,3)+bow(42,141,.72,b,-15)),
      ()=>T(66,58,patch(0,0,.76,d)+star(0,0,8,b,1.8),-19),
      ()=>T(163,116,R(-17,-6,34,12,5,b,2.5)+dot(-9,0,4,d)+dot(9,0,4,y),-31),
      ()=>pair(rep(4,i=>T(57+i*18,177+i*2.4,P('M-10-3Q-11 16 0 16Q11 16 10-3',d,2.4)+P('M-10-11Q-11 6 0 6Q11 6 10-11',b,2.4),7)))
    ][v-1]
    let art=''
    switch(n){
      case 1:
        art=body()+P('M78 23L120 76L162 23Z',s)+placket()+lapels()+patch(160,100,1.05,b)+paw(160,101,1.12,d)
        break
      case 2:
        art=body(2,1,g,g,.17)+pair(rep(5,i=>T(74,66+21*i,P('M0 15Q-19 4-11-10Q7-7 0 15Q16 5 10-10Q-3-5 0 15Z',a,2.4)+shine('M-7-4L-5 2',2))))+rep(6,i=>L(`M102 ${61+i*18}l18 11 18-11`,b,5))+band()+roll()
        break
      case 3:
        art=body(1,0,d,d,.08)+neck(b)+pair(P('M59 31L86 23L96 102H66Z',g)+stitch('M70 39L78 82'))+tint('M62 76Q120 84 178 76L181 111L208 142Q222 187 186 193Q120 205 54 193Q18 187 32 142L59 111Z')+pair(dot(77,92,7,y)+stitch('M41 142L70 115'))+leaf(124,135,35,.84,b)+flower(131,109,.89,w,y)+patch(120,145,1.32,a)
        break
      case 4:
        art=body(0,0)+P('M66 28L120 104L174 28Z',w)+rep(3,i=>L(`M${89+i*8} ${43+i*13}h${62-i*16}`,b,5))+pair(P('M65 20L120 95L58 65L49 36Z',b)+L('M57 37L65 58L92 72',d,3.5))+P('M114 94L92 145L114 137L120 122L132 155L150 144L126 94Z',d)+R(106,85,28,23,8,d)+anchor(171,135,.73,w)
        break
      case 5:
        art=tint('M73 24L95 19Q120 72 145 19L167 24Q162 92 205 101L211 174Q211 193 182 196Q120 203 58 196Q29 193 29 174L35 101Q78 92 73 24Z')+pair(L('M63 103Q89 77 82 33M45 111L39 169',b,8)+shine('M48 114L45 138',3))+L('M88 25Q120 89 152 25',b,7)+P('M128 72L93 120H117L108 148L149 101H126Z',d,3)+L(seam,b,6)
        break
      case 6:
        art=body()+neck()+R(106,47,28,55,5,a)+lapels()+fish(120,81,.81,d,-5)+stitch('M141 111Q164 118 180 109')
        break
      case 7:
        art=pair(P('M79 25Q39 32 37 84L47 125H88Z',b))+rep(4,i=>T(120,58+i*36,tint('M-68-21Q0-11 68-21Q92-20 91 4Q90 24 64 23Q0 33-64 23Q-90 24-91 4Q-92-20-68-21Z',g,.26)+shine('M-74-9L-31-5')+shadow('M-88 9Q0 34 88 9Q86 25 63 22Q0 32-63 22Q-86 24-88 9Z'),0,.85+i*.069))+roll()+L('M120 17V193',k,9)+L('M120 17V193',w,3)+R(113,53,14,24,6,y)+O(120,69,2,k,0)
        break
      case 8:
        art=body(2,1)+band()+P('M80 21Q120 1 160 21Q212 39 175 71L120 88L65 71Q28 39 80 21Z',b)+P('M71 38Q120 16 169 38L120 81Z',s)+P('M80 117Q120 122 160 117Q161 135 181 146L176 167Q120 177 64 167L59 146Q79 135 80 117Z',a,3)+pair(L('M98 62L93 109',k,7)+L('M98 62L93 109',w,3.5)+R(89,104,8,12,3,d,2))
        break
      case 9:
        art=body(2,3)+P('M63 32L124 125L170 28Z',s)+L('M71 179L152 49',k,10)+stitch('M71 179L152 49',w)+P('M87 17L126 94L75 75L83 61L58 50Z',b)+P('M152 16L105 124L175 85L161 68L186 53Z',b)+dot(85,68)+dot(161,78)+R(139,145,59,19,5,a)+R(148,143,20,23,3,y)+L('M158 149V161')+L('M56 122L84 107',k,7)+dot(58,121,4)
        break
      case 10:
        art=body(3,0,d,d,.12)+pair(P('M78 22L93 23L84 84H63Z',b))+tint('M69 60H171L179 120Q206 146 210 185Q191 207 174 190Q159 209 139 193Q120 210 101 193Q81 209 66 190Q49 207 30 185Q34 146 61 120Z')+L('M63 108Q120 121 177 108',b,12)+T(143,115,R(-14,-48,28,90,14,y)+rep(4,i=>L(`M-8 ${-30+i*17}l16 -6`,w,4)),28)+patch(120,148,1.48,b)
        break
      case 11:
        art=body(1,1)+L('M120 25V181',k,4)+P('M77 29Q120 12 163 29L194 72L136 86L120 79L104 86L46 72Z',b)+stitch('M56 67L104 79L120 71L136 79L184 67')+roll(d)+rep(3,i=>drop(120,96+i*29,6.7,d))+pair(P('M47 139L91 126L94 141L50 154Z',b,2.6)+shine('M42 161L50 105',4.5))
        break
      case 12:
        art=body(0,1)+pair(T(34,113,O(0,0,14,d,2.8,23)+stitch('M-8-10Q-10 13 0 17'),12)+rep(2,i=>T(78,91+52*i,P('M0-23L21 0L0 23L-21 0Z',b,2)+stitch('M-19-22L19 22M19-22L-19 22'))))+placket()+P('M83 16Q45 26 120 109Q195 26 157 16Q176 55 120 82Q64 55 83 16Z',d)+dot(120,108,6,y)
        break
      case 13:
        art=body(2,3)+neck()+band()+pair(T(49,74,R(-15,-17,30,34,3,d,2.8)+stitch('M-10-12H10V12H-10Z',k)+star(0,0,7,w,1.5),12))+pair(wing(96,131,-5,.98,d))+R(82,90,76,49,6,w)+L('M84 93L120 118L156 93M84 136L108 111M156 136L132 111')+dot(120,115,7,b)
        break
      case 14:
        art=body(2,1,g,g,.17)+band()+roll()+P('M37 124L80 72L101 95L130 60L164 99L183 82L203 125Q120 142 37 124Z',b,3)+P('M68 87L80 72L98 92L80 86L74 94ZM107 87L130 60L151 86L133 78L125 87L118 81Z',w,1.8)+rep(5,i=>T(56+i*32,142+6*Math.sin(i*.78),P('M0-26L-13-8H-8L-16 4H-10L-17 13H17L10 4H16L8-8H13Z',i%2?d:e,2.5)+L('M0 12V19',k,4)))+pair(flakes(45,81,.81)+flakes(74,57,.55))
        break
      case 15:
        art=pair(rep(9,i=>T(18+i*12,138+i*5.6,L('M0 0L-4 21',k,6)+L('M0 0L-4 21',i%2?b:d,3))))+tint('M80 24Q120 11 160 24Q207 50 230 134L120 191L10 134Q33 50 80 24Z')+roll()+pair(L('M21 126L120 176M30 99L120 141',b,9)+L('M35 110Q38 97 49 113T64 120T80 129T96 137T112 146L120 149',w,4)+stitch('M29 137L120 182'))+gem(120,86,17,d)
        break
      case 16:
        art=body(0,1)+lapels()+pair(cloud(37,144,.76,w)+moon(63,75,.6,y)+star(80,95,6,w,1.2))+P('M82 127C83 74 152 89 154 119Q171 113 182 126Q172 132 166 132L175 147Q160 147 153 136Q96 180 82 127Z',b,3)+P('M84 129Q122 153 154 132Q124 167 92 148Z',d,2)+L('M97 116Q104 125 111 116M119 127Q130 139 135 128',k,2.7)+O(99,127,5,f,0,2.4)+drop(115,82,4,d,-21)
        break
      case 17:
        art=body(2,3)+neck()+band()+O(120,113,51,k,3.5)+rep(3,i=>O(120,113,32+i*6,none,0))+L('M80 111Q82 83 109 74M85 111Q87 87 110 80M130 151Q153 146 158 125M132 144Q150 141 152 125',b,2.5)+O(120,113,21,d,3)+O(120,113,5,w)+pair(T(47,90,L('M-10 8V-13L10-18V3',w,4)+O(-15,9,6,w,0,5)+O(5,4,6,w,0,5),11))
        break
      case 18:
        art=body(0,1)+P('M53 65L117 73L104 119L46 107Z',d,2.5)+tint('M146 65L189 72L184 136L140 125Z',b,.87,2.5)+P('M89 119L143 114L152 172L100 180Z',e,2.5)+pair(stitch('M55 62L107 70M56 111L103 121L97 159',w)+patch(72,147,.86,b))+placket()+lapels()+flower(93,115,.69,w,d)+flower(152,96,.59,y,f)+flower(149,160,.55,f,b)
        break
      case 19:
        art=body(3,2)+neck(d)+pair(L('M65 74Q62 126 104 155',e,4)+leaf(70,104,33,.81,e)+leaf(84,130,-55,.82,e)+leaf(96,146,6,.58,e)+dot(67,117,11,y)+dot(92,139,9,f)+flower(72,83,.58,d,y))+rep(3,i=>T(120,87+i*33,P('M-13-6H13A13 13 0 0 1-13-6Z',y,2.6)+L('M0-6L-6 1M0-6L0 4M0-6L6 1',w,1.7)))
        break
      case 20:
        art=body(2,1)+roll()+band()+pair(patch(71,135,1.25,s))+rep(8,i=>{const h=[43,54,76,60,44,70,56,35][i];return T(42+19.5*i,164,R(0,-h,19.5,h,1,i%2?k:s,2)+rep(Math.floor(h/13)-1,j=>R(4,-h+6+13*j,10,6,1,[y,d,f][(i+j)%3],0)))})+L('M43 164H197',d,5)+moon(153,73,.78,y)+pair(glint(46,77,9,d)+glint(71,61,5,w))
        break
      case 21:
        art=body(3,0)+P('M77 24L162 143L181 122L93 17Z',b)+tint('M156 18L52 157L58 184L180 31Z',d,.47,3)+L('M50 139Q117 157 190 139',e,13)+pair(rep(4,i=>leaf(57+i*17,141+i*1.5,55,.68,i%2?e:f)))+gem(120,146,15,y)+leaf(76,54,-47,1,e)+leaf(69,51,6,.94,f)+rose(81,58,1.35,d)+rose(53,79,.87,b)+rose(104,80,.81,f)
        break
      case 22:
        art=body(1,2,g,g,.62)+neck(e)+rep(3,i=>T(120,84+i*37,tint('M-79-8Q-54-35-19-12T40-7Q61-18 79-8L88 17Q66 8 39 21T-20 22Q-61 3-88 19Z',[b,e,s][i],.5,2.8)+shine('M-64-11Q-42-16-28-7',2.6)))+fish(93,91,.96,f,6)+fish(131,121,.88,y,-16)+fish(81,147,.62,d,6)+fish(168,89,.69,d,-8)+chain(5,i=>[154+8*Math.cos(i*2),157-i*19],4,w)
        break
      case 23:
        art=body(3,3)+pair(rep(4,i=>P(`M120 106L${34+21*i} ${180+3*i}L${55+21*i} ${183+3*i}Z`,[e,f,b,d][i],2.7))+rep(3,i=>gem(61+i*22,73+i*10,15,[d,e,f][i])))+lapels(e)+L('M50 112Q120 123 190 112',k,10)+L('M50 112Q120 123 190 112',y,5)+gem(120,113,19,f)
        break
      case 24:
        art=body(0,3)+P('M75 25L120 127L165 25Z',s)+pair(P('M89 21L120 129L57 62L82 61L59 32Z',b,3)+shine('M76 69L103 96',3))+fan(120,111,15,i=>{const len=45+i%3*10;const col=[d,e,f,y,w][i%5];return L(`M0 -19V-${len}`,col,2.8)+dot(0,-len,3.7,col)+glint(0,-len-7,4,w)},16)+star(120,111,23,y,3)+gem(120,111,11,e)
    }
    if(n===15&&v===1) return art+P('M38 138L120 180L202 138Q184 164 120 194Q56 164 38 138Z',d,3)
    if(n===15&&v===5) return art+pair(rep(5,i=>T(32+i*17,129+i*8.8,P('M-10-5Q-10 14 0 14Q10 14 10-5',d,2.5)+P('M-10-10Q-10 4 0 4Q10 4 10-10',b,2.4),27)))
    return art+trim()
  }
  function costumes(){
    const round='M120 22C51 22 27 63 27 119C27 180 70 199 120 199C170 199 213 180 213 119C213 63 189 22 120 22Z'
    const taper='M80 25Q120 17 160 25Q195 41 212 164Q211 197 120 199Q29 197 28 164Q45 41 80 25Z'
    const plush=(shape=round,col=g,op=.4)=>tint(shape,col,op)+shadow('M44 152Q119 211 194 151Q171 195 120 194Q71 195 44 152Z')+shine('M65 58Q72 49 85 46',6)
    const rim=(col=b)=>P('M76 23Q120 11 164 23L165 40Q120 61 75 40Z',col,3.5)+shine('M83 29Q101 37 124 35',3)
    const string='M52 159Q120 178 188 159'
    const rear=v===4?P('M76 114L15 192Q38 214 120 204Q202 214 225 192L164 114Z',b)+pair(L('M39 194L76 149M63 203L93 162',d,4)):v===5?pair(P('M84 123L23 213L109 177Z',b)+P('M41 197L84 143L95 170Z',d,1.8)):''
    const front=v===1?rosette(174,136,.79):v===2?P('M86 21L47 66Q64 85 84 76Q105 73 120 42Q135 73 156 76Q176 85 193 66L154 21Z',b,3.5)+pair(stitch('M56 63Q84 85 109 46'))+dot(120,39,9,y):v===3?L(string,k,14)+L(string,b,9)+T(120,168,P('M-19-8L-10-13Q0-7 10-13L19-8L14 0L19 8L10 13Q0 7-10 13L-19 8L-14 0Z',y,3)+gem(0,0,8,d)):''
    let art=''
    switch(n){
      case 1:
        art=plush()+rep(2,i=>T(120,97+i*51,P('M-87-16Q0 19 87-16L82 15Q0 44-82 15Z',k,2)))+pair(T(53,80,O(0,0,23,w,3,50)+P('M-21-4Q2-9 21 8L16 35L0 46Q-13 37-21-4Z',d,0)+alpha(.45,L('M0 41Q12 8-5-41M-17-19L6 19L18-10',s,2.4))+shine('M-12-18V8',5),-45)+L('M105 44Q101 20 68 18',k,5)+dot(68,17,7,b))+rim()+P('M77 39L66 63L91 61L98 78L120 63L142 78L149 61L174 63L163 39Q120 54 77 39Z',b)
        break
      case 2:
        art=plush('M72 53H168Q170 128 201 157Q219 199 120 199Q21 199 39 157Q70 128 72 53Z')+P('M68 78L39 120Q51 144 77 128Q98 149 120 132Q142 149 163 128Q189 144 201 120L172 78Z',w)+pair(L('M81 123L91 97M107 103L103 128',b,3))+tint('M22 74C60-4 180-4 218 74Q242 118 120 103Q-2 118 22 74Z',b)+O(120,99,91,s,3,11)+rep(5,i=>O(51+34.5*i,73-27*Math.sin(i*.785),i%2?9:13,w,2.2,i%2?7:11))+shine('M69 42L87 34')
        break
      case 3:
        art=tint('M106 21Q120 1 134 21L160 64L218 76Q238 80 224 99L185 137L193 184Q198 209 174 198L120 177L66 198Q42 209 47 184L55 137L16 99Q2 80 22 76L80 64Z')+stitch('M120 24L154 72L217 85L176 134L184 190L120 166L56 190L64 134L23 85L86 72Z')+O(120,109,53,b,3.5,50)+O(120,109,43,d,3,40)+pawStar()+pair(shine('M68 96L42 93')+glint(72,153,11))
        break
      case 4:
        art=tint('M34 64H206V178Q206 198 182 198H58Q34 198 34 178Z')+R(32,125,176,26,2,b)+pair(O(62,176,16,s,3,13))+R(23,58,194,43,10,a,4)+R(105,63,30,134,3,b)+pair(P('M120 59C28 79 31-32 120 40Z',b)+P('M106 51Q68 52 72 33Q84 27 106 51Z',d,2.5))+R(99,29,42,38,12,d)+shine('M42 70H86')
        break
      case 5:
        art=tint('M12 177Q35 143 29 77L36 29Q43 13 78 30Q120 10 162 30Q197 13 204 29L211 77Q205 143 228 177Q224 210 189 186T132 189Q116 209 93 190T43 190Q21 207 12 177Z')+pair(P('M52 53Q62 33 79 43Q67 60 52 53Z',s,3)+O(89,97,13,k,0,19)+dot(85,88,4,w)+O(63,119,12,b,0,6))+O(120,127,10,s,3,14)+shine('M42 88L37 137',6)+star(177,154,13,d)
        break
      case 6:
        art=pair(P('M120 155Q109 201 35 205Q27 156 95 151Z',b)+L('M57 190L95 164M68 175L89 162'))+plush('M120 20Q8 24 33 114Q39 154 120 183Q201 154 207 114Q232 24 120 20Z')+rep(3,i=>T(120,80+i*23,L('M-44 0Q-33 19-22 0Q-11 19 0 0Q11 19 22 0Q33 19 44 0',d,5)))+pair(P('M59 74Q3 89 13 140Q56 128 59 74Z',b)+L('M26 120L45 91M43 112L49 97'))+rim()
        break
      case 7:
        art=tint('M19 106Q44 22 120 30Q196 22 221 106Q223 200 120 200Q17 200 19 106Z')+shadow('M20 126Q120 217 220 126Q202 200 120 198Q38 198 20 126Z')+rep(11,i=>T(120,118,T(0,-61,P('M-8 0Q-30-40-4-42Q14-44 10-8L10 1',a,3)+shine('M-8-29L-4-12',2.6)),i*15-75))+leaf(119,50,43,1.36,b)+leaf(123,53,-39,1,d)+shine('M43 127Q54 150 75 156',7)+glint(164,123,11)
        break
      case 8:
        art=plush()+pair(O(63,113,39,g,3.5,77)+shine('M37 103Q41 79 53 66',6))+O(120,112,53,g,3.5,88)+alpha(.58,O(120,112,51,pat,0,86))+pair(leaf(120,39,-114,1.9,b)+leaf(120,38,-152,1.5,d))+P('M104 40Q114 23 108 12L137 10Q126 26 137 40Z',b)+shine('M89 106L84 142',6)
        break
      case 9:
        art=pair(rep(4,i=>T(66-i*5,54+i*31,P('M0-19L-36-28Q-45-9-33 12L0 23Z',i%2?b:d,3),-10)))+plush()+rep(4,i=>T(120,61+i*34,pair(P('M-3 0Q-15-29-35-26Q-47-5-28 10L-3 20Z',i%2?b:d,3)+shine('M-32-16L-17-2',3),0)))+pair(rep(3,i=>dot(66,87+i*27,6,d)))+rim()
        break
      case 10:
        art=pair(R(10,59,48,117,18,b,4)+R(11,84,44,19,5,d)+R(11,136,44,19,5,d))+plush()+R(50,24,140,80,38,b,4)+R(60,34,120,56,26,s)+P('M66 66Q86 20 159 44L117 84H78Z',d,0)+shine('M79 56Q87 46 107 48',6)+R(74,107,92,55,9,w)+R(82,115,76,18,4,k)+L('M88 124H106L112 118L120 129L132 122H150',d,2.3)+rep(4,i=>dot(92+i*19,146,6,[a,b,d,y][i]))
        break
      case 11:
        art=L('M120 166Q42 149 32 177Q18 211 139 198Q208 188 213 162',k,5)+bow(51,195,.7,b,19)+bow(176,190,.86,d,-28)+bow(212,164,.62,b,-54)+tint('M120 13L228 80L120 193L12 80Z')+P('M120 14L228 80H120V193L12 80H120Z',b,2.8)+L('M120 16V189M17 80H223',k,6)+L('M120 16V189M17 80H223',y,3)+stitch('M120 26L213 82L120 180L27 82Z')+dot(120,80,13,d)+pair(glint(78,66,12,w))
        break
      case 12:
        art=P('M77 153Q34 148 10 58L44 57Q51 96 86 92Z',b)+O(27,57,17,s,3,6)+L('M170 82C240 18 236 151 182 148',k,22)+L('M170 82C240 18 236 151 182 148',b,14)+plush('M76 52C4 94 49 190 88 191H160C204 168 214 93 164 52Z')+R(75,184,90,16,8,d)+P('M59 59Q120 2 181 59Q166 80 59 59Z',b)+dot(120,24,13,d)+flower(123,127,1.86,w,y)+leaf(99,144,-65,.82,b)+leaf(151,130,35,.86,b)
        break
      case 13:
        art=T(120,111,O(0,0,115,b,3.5,32)+O(0,0,99,s,2,17),-19)+plush()+P('M11 146Q14 188 146 137Q234 102 229 74L222 64Q228 83 119 121Q27 155 11 146Z',d,3)+L('M29 156Q64 160 169 120',w,3)+O(176,49,21,b,3)+T(176,49,O(0,0,31,none,2.6,7),-28)+star(77,72,16,y)+glint(114,95,13)+glint(158,157,11,w)
        break
      case 14:
        art=pair(L('M66 113L85 171',k,6))+R(64,151,117,46,14,b)+rep(3,i=>L(`M72 ${162+i*12}H171`,d,4))+rep(7,i=>L(`M${78+i*14} 155v38`,k,1.9))+tint('M120 18C-24 18-24 144 120 144C264 144 264 18 120 18Z')+P('M17 80Q120-8 223 80Q120 35 17 80ZM17 80Q120 170 223 80Q120 120 17 80Z',b,2.5)+L('M14 81H226',d,5)+T(189,169,pair(O(-16,0,17,w,3,8),0)+dot(0,0,9,y),-51)
        break
      case 15:
        art=plush()+pair(rep(3,i=>T(64,56+i*16,P('M-50 3Q-30-40 8-19L24 14L-43 24Z',[d,b,a][i],3.5)+dot(-28,9,5,y))))+plume(120,48,60,1.18,e)+P('M78 30H162L155 70L120 86L85 70Z',b)+rep(5,i=>L(`M${97+i*11.5} 43v19`,k,4))+P('M73 97L120 106L167 97L160 145Q146 169 120 177Q94 169 80 145Z',e)+star(120,134,22,y)+gem(120,134,9,f)
        break
      case 16:
        art=plush()+fan(120,109,6,i=>P('M0-102L13-71L7-22L-7-22L-13-71Z',i%2?e:d,3)+L('M-23-74L0-54L23-74M-30-57L0-33L30-57',k,8)+L('M-23-74L0-54L23-74M-30-57L0-33L30-57',w,4)+gem(0,-87,11,b),30)+O(120,109,27,w,3)+gem(120,109,21,e)
        break
      case 17:
        art=pair(P('M89 89Q66 21 11 19Q31 71 11 129Q50 101 65 144L91 115Z',b)+L('M26 38Q54 79 60 127M23 36L39 108',k,3))+plush('M74 27H166Q190 51 190 116Q194 193 120 198Q46 193 50 116Q50 51 74 27Z')+rep(4,i=>T(120,60+i*24,L('M-56 0Q-42 23-28 0Q-13 23 0 0Q13 23 28 0Q42 23 56 0',d,4)))+pair(P('M99 41Q62 44 60 10Q81 28 99 19Z',y))+P('M117 191Q73 161 105 132Q107 148 113 150Q109 115 139 108Q128 132 148 145Q163 179 117 191Z',e,3)+drop(122,166,13,y,14)
        break
      case 18:
        art=rep(5,i=>T(44+38*i,92,L('M0 0Q-32 33 0 60Q31 85 0 104',k,18)+L('M0 0Q-32 33 0 60Q31 85 0 104',[b,d,e,f,b][i],12)+shine('M12 79Q17 88 6 97',3)))+tint('M20 98Q37 20 120 20Q203 20 220 98Q211 134 179 109Q149 140 120 108Q91 140 61 109Q29 134 20 98Z')+pair(shine('M50 74Q67 43 93 42',5)+dot(77,80,8,d)+dot(44,96,5,w)+dot(100,63,6,e))+glint(125,86,17,d)
        break
      case 19:
        art=R(43,79,154,119,9,b,4)+pair(R(54,110,35,37,5,y)+L('M72 110V147M54 129H89')+L('M44 136V182',k,9)+L('M44 136V182',w,5)+dot(44,130,13,d)+L('M34 124L54 136M51 120L37 140',w,3))+tint('M14 89L110 17Q120 9 130 17L226 89Z')+rep(7,i=>O(35+i*28.3,91,15,w,2.6,12))+P('M98 197V150A22 22 0 0 1 142 150V197Z',e)+dot(132,168,4)+star(120,60,16,y)
        break
      case 20:
        art=plush(taper)+fan(120,99,7,i=>plume(0,-27,0,1.04,[b,d,e,f][i%4]),-72,168)+P('M120 91Q85 63 44 85Q72 155 120 123Q168 155 196 85Q155 63 120 91Z',b)+pair(P('M71 96Q94 91 104 109Q81 117 71 96Z',w,2.5)+L('M37 174Q100 137 95 164C89 189 60 166 82 164',d,5))+gem(120,106,15,y)
        break
      case 21:
        art=plush()+fan(120,113,9,i=>T(0,-23,petal([d,e,f][i%3])+O(0,-20,6,b,1.7,8)+dot(0,-20,3,y),0,2.35),-84,189)+pair(wing(104,171,-11,1.72,e)+wing(103,151,-9,1.39,b))+T(120,151,petal(f),0,1.47)+gem(120,142,17,y)+pair(glint(64,158,11,w))
        break
      case 22:
        art=plush(taper)+rep(3,i=>T(60+i*60,i===1?8:37,P('M0 0L32 51L24 55V110H-24V55L-32 51Z',[b,e,d][i],3.5)+P('M0 1L12 52H-24Z',f,2)+L('M-25 54H25',k,4)+gem(0,77,15,y)))+R(34,131,172,60,8,b,3)+P('M77 196V155Q77 125 120 102Q163 125 163 155V196Z',y)+P('M87 196V155Q87 132 120 115Q153 132 153 155V196Z',e)+gem(120,155,24,d)+pair(glint(59,159,19,f))
        break
      case 23:
        art=plush(round,b)+rep(3,j=>{const angles=[[-36,36,-18,18,0],[-46,46,-24,24],[-52,52,0]][j];return angles.map((angle,i)=>T(120,183,petal([e,f,b,d][(Math.floor(i/2)+j)%4])+L('M0-2V-18',w,.8),angle,[4.28,3.35,2.42][j])).join('')})+pair(leaf(120,196,-65,2.93,e)+drop(72,125,6,w)+drop(95,69,4,w))+gem(120,172,15,y)
        break
      case 24:
        art=tint('M43 73H197V172H43Z',g,.6,3)+R(33,164,174,32,12,b,4)+rep(3,i=>T(59+i*61,127,L('M0-50V40',k,8)+L('M0-50V40',y,4)+P('M-17 11Q-34-5-23-14L5-7L11-24L25-16L29-6L19-4L12-8L10 7L21 17L16 23L0 11H-12L-22 23L-26 17Z',[d,e,f][i],2.8)+O(17,-15,1.6,k,0)+P('M-15-12L4-7L1 5H-12Z',b,1.9)))+P('M120 43V9L155 18L120 27Z',d,3)+tint('M16 76L120 30L224 76Z')+rep(6,i=>P(`M120 31L${18+i*34} 76q17 34 34 0Z`,[b,f,e,w,d,b][i],2.5))+chain(9,i=>[48+i*18,180],4,y)
    }
    return rear+art+front
    function pawStar(){return star(120,109,28,y,3)+glint(115,103,9,w)}
  }
  function hats(){
    const twin=t=>pair(t,100)
    const cuff=(col=b)=>tint('M37 90Q100 104 163 90L161 112Q100 134 39 112Z',col,.38,3.7)+shine('M49 103L83 108',3)+stitch('M61 113Q100 123 148 111')
    const dome=(col=g)=>tint('M31 99Q31 30 100 29Q169 30 169 99Q100 132 31 99Z',col)+shine('M50 65Q58 49 77 44',5)
    const brim=(col=b)=>O(100,101,91,col,4,23)+shine('M22 101Q26 95 42 94',3)
    const puff=(x,h,col=w,q=.75)=>T(x,h,P('M-9-12Q-4-24 5-15Q17-20 16-6Q25 3 14 8Q14 21 2 16Q-6 24-10 13Q-22 13-16 2Q-23-9-9-12Z',col,3)+shine('M-10-3L-6-7',3),0,q)
    const band=(col=b)=>P('M45 76Q100 91 155 76L158 98Q100 113 42 98Z',col,3)
    const variant=[
      ()=>L('M55 94Q100 127 145 94',k,6)+L('M55 94Q100 127 145 94',y,3)+twin(dot(55,94,4,y)),
      ()=>bow(145,90,1,b,-16)+bow(145,93,.75,d,10),
      ()=>dot(148,93,13,d)+star(148,93,8,y,1.6),
      ()=>plume(147,96,10,.73,b)+plume(148,95,44,.75,d)+plume(147,94,71,.59,e)+dot(147,96,6,y),
      ()=>rosette(145,92,.81)
    ][v-1]
    let art=''
    switch(n){
      case 1:
        art=P('M36 98Q23 124 91 124Q176 123 165 96Z',b)+tint('M97 23Q148 18 168 49Q204 86 152 105Q118 118 42 102C-10 82 30 22 97 23Z')+twin(L('M99 25Q40 46 59 106M92 26Q28 45 34 91',s,2.5))+L('M99 28L99 103',s,2.5)+O(100,24,12,d,3,7)+shine('M46 51Q56 40 69 37')+stitch('M51 110Q100 125 151 110')
        break
      case 2:
        art=twin(tint('M49 80L16 120L36 115L42 129L63 87Z',b,.78,3)+leaf(57,97,-56,1.49,b)+leaf(69,84,-30,1.4,d))+tint('M31 104Q100 21 169 104L145 116Q100 86 55 116Z',b)+twin(flower(43,89,1.25,w,y)+flower(62,65,.87,d,y)+flower(75,89,1.07,a,y)+flower(27,105,.65,d,b))+flower(100,62,1.59,w,y)+flower(100,102,1.23,d,y)
        break
      case 3:
        art=twin(P('M42 87L9 117L26 114L27 127L69 92Z',d,3))+cuff()+tint('M38 92C-19 50 49 26 100 28C151 26 219 50 162 92Q100 110 38 92Z')+shine('M38 62Q49 45 85 42')+O(100,64,27,b,3)+anchor(100,63,1,d)
        break
      case 4:
        art=twin(P('M43 54Q11 69 20 114L47 111L67 75Z',b)+puff(26,118,d))+dome()+puff(100,24,d,.9)+tint('M39 75Q100 43 161 75Q176 84 163 112Q100 135 37 112Q24 84 39 75Z',d,.28)+twin(flakes(63,92,.78,b))+flakes(100,87,1.15,b)
        break
      case 5:
        art=tint('M25 70Q100 17 175 70L166 97Q100 74 34 97Z')+P('M34 84Q100 68 166 84L188 108Q185 126 100 124Q15 126 12 108Z',b)+stitch('M24 106Q100 125 176 106')+L('M41 68Q100 41 159 68',d,4)+shine('M45 93L85 89',3)
        break
      case 6:
        art=cuff(s)+P('M76 33Q64 14 72 12Q86 10 86 31Z',b)+tint('M42 100C-14 77 37 11 103 27Q194 39 174 92Q151 123 42 100Z')+shadow('M61 93Q157 103 174 64Q192 111 95 106Z')+shine('M36 64Q51 39 83 39',6)
        break
      case 7:
        art=brim(d)+tint('M42 90L52 42Q57 21 100 23Q143 21 148 42L158 90Q100 107 42 90Z')+L('M56 47Q100 61 144 47M52 61Q100 75 148 61',s,2.1)+band()+shine('M68 35L89 32',3)+stitch('M25 106Q100 130 175 106',s)
        break
      case 8:
        art=tint('M24 97Q46 31 100 35Q154 31 176 97Q148 126 100 124Q52 126 24 97Z')+alpha(.68,L('M55 70L52 107M84 51L81 115M114 51L117 115M143 70L146 107M51 64Q100 74 149 64M38 90Q100 102 162 90',d,6))+twin(P('M106 49Q29 59 46 12Q87 14 106 49Z',b,3)+L('M69 31L91 44',k,2.4))+R(85,29,30,26,9,d)
        break
      case 9:
        art=tint('M37 97Q36 26 125 18Q177 13 173 60Q154 36 132 55Q155 67 163 97Q100 121 37 97Z')+twin(rep(3,i=>dot(65+i*15,74-i*14,4,d)))+L('M170 53L173 71',k,4)+puff(174,71,w,.8)+cuff()
        break
      case 10:
        art=brim(b)+dome()+O(100,28,9,d,2.5,5)+twin(L('M97 34Q65 57 67 94',s,2.5)+T(100,65,R(-3,-15,6,36,3,y,2.2)+drop(0,-18,5,d),43))+P('M75 110Q100 70 125 110Z',s,3)
        break
      case 11:
        art=tint('M39 99L54 32Q58 15 82 25L100 35L118 25Q142 15 146 32L161 99Z')+band()+P('M9 72Q45 96 100 99Q155 96 191 72Q197 129 100 124Q3 129 9 72Z',b)+stitch('M17 86Q38 124 100 115Q162 124 183 86')+L('M86 85Q82 119 100 115Q118 119 114 85',k,12)+L('M86 85Q82 119 100 115Q118 119 114 85',y,7)+shine('M63 41L59 61')
        break
      case 12:
        art=twin(P('M43 83Q23 89 9 111Q32 131 74 111Z',b))+dome()+twin(tint('M96 35Q42 22 38 75Q48 102 65 83Z',b)+stitch('M79 35Q38 44 49 76',d))+bow(100,31,.95,d,6)+cuff()
        break
      case 13:
        art=plume(133,76,31,1.27,d)+tint('M11 55Q49 73 70 35Q100-4 130 35Q151 73 189 55Q179 111 149 117Q100 130 51 117Q21 111 11 55Z')+L('M23 69Q61 81 82 37Q100 12 118 37Q139 81 177 69',y,5)+fish(100,80,1.4,d,35)+fish(100,80,1.4,w,-35)
        break
      case 14:
        art=dome()+twin(R(16,72,28,51,11,b)+O(29,97,8,d,2.5,18))+cuff()+L('M31 74H169',k,13)+twin(R(41,54,55,43,15,b,4)+R(47,60,43,31,11,e,2.4)+cloud(65,78,.4,w)+shine('M56 73L66 65',2.5))
        break
      case 15:
        art=twin(tint('M36 92C31 50 7 36 16 82Q52 3 101 87L96 110Z',b)+dot(18,78,10,y))+tint('M64 94Q52 13 118 20Q98 41 135 94Z')+dot(118,20,11,y)+shine('M76 69Q76 49 90 42',5)+cuff(d)
        break
      case 16:
        art=twin(T(85,41,O(0,0,13,w,3,33)+O(0,0,6,d,0,24),-15))+brim(b)+tint('M39 43Q100 56 161 43L150 104Q100 116 50 104Z')+band(d)+T(74,75,R(-14,-20,28,40,4,w)+gem(0,0,9,b),-19)+T(106,76,R(-14,-20,28,40,4,w)+star(0,0,8,d),16)
        break
      case 17:
        art=tint('M32 76L185 54L141 119Q100 132 59 116Z',b)+L('M75 87L106 119M101 79L133 114M127 74L150 96M141 70L90 117M165 68L118 118',y,3)+T(90,60,O(-36,10,31,d,3)+O(29,4,32,e,3)+O(-4,-13,29,g,3)+rep(9,i=>T(-53+i*12,2+11*Math.sin(i*1.7),L('M-3 0H3',[b,f,w][i%3],4),i*47)), -8)+dot(118,23,11,b)+L('M118 15L132 8',k,3)
        break
      case 18:
        art=twin(L('M32 68V110',y,4)+drop(32,115,9,d))+tint('M47 59L100 18L153 59V117Q100 130 47 117Z')+P('M18 61L100 8L182 61L164 71L100 30L36 71Z',b)+O(100,86,31,w,3)+fan(100,86,12,()=>O(0,-25,2,k,0))+L('M88 82L100 86L113 71',k,4)+dot(100,86,4,b)+O(92,43,14,e,2.5,11)+O(98,40,2,k,0)+P('M105 40L116 46L104 48Z',y,1.6)
        break
      case 19:
        art=brim(b)+tint('M41 94Q103 19 152 12Q116 46 155 96Q100 116 41 94Z')+L('M71 79L92 52L122 65L116 90L71 79',e,2)+rep(4,i=>star([71,92,122,116][i],[79,52,65,90][i],6,y,1.4))+L('M150 16L166 47',y,2.5)+moon(166,54,.78,y)+shine('M103 43L120 33',2.5)
        break
      case 20:
        art=tint('M22 98Q24 66 93 56Q156 54 175 92Q146 133 68 120Q38 128 22 98Z',g,.82)+T(112,60,O(0,12,72,b,3.5,21)+R(-40,-28,82,43,12,g)+bandMini(),14)+leaf(60,65,-57,1.37,e)+rose(49,59,1.23,b)+rose(69,38,1.04,d)+rose(32,84,.91,f)+chain(8,i=>[40+15*i,108+8*Math.sin(.5*i)],3,w)
        break
      case 21:
        art=twin(L('M56 94Q37 80 31 40M35 64L15 52M34 55L45 36M43 78L17 78',k,11)+L('M56 94Q37 80 31 40M35 64L15 52M34 55L45 36M43 78L17 78',d,6)+leaf(59,94,6,1.91,b))+cuff(e)+fan(100,92,7,i=>T(0,0,petal([a,b,d,f][i%4]),0,2.03),-65,151.7)+dot(100,83,14,w)+chain(11,i=>[45+i*11,97+23*Math.sin(i*Math.PI/10)],4.4,w)
        break
      case 22:
        art=dome()+twin(tint('M24 79Q35 45 63 70L137 115Q69 141 28 103Z',g,.49,3))+leaf(101,45,-22,1.08,e)+leaf(101,43,22,1.05,e)+O(100,57,25,y,3,28)+L('M82 47L108 76M94 37L120 64M118 48L92 75M106 37L80 64',b,2.5)+twin(leaf(59,69,-68,1.5,e)+leaf(59,61,-32,1.45,f)+rep(6,i=>dot([42,58,74,49,65,57][i],[57,57,57,72,72,86][i],9,i%2?d:b)))+gem(100,99,16,d)
        break
      case 23:
        art=tint('M20 91Q9 32 65 36L100 9L135 36Q191 32 180 91L157 104Q100 89 43 104Z')+fan(100,98,7,i=>gem(0,-51,i===3?28:22,[d,e,f][i%3]),-66,154)+P('M25 84Q100 65 175 84L164 106Q100 91 36 106Z',b)+rep(9,i=>drop(36+i*16,110+5*Math.sin(i*.78),6.5,i%2?y:w))+gem(100,87,13,f)
        break
      case 24:
        art=tint('M25 99L15 45Q72 122 100 15Q128 122 185 45L175 99Q100 147 25 99Z')+twin(L('M27 83Q55 13 86 73M62 66V95',k,9)+L('M27 83Q55 13 86 73M62 66V95',y,5)+cloud(48,83,.81,w)+star(61,98,11,y)+dot(16,45,8,d))+star(100,20,12,y)+gem(100,65,22,e)+cuff(b)+chain(9,i=>[51+i*12.2,100+8*Math.sin(i*.39)],4.2,y)
    }
    return art+variant()
    function bandMini(){return R(-39,-3,80,14,3,e,2)}
  }
  if(section==='clothes') return clothing()
  if(section==='costumes') return costumes()
  if(section==='hats') return hats()
  throw new RangeError('Unknown wardrobe section')
}

'use strict';
// Local coordinates for each wardrobe slot. The caller owns the outer SVG and paint definitions.
function extras(section, n, v, c) {
  const {a,b,d,e,f,ink:I,light:W,shade:S,gold:G}=c;
  const F='url(#fabric)', U='url(#pattern)', N='none';
  const rep=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join('');
  const fix=x=>Math.round(x*100)/100;
  const group=(tr,body,attrs='')=>'<g transform="'+tr+'" '+attrs+'>'+body+'</g>';
  const at=(x,y,art,angle=0,k=1)=>group('translate('+x+' '+y+') rotate('+angle+') scale('+k+')',art);
  const rotate=(x,y,angle,art)=>group('rotate('+angle+' '+x+' '+y+')',art);
  const pen=(fill,sw,color)=>' fill="'+fill+'" stroke="'+(sw?color:N)+'" stroke-width="'+sw+'"/>';
  const p=(q,col=F,w=4,line=I)=>'<path d="'+q+'"'+pen(col,w,line);
  const l=(q,col=I,w=3)=>p(q,N,w,col);
  const rect=(x,y,w,h,r=0,col=F,sw=4,line=I)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'"'+pen(col,sw,line);
  const o=(x,y,r,col=F,w=3,line=I)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"'+pen(col,w,line);
  const el=(x,y,rx,ry,col=F,w=3,line=I)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'"'+pen(col,w,line);
  const shine=(q,w=3)=>l(q,W,w);
  const coat=(q,col=F)=>p(q,col)+p(q,U,0);
  const cord=(q,col=F,w=8)=>l(q,I,w+5)+l(q,col,w);
  const dotted=(q,col=W,w=3,dash='3 6')=>'<path d="'+q+'" fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>';
  const poly=(x,y,rx,ry,k=6,s=1,offset=-90)=>rep(k*2,i=>{
    const t=(offset+180*i/k)*Math.PI/180;
    return (i?'L':'M')+fix(x+rx*Math.cos(t)*(i%2?s:1))+' '+fix(y+ry*Math.sin(t)*(i%2?s:1));
  })+'Z';
  const star=(x,y,r,col=G,k=5,t=.55,w=2.5)=>p(poly(x,y,r,r,k,t),col,w);
  const spark=(x,y,r=7,col=W)=>star(x,y,r,col,4,.31,0);
  const bead=(x,y,r,col=G,w=2)=>o(x,y,r,col,w)+o(x-.3*r,y-.35*r,r*.27,W,0);
  const paw=(x,y,k=1,col=I)=>at(x,y,p('M-8 4Q-7 0 -4 0Q0 -8 4 0Q11 2 8 7Q6 10 0 8Q-9 11 -8 4Z',col,0)+[-1,0,1].map(i=>el(i*7,i?-5:-8,3,3.5,col,0)).join(''),0,k);
  const heart=(x,y,k=1,col=d)=>at(x,y,p('M0 -5C-14 -21 -23 0 0 13C23 0 14 -21 0 -5Z',col,2.4)+shine('M-9 -4L-7 -6',2),0,k);
  const petal=(x,y,ang,k,col)=>at(x,y,p('M0 0C-26 -40 9 -48 11 -30Q14 -17 0 0Z',col,2.5)+shine('M-6 -22Q-8 -31 -3 -34',2.5),ang,k);
  const flower=(x,y,k,col=d)=>at(x,y,rep(6,i=>petal(0,0,60*i,.55,i%2?col:b))+bead(0,0,7,G),0,k);
  const bow=(x,y,k,col=b)=>at(x,y,p('M0 0Q-27 -23 -24 -6Q-27 17 -16 12L0 6L16 12Q27 17 24 -6Q27 -23 0 0Z',col,3)+l('M-6 2L-15 -2M6 2L15 -2')+bead(0,2,7,d),0,k);
  const face=(x,y,k=1)=>at(x,y,el(-14,0,3,4,I,0)+el(14,0,3,4,I,0)+o(-15,-1,1,W,0)+o(13,-1,1,W,0)+l('M-6 6Q0 13 6 6',I,2.7)+el(-21,7,5,2.7,'#FF8E93',0)+el(21,7,5,2.7,'#FF8E93',0),0,k);

  if(section==='glasses') {
    // Build each rim as a stroked contour to keep the inside completely transparent.
    const mirror=x=>x+group('translate(260 0) scale(-1 1)',x);
    const lens=x=>c.live?group('translate(72 55) scale(1.235 1.145) translate(-72 -55)',x):x;
    const circle=(rx=36,ry=36)=>'M'+(72-rx)+' 55a'+rx+' '+ry+' 0 1 0 '+(2*rx)+' 0a'+rx+' '+ry+' 0 1 0 -'+(2*rx)+' 0Z';
    let path=circle(), back='', detail='', side='', w=15, bridge='M105 51 Q130 36 155 51', arm='M38 51L17 42L14 51', color=F;
    const book=p('M130 39Q120 34 113 37V55Q121 53 130 58Q139 53 147 55V37Q140 34 130 39Z',W,2.5)+l('M130 39V57',I,2);
    switch(n) {
      case 1: w=13;detail=bead(27,48,10,d)+paw(27,48,.72,I);break;
      case 2: path='M32 45Q31 24 49 23L95 23Q114 25 112 48Q110 92 72 92Q33 92 32 45Z';w=12;
        back=p('M37 67Q71 112 107 67Q94 104 72 100Q47 101 37 67Z',b,2.5);side=book;break;
      case 3: path='M30 36L14 16L83 21Q111 24 108 55Q105 92 72 91Q42 91 30 36Z';w=13;
        back=p('M57 28L10 9L20 26L10 34L42 52Z',d,3);detail=l('M18 25L40 33',b,4)+bead(39,27,4,G);break;
      case 4: back=rep(5,i=>petal(46,54,193+37*i,.93,[b,d,e,d,b][i]));detail=bead(35,53,7,G)+bead(39,72,3,d);break;
      case 5: path=circle(41,33);w=10;bridge='M107 47H153';
        detail=cord('M26 23H114',b,4)+bead(29,27,4,d);break;
      case 6: path='M33 32L44 21H100L111 32V78L100 89H44L33 78Z';arm='M33 50H14';w=13;
        detail=rect(15,42,20,15,4,b,2)+o(22,49,3,G,1.5);break;
      case 7: path='M38 37Q46 16 72 18C103 20 124 73 92 87C67 100 31 89 38 37Z';w=12;
        bridge='M96 30Q130 24 164 30M108 51Q130 43 152 51';detail=bead(31,41,6,d);break;
      case 8: path='M31 45Q31 18 58 18H86Q113 18 113 45V65Q113 92 86 92H58Q31 92 31 65Z';w=19;
        detail=shine('M35 31Q40 21 54 21M63 21H68',4);break;
      case 9: path=poly(72,55,43,43,3,1,-90);w=15;
        detail=at(27,30,el(-4,-9,5,7,W,2)+el(4,-9,5,7,W,2)+el(0,0,12,8,G,2.5)+l('M-4 -6V6M1 -7V7',I,2.5)+o(7,0,1.8,I,0),-22);break;
      case 10: path='M18 28Q62 14 115 23L111 62Q108 91 75 91Q34 93 18 28Z';w=16;bridge='M110 24Q130 21 150 24M110 50Q130 33 150 50';
        detail=p('M9 31L28 24L40 57L19 63Z',b,3)+l('M16 37L27 33M19 45L30 41M23 53L33 49',I,3);break;
      case 11: path='M15 16Q105 9 109 47Q119 86 79 93Q23 97 15 16Z';w=15;
        detail=l('M19 20L41 39M24 25L42 23M29 30V46M40 39L61 22',d,2.5)+bead(38,73,4,W);break;
      case 12: path='M29 35Q29 22 42 22H99Q111 22 111 35V76Q111 89 99 89H42Q29 89 29 76Z';w=15;
        back=l('M60 23L47 9M60 23L72 10',I,4)+bead(47,10,3,d)+bead(72,10,3,d);
        detail=rect(17,29,18,54,6,b,2.5)+bead(26,40,5,d)+bead(26,54,5,G)+l('M22 68H30M22 73H30',I,2);break;
      case 13: path=circle(38,38);w=20;bridge='M109 35H151M109 64H151';
        detail=l(circle(38,38),G,3)+bead(35,53,5,G);
        side=cord('M226 47L243 98',b,8)+bead(226,47,8,G)+bead(243,96,6,G);break;
      case 14: path='M34 55Q26 32 45 27Q49 15 66 20Q82 12 94 24Q115 24 109 50Q117 72 98 82Q89 99 71 91Q50 98 42 82Q23 73 34 55Z';w=15;
        side=flower(35,27,.89,d)+at(222,23,el(0,5,17,10,e,2.5)+[-1,1].map(i=>bead(i*9,-3,7,e)+o(i*9,-3,3,I,0)).join('')+l('M-4 7Q0 11 4 7',I,2));break;
      case 15: path='M35 30Q72 17 109 30V61Q108 92 72 92Q36 92 35 61Z';w=14;
        back=rep(5,i=>rect(28+i*16,[16,9,14,10,18][i],17,12,1,[b,d,e,b,d][i],2.5)+l('M'+(34+i*16)+' '+[22,14,19,16,23][i]+'v3',W,4));break;
      case 16: side=l('M34 55C5 74 9 89 46 85M93 23C133 12 135 29 109 43',G,5)+star(26,38,7,d)+bead(223,28,14,e)+l('M206 23Q217 35 240 34',G,3)+spark(233,60,8,d);break;
      case 17: path='M21 26Q97 8 111 49Q106 98 72 93Q39 92 21 26Z';w=15;
        back=p('M50 24L10 9L18 44L9 63L41 77Z',b);detail=l('M14 18Q35 29 31 45Q30 56 23 51Q18 47 24 44',d,3)+star(42,29,7,G);break;
      case 18: back=p('M44 77Q8 56 19 19Q20 43 41 32Q5 17 50 10Q34 14 49 26Z',b,3)+l('M23 44Q31 60 38 60',d,3);
        side=rep(5,i=>bead(112+i*9,[46,42,41,42,46][i],4.5,i%2?G:W));detail=bead(20,72,6,e)+bead(26,86,3,W);break;
      case 19: back=rep(12,i=>rotate(72,55,i*30,rect(65,8,14,16,2,b,2.5)));w=17;
        detail=dotted(circle(),d,4,'2 9');side=at(234,55,cord('M0 0H-14',G,5)+el(4,-6,6,7,N,4)+el(4,7,6,7,N,4));break;
      case 20: w=17;detail=dotted(circle(),W,10,'5 12')+at(26,40,p('M-4 2L-12 -15L2 -17L5 -4L11 14L-2 17Z',d,2)+bead(0,0,10,e)+l('M0 0Q-2 -6 -6 0Q-6 7 3 6Q9 4 6 -4',W,2),-26);break;
      case 21: back=p('M51 30C14 -16 -5 23 27 57C-6 88 42 111 49 78L42 55Z',b)+p('M42 45Q5 0 22 34L32 52Z',d,2)+p('M30 65Q12 96 45 79Z',e,2);
        detail=bead(21,25,5,f)+bead(26,71,6,W)+bead(37,43,4,G)+bead(47,88,4,d);break;
      case 22: w=11;back=rep(12,i=>rotate(72,55,-150+i*30,p('M60 25L72 7L84 25L72 27Z',[b,d,e,f][i%4],2.5)+l('M72 12V22',W,2)));
        detail=dotted(circle(),G,3,'5 7');break;
      case 23: path=poly(72,55,53,43,5,.8);w=13;
        back=p('M46 43L9 19L18 40L10 52L41 68Z',e,3)+l('M17 33L30 42M16 50L37 58',f,3);
        detail=spark(35,62,9)+bead(40,79,4,d);break;
      case 24: back=rep(4,i=>petal(42,46,-50+18*i,.98,[e,d,b,f][i]))+p('M26 75Q6 41 23 32L42 51Z',b,3);
        detail=l('M49 23C7 11 4 56 26 51C43 49 29 28 23 40',G,3)+bead(43,78,6,d)+l('M28 62V87',G,3)+p('M28 79Q13 101 28 102Q43 101 28 79Z',e,2.5)+spark(27,94,5)+bead(35,58,6,G);break;
      default: throw Error('Unknown glasses '+n);
    }
    const strap=cord(arm,v===1?b:a,v===1?4:8);
    const trim=['','',bead(130,44,6,d),l('M19 50Q7 72 19 89',I,2)+rep(5,i=>bead([18,15,14,15,19][i],54+i*9,3.6,i%2?d:G,1.5)),p('M12 41L26 37L36 52L18 50Z',d,2.5)+shine('M17 43L24 42',2),rep(3,i=>o(16+i*9,39+i*4,5.7,N,3,i%2?b:I))][v];
    const rim=l(path,I,w)+l(path,color,w-5)+l(path,U,w-6);
    const glint=shine('M55 25Q61 22 68 22',2.5)+o(75,21,1.8,W,0);
    const span=cord(bridge,b,v===2?11:6);
    return mirror(lens(strap+back))+(c.live?group('translate(130 0) scale(.7 1) translate(-130 0)',span):span)+mirror(lens(rim+(n===12||n===22?'':glint)+detail))+side+(v===2?trim:mirror(lens(trim)));
  }


  const wing=(x,y,length,degrees,col)=>at(x,y,p('M0 0Q-12 -8 -17 -35Q-27 -73 0 -100Q26 -79 17 -41L8 -36L15 -36Q14 -14 0 0Z',col,3.4)+l('M0 2Q-7 -32 0 -81M-3 -51L8 -64M-3 -37L-12 -48',I,2.3)+shine('M-12 -63Q-12 -72 -6 -82',3),degrees,length/100);
  const cloud=(x,y,k=1,col=W)=>at(x,y,p('M-50 19C-79 18 -67 -18 -42 -14C-37 -38 -9 -42 5 -25C22 -42 46 -27 45 -11C73 -15 77 19 45 19Z',col)+l('M-49 9H-23M-14 9H-9',d,5),0,k);
  const fish=(x,y,k,col)=>at(x,y,p('M-16 -3L-33 -14Q-26 0 -33 14L-16 4Q6 26 26 0Q7 -24 -16 -3Z',col,2.8)+o(12,-2,2.5,I,0)+l('M6 -9Q-2 0 6 10',I,2)+shine('M-10 -5L-5 -7',2),0,k);
  const roof=(x,y,h,w,col)=>at(x,y,rect(-w/2,-h,w,h,2,e,3)+rect(-4,-h+8,8,15,4,G,2.5)+p('M'+(-w/2-5)+' '+(-h)+'L0 '+(-h-w*1.2)+'L'+(w/2+5)+' '+(-h)+'Z',col,3)+l('M0 '+(-h-w*1.2)+'v-14',I,2.5)+p('M0 '+(-h-w*1.2-14)+'l14 5 -14 6Z',d,2.5));
  const berryLeaves=(x,y,k=1,col=b)=>at(x,y,rep(5,i=>petal(0,0,-123+62*i,i%2?.75:.92,col))+bead(0,0,6,G),0,k);
  if(section==='backs'){
    // The pet overlaps the right edge. Position every clasp and emblem on the visible flank.
    let art='',x=97,y=133;
    const band=(x,y,w,h,col=b)=>rect(x,y,w,h,5,col,3)+dotted('M'+(x+5)+' '+(y+6)+'v'+(h-13),W,1.7);
    const roll=(x,y,w,col=d)=>at(x,y,rect(0,-15,w,30,15,col)+o(15,0,15,col)+l('M15 0Q15 6 10 2T19 -9Q28 -5 24 5',I,2.5)+shine('M34 -7H59M67 -7H70'));
    const plate=(x,y,col=d)=>rect(x,y,22,21,4,col,3)+rect(x+6,y+6,10,9,1,b,2)+l('M'+(x+11)+' '+(y+10)+'v7',I,2);
    switch(n){
      case 1: art=cord('M63 58C50 12 111 15 109 54M125 48Q192 59 156 159',b,9)+rect(34,49,128,130,35,b)+rect(18,45,127,135,36)+rect(18,45,127,135,36,U,0)+l('M33 91Q71 86 129 91',I,4)+bead(49,97,5,G)+shine('M30 75Q35 59 50 58M59 57H65',5)+p('M38 114H124C122 178 41 178 38 114Z',b)+p('M45 114H117C114 162 48 162 45 114Z',d,2.5)+rep(5,i=>el(54+13*i,[122,131,124,132,123][i],2,4,I,0));x=117;y=69;break;
      case 2: art=coat('M156 43C117 30 100 44 92 67Q71 125 15 124Q5 158 42 157Q47 181 78 167Q102 192 133 168Q151 179 178 149Q151 87 156 43Z')+l('M56 145Q102 127 110 83M109 156Q138 133 132 97',S,7)+p('M89 69Q86 25 131 26Q154 27 164 50Q154 83 89 69Z',b)+shine('M103 48Q111 36 127 37',4)+rep(4,i=>at(33+i*33,[139,150,133,117][i],p('M0 -10Q-15 11 0 10Q15 11 0 -10Z',d,2)+spark(-2,3,4)));x=125;y=61;break;
      case 3: art=rep(2,i=>at(138,132,coat('M0 0C-120 6 -121 -89 -58 -67Q-20 -55 0 0Z')+l('M0 0L-66 -52M-37 -29L-62 -24M-54 -42V-58',b,3),i?42:-45,i?1.05:1.02))+p('M140 138C-61 135 8 1 71 77Q94 101 140 138Z',e,4)+l('M132 136Q47 103 39 72M61 98L35 95M88 115L68 85',b,2.5)+bead(38,73,7,W)+p('M142 139C66 216 11 143 78 132Q107 129 142 139Z',F)+l('M66 150L139 138',b,3);x=132;y=136;break;
      case 4: art=cord('M43 118Q68 -5 142 46Q169 67 157 151',b,11)+rect(27,78,136,99,14)+rect(27,78,136,99,14,U,0)+rep(2,i=>rotate(87,87,i?8:-15,rect(31+7*i,45+i*13,100,69,4,W)+l('M'+(34+7*i)+' '+(50+i*13)+'l47 36 47 -36',I,2.8)))+p('M25 99L158 103V129L94 151Q82 155 72 150L25 129Z',b)+bead(85,134,17,d,3)+paw(85,133,1.1);x=40;y=115;break;
      case 5: art=cord('M110 47Q182 51 161 155',b,15)+rect(25,54,140,127,22)+rect(25,54,140,127,22,U,0)+rect(16,55,136,58,17)+roll(22,42,142)+rep(2,i=>band(42+72*i,27,16,116)+plate(39+72*i,99))+rect(64,129,43,37,8,b,3)+l('M67 141H105',I,2);x=85;y=83;break;
      case 6: art=rep(2,i=>rotate(138,76,-i*31,p('M153 83Q83 119 27 76L51 65L42 41Q101 78 129 61Z',i?d:b)))+coat('M160 45Q94 49 84 90Q66 128 15 159Q53 198 114 157Q144 148 176 140Z')+l('M51 159Q111 139 118 97M128 138L146 116',S,6)+p('M78 80Q103 26 161 40L168 66Q117 98 78 80Z',b)+bow(118,78,1,d);x=77;y=142;break;
      case 7: art=p('M61 139L21 52Q15 28 32 22Q37 38 49 30Q47 47 59 41L102 127Z',d)+l('M31 55L55 47M38 71L63 62M45 87L69 77',S,5)+coat('M51 90Q104 106 141 64L137 96Q190 163 131 177Q12 195 52 119L66 104Z')+cord('M53 103Q112 118 146 90',b,7)+bow(69,106,.94)+l('M66 127Q50 141 59 158',W,6);x=118;y=142;break;
      case 8: art=cord('M48 110Q41 15 91 32Q145 28 141 103',b,15)+p('M32 92L16 42Q101 12 149 48L162 88Z',d)+dotted('M32 54Q103 32 139 57',b,4)+p('M20 90H170L153 174H39Z')+rep(5,i=>l('M'+(38+i*26)+' 98L'+(51+i*20)+' 166',b,5))+rep(4,i=>l('M'+(31+i*4)+' '+(108+i*17)+'h'+(126-8*i),d,6))+rect(15,82,161,20,8,b)+coat('M40 84L54 135L106 84Z',e);x=131;y=95;break;
      case 9: art=cord('M111 28L123 177',b,7)+p('M110 26Q76 33 43 11L56 30L29 39Q64 61 113 45Z',d)+coat('M107 52Q34 65 13 139L116 130Z')+p('M122 49Q157 70 173 125L130 122Z',b)+l('M21 136L109 57M28 131L114 137M35 135L83 175M158 123L123 173',I,2.5)+cord('M31 155L156 144',d,7)+shine('M37 116L49 99',5);x=96;y=125;break;
      case 10: art=cord('M70 54Q63 15 103 25Q118 30 114 63M121 49Q181 47 156 118',b,12)+coat('M93 48C19 22 -7 121 80 177Q94 186 108 175C198 99 155 27 93 48Z')+rep(3,i=>rep(4-i,j=>el(42+i*16+j*30,91+i*28,3,6,d,1.8)))+berryLeaves(84,56,1.32,b)+shine('M29 87Q34 64 46 62',5);x=129;y=95;break;
      case 11: art=coat('M161 151L152 186L33 115L12 31L133 59Z')+p('M12 31L161 151L133 59Z',b)+p('M12 31L33 115L161 151Z',d,3)+l('M12 31L161 151M33 115L133 59M83 87L152 186',I,5)+bead(89,83,8,G)+shine('M46 47L77 54M89 56L96 57',3);x=119;y=118;break;
      case 12: art=p('M17 154Q72 195 160 168L168 92L66 109Z',d)+rep(4,i=>rect(58+i*23,132+(i%2)*19,23,19,0,b,0))+coat('M146 35Q88 51 87 89Q64 130 15 152Q86 177 172 110Z')+p('M93 65Q72 36 78 19Q135 20 164 44L150 71Z',b)+heart(97,111,.91,d)+p('M134 73L146 88L134 101L122 88Z',W,2)+bow(120,60,.8,d);x=62;y=145;break;
      case 13: art=cord('M117 57Q168 41 163 121',d,13)+coat('M158 172Q77 192 36 159C-11 113 29 17 93 29C186 42 156 128 109 132Q72 133 76 104Q77 77 103 90L128 139Z')+l('M32 140Q25 79 62 57Q106 37 127 78Q145 111 113 126Q75 139 73 108Q71 83 98 88Q110 93 99 103',b,7)+p('M43 161V130A17 17 0 0 1 77 130V173Z',d)+bead(67,148,4,b)+bead(95,65,13,e)+l('M83 65H107M95 52V78',I,2);x=129;y=152;break;
      case 14: art=l('M72 104C10 114 67 199 112 161T168 170',I,3.5)+coat('M21 56L75 13L129 53L72 111Z')+p('M21 56L75 13L73 54L129 53L72 111L73 54Z',d,3)+star(74,54,14,b)+bow(53,126,.76,d)+bow(80,164,.84,b)+bow(123,147,.75,e);x=113;y=61;break;
      case 15: art=rep(3,j=>rep(4,i=>wing(135-j*12,147-j*8,119-24*j+7*i,-96+i*19+j*3,[e,b,F][j])))+coat('M140 171Q55 159 61 106Q81 125 112 109Q140 102 148 143Z')+rep(3,i=>bead(91+i*16,137+7*i,5,[G,d,b][i]));x=139;y=134;break;
      case 16: art=rep(3,i=>at(60+i*26,101,l('M0 0V-66',I,3)+rep(3,j=>petal(0,-12-j*14,j%2?46:-49,.72,[b,d,F][j]))+flower(0,-65,.6,[b,d,e][i]),-19+18*i))+
        rect(23,96,146,80,10)+rect(23,96,146,80,10,U,0)+band(34,94,13,85)+band(143,94,13,85)+rep(3,i=>at(64+i*28,129,rect(-7,-33,14,17,4,G,2)+p('M-8 -24H8V-14Q19 -8 12 15H-12Q-19 -8 -8 -14Z',[b,d,e][i],3)+shine('M-7 0V5',2)))+rect(42,135,105,27,7,b);x=93;y=149;break;
      case 17: art=rep(2,i=>at(49+67*i,128,p('M-15 5Q-18 46 0 60Q19 42 15 5Z',d)+p('M-7 10L0 42L7 10Z',W,0)+rect(-20,-14,40,26,5,b)+rect(-27,-3,54,16,4,e)))+rect(30,31,118,83,28,b)+rect(17,28,125,85,29)+rect(17,28,125,85,29,U,0)+bead(79,71,30,G,4)+bead(79,71,23,e,3)+shine('M76 86L96 65',4)+spark(151,149,10,d)+spark(75,173,9,W);x=39;y=69;break;
      case 18: art=rep(4,i=>at(135,68,rep(6,j=>at(0,12+j*13,p('M0 0Q-29 -6 -34 20Q-18 11 -12 14L0 7Q23 6 29 30Q31 9 0 0Z',[d,e,b,F][i],2.5)))+l('M0 0V100',I,3),[86,62,33,6][i],i===0?.95:1))+flower(131,68,1.19,d)+bead(71,92,6,W)+bead(104,137,5,e);x=103;y=78;break;
      case 19: art=coat('M159 170Q94 145 94 183Q77 126 34 141Q57 92 11 87Q71 70 31 15Q144 39 159 170Z')+p('M31 15Q119 34 145 126Q107 74 31 15Z',b,3)+cord('M34 18Q95 71 159 170M47 36Q80 72 34 141M83 81L94 178M42 39L15 87',b,6)+rep(5,i=>at(61+i*18,35+18*i,p('M0 0Q22 -3 18 10Z',d,2.5),i*9))+bead(46,34,6,G)+bead(76,79,7,e);x=128;y=142;break;
      case 20: art=rect(35,24,125,87,25,b)+rect(45,34,105,69,18,e,3)+rect(49,38,97,61,15,U,0)+rep(2,i=>o(170,112+22*i,12,N,6,G))+rect(142,115,22,6,2,G,2)+rect(21,106,134,71,11)+rect(21,106,134,71,11,U,0)+band(32,104,12,74)+band(131,104,12,74)+plate(79,127)+el(91,103,49,11,d)+at(79,77,el(0,8,17,20,F)+p('M-15 -6L-15 -25L-4 -17H5L15 -25L16 -5Q13 10 0 9Q-18 9 -15 -6Z',d,3)+face(0,-8,.51)+bow(0,12,.45)+cord('M13 22Q49 20 31 -6',b,6));x=115;y=144;break;
      case 21: art=rep(3,i=>at(94,153,cord('M0 3Q9 -25 -2 -67Q-13 -95 6 -124M-3 -61Q-39 -80 -27 -101M-3 -78Q28 -75 26 -98M-20 -73L-43 -68',[b,d,f][i],11),[-31,22,-4][i],i===2?1.02:.91))+rep(4,i=>petal(90,167,-71+43*i,1.33,[b,d,e,f][i]))+fish(48,54,.82,e)+fish(125,92,.77,d)+fish(58,99,.7,f)+rep(4,i=>bead([29,41,106,127][i],[36,24,62,41][i],4+i,W))+el(88,168,64,17)+bead(52,155,10,W);x=124;y=166;break;
      case 22: art=rep(8,i=>at(130,141,p('M0 2Q-9 -39 -21 -82Q-28 -121 0 -129Q26 -123 22 -83Q12 -44 0 2Z',[F,b,d,e][i%4],3)+el(0,-96,15,22,f,2.8)+el(0,-94,10,14,G,1.8)+bead(0,-91,7,b)+l('M0 -73V-10M-12 -63L0 -51L12 -63M-9 -43L0 -34L9 -43',I,2),-106+i*17,i===0?.83:i<4?.91:1))+coat('M62 146Q94 99 143 135L157 172Q110 192 62 146Z')+flower(120,151,1,e);x=88;y=144;break;
      case 23: art=roof(48,144,61,22,b)+roof(94,137,74,30,d)+roof(133,146,56,24,e)+p('M58 115Q84 139 125 118V132Q89 154 58 127Z',b,3)+l('M56 96Q81 126 132 97M73 109V134M114 108V137',I,2.5)+cloud(92,145,1.22,e)+cloud(58,161,.67,W)+spark(41,51,11,d)+star(125,58,8,f);x=133;y=151;break;
      case 24: art=rep(4,i=>at(0,i*15,coat('M166 65C111 -54 98 93 34 61L12 110C97 146 123 -8 168 92Z',[F,b,d,e][i])))+l('M35 145L44 100L80 92L111 54L145 64',W,2.5)+[[35,145],[44,100],[80,92],[111,54],[145,64]].map(([x,y],i)=>star(x,y,9,i%2?G:W,4,.4)).join('')+spark(54,49,12,d)+spark(29,29,8,b)+spark(78,152,11,e);x=125;y=92;break;
      default: throw Error('Unknown accessory '+n);
    }
    const trims=[null,rect(-13,-6,26,12,5,b,2.5)+l('M-9 0H9',e,2.5),cord('M-5 0L-13 19M5 0L13 17',b,4)+bow(0,0,.62,d),bead(-7,0,5.7,e)+bead(7,0,5.7,e),rep(3,i=>rotate(0,0,i*20-15,p('M-5 0H6V22L0 18L-5 23Z',[b,d,e][i],2)))+bead(0,0,6,G),rep(4,i=>o(-12+i*8,0,5,i%2?d:b,1.8))+dotted('M-14 -3H14',W,2)];
    return art+at(x,y,trims[v]);
  }
  if(section!=='toys')throw Error('Unknown section '+section);
  const wheel=(x,y,r,col=b)=>o(x,y,r,col,4)+o(x,y,r*.65,d,2.5)+bead(x,y,r*.28,W)+shine('M'+fix(x-r*.6)+' '+fix(y-r*.6)+'l4 -3',2);
  const stripes=(x,y,w,h,num,col=d)=>rep(num,i=>l('M'+x+' '+(y+i*h)+'h'+w,col,3));
  const spring=(x,y,count)=>at(x,y,rep(count,i=>at(0,i*17,cord('M19 17C-3 -2 -25 17 -25 1C-25 -10 25 -9 25 0Q25 10 9 15',[d,e,a][i%3],6))));
  const mouse=(x,y,k,col=F)=>at(x,y,bead(14,-18,13,col===F?d:e,2.8)+p('M-20 10Q-12 -29 14 -15Q39 -9 30 13Q17 24 -20 10Z',col,3)+o(1,-17,12,col,2.8)+o(1,-17,7,e,0)+bead(-19,8,5,col===F?d:b)+bead(-3,0,3.5,I,1)+l('M-9 7L-24 1M-10 11L-25 14',I,1.7),0,k);
  const starTrail=(x,y,k)=>at(x,y,star(0,0,14,d)+spark(22,-22,9,b)+bead(25,10,4,e),0,k);
  const ball=(x,y,r,col=F)=>o(x,y,r,col,4)+at(x,y,shine('M-40 -17Q-35 -33 -18 -40M-7 -43L-5 -43',5),0,r/52);
  const fluffy=(x,y,r)=>at(x,y,p('M0 -45Q15 -54 23 -39Q39 -44 39 -24Q57 -13 45 0Q54 19 38 22Q36 41 20 38Q3 55 -8 44Q-27 50 -35 27Q-54 19 -45 4Q-56 -13 -39 -23Q-46 -41 -22 -39Q-13 -54 0 -45Z')+shine('M-37 -11Q-36 -21 -29 -19Q-33 -32 -19 -31',4),0,r/48);
  const bird=(x,y,k)=>at(x,y,p('M29 7L47 -8L42 9Q23 45 -15 29Q-32 23 -30 -8C-27 -38 19 -46 29 7Z',F,3)+p('M-27 -9L-44 0L-25 4Z',d,3)+bead(-14,-10,5,I)+p('M-4 9Q6 -1 26 6Q7 37 -4 9Z',e,3)+l('M1 11L10 11',W,3),0,k);
  const bean=(x,y,ang,col)=>rotate(x,y,ang,el(x,y,9,5,col,2.5)+shine('M'+(x-4)+' '+(y-1)+'h4',1.8));
  const stick=rotate(100,100,0,cord('M35 162L138 35',b,9)+cord('M20 181L55 137',F,16)+dotted('M24 175L51 142',W,3,'1 7')+bead(139,34,8,d));
  const plinth=(y=167)=>el(100,y,64,15,b,4)+el(100,y-7,59,11,F,3)+shine('M65 '+(y-8)+'h21',4);
  const blink=at(0,0,l('M-23 2Q-15 10 -7 2M7 2Q15 10 23 2M-3 10Q0 14 3 10',I,3.3));
  switch(n) {
    case 1:return cord('M60 148Q25 180 78 169C149 152 136 201 179 170',F,6)+ball(88,108,66)+
      rep(4,i=>l('M'+(32+i*12)+' '+(78-i*9)+'Q'+(55+i*13)+' '+(43+i*2)+' '+(81+i*14)+' '+(87-9*i),b,4))+
      rep(4,i=>l('M'+(145-9*i)+' '+(77-7*i)+'Q'+(72-13*i)+' '+(94-3*i)+' '+(68-13*i)+' '+[168,163,151,133][i],b,4))+
      rep(4,i=>l('M'+(112-10*i)+' '+(167+i*1.2)+'Q'+(146-13*i)+' '+(129+i)+' '+(100-8*i)+' '+(96+5*i),b,4))+shine('M39 80L49 68M59 62L62 59',5);
    case 2:return p('M26 80L50 47L85 51L107 29L158 52L173 112L156 160L123 177L87 167L60 180L25 144L36 115Z')+
      p('M26 80L78 75L60 109L36 115ZM78 75L107 29L132 88L102 95ZM113 146L173 112L156 160ZM60 180L75 127L25 144Z',e,3)+
      p('M26 80L50 47L78 75ZM158 52L132 88L173 112ZM75 127L113 146L87 167ZM61 109L102 95L75 127Z',b,3)+l('M132 88L113 146L102 95M60 109L75 127',I,3)+star(144,106,13,d);
    case 3:return cord('M129 125C210 114 147 18 117 60Q103 85 147 83',e,5)+mouse(85,138,2.16)+dotted('M123 119Q106 146 115 167',b,4)+bow(150,91,.78,d);
    case 4:return ball(100,108,72)+rotate(100,108,-31,p('M29 93Q96 51 171 93Q173 107 171 122Q105 80 29 122Z',b,3)+p('M36 137Q97 103 164 137Q160 150 148 160Q99 136 51 160Z',d,3)+star(99,85,18,e))+shine('M47 79Q54 65 73 57M85 53L89 52',7);
    case 5:return rotate(100,135,32,fish(109,120,2.55,F)+p('M77 136Q97 178 117 142L127 132Z',d,3)+dotted('M68 104Q80 94 108 95',W,3)+rep(3,i=>l('M'+(66+15*i)+' 114q-8 8 0 16',b,3.5))+heart(128,133,.57,d));
    case 6:return at(101,44,rep(6,i=>at(0,20*i,cord('M46 20C6 0 -47 23 -47 2C-47 -22 47 -22 47 0Q47 12 13 17',[d,a,e,b][i%4],11)+shine('M-36 -8Q-23 -13 -7 -12',3))),6);
    case 7:return cord('M139 32C184 8 204 116 142 101C85 88 151 34 166 100Q183 166 98 154Q59 143 85 178',F,16)+l('M139 30C181 10 198 111 142 99C87 86 151 36 163 101Q175 158 98 151',d,3)+stick+bow(142,30,.67,e);
    case 8:return p('M37 73L80 51L159 72L121 111Z',b)+p('M35 76L130 91V183L35 164Z')+p('M130 91L168 69V155L130 183Z',S)+p('M37 75L15 48L109 62L130 91L167 68L184 88L148 112L130 91L109 112L17 95Z',d)+el(82,138,24,27,b,4)+el(83,142,19,22,I,0)+paw(148,133,.95,W)+l('M42 157L53 159M109 171L121 173',W,4);
    case 9:return rotate(100,100,38,wing(94,138,141,0,F)+l('M93 150L94 104',I,5)+wing(101,144,103,35,d)+wing(94,139,91,-38,b)+cord('M97 135V165',b,12)+bead(97,165,13,G)+bow(97,133,.9,e))+spark(149,123,14,d);
    case 10:return l('M99 44V77',I,6)+bead(100,104,29,d,4)+o(100,110,6,I,0)+l('M100 110V130M75 99Q98 93 126 99',I,3)+cord('M100 52A56 56 0 1 0 100.1 52Z',F,30)+
      rep(8,i=>rotate(100,108,45*i,rect(91,35,18,34,6,i%2?e:b,2.7)+shine('M96 42V51',2.4)));
    case 11:return rotate(100,102,24,berryLeaves(92,56,1.07,d)+p('M48 96Q47 55 98 59Q150 61 142 99L115 174Q104 190 89 174Z')+l('M54 97H71M137 109H120M76 142H95M121 155H109',b,4)+face(99,112,1.22)+shine('M63 82Q70 69 85 70',5));
    case 12:return p('M71 94C15 90 33 18 83 36Q118 47 105 92Q137 102 169 75Q188 164 91 164Q40 163 41 121Q43 99 71 94Z')+p('M48 64Q26 74 14 71Q20 92 53 82Z',d)+bead(65,59,6,I)+shine('M65 45Q82 41 93 53',4)+p('M81 110Q104 89 142 113Q105 155 81 110Z',d,3)+wheel(67,159,22,e)+wheel(139,159,22,e);
    case 13:return coat('M45 81Q27 148 94 179Q161 149 148 81Z')+p('M89 55Q87 23 113 20L117 30Q96 34 103 56Z',b)+p('M97 40Q125 10 159 38Q127 67 97 40Z',e,3)+p('M26 93Q32 42 94 42Q157 43 165 93Z',b)+rep(5,i=>l('M'+(58+i*18)+' 63l14 18m-14 0l14 -18',a,2.6))+o(93,118,18,I)+bean(93,123,14,d)+bean(141,172,-24,d)+bean(164,177,32,d);
    case 14:return plinth()+spring(100,117,3)+rep(2,i=>at(83+i*34,61,el(0,-17,14,34)+el(0,-19,7,23,d,0),i?19:-19))+el(100,88,44,34)+face(100,88,1.27)+bow(99,119,.76,e);
    case 15:return p('M44 177C-41 26 176 -20 181 119Q186 180 156 180Z')+berryLeaves(96,52,1.28,d)+p('M59 179C32 81 158 66 140 179Z',b)+p('M68 179C49 97 144 80 131 179Z',I,0)+rep(5,i=>el([39,52,148,166,35][i],[114,85,79,111,148][i],3,6,e,0))+el(99,176,49,8,W,3)+paw(100,143,1.24,b);
    case 16:return rotate(96,109,-30,el(99,112,87,39,F,4)+el(99,99,87,34,b,4)+el(99,100,68,25,e,3)+el(99,101,51,18,F,2.5)+star(101,101,16,d)+shine('M32 89Q43 81 61 79',5)+l('M140 135Q115 146 73 142',W,3))+spark(156,35,13,d)+spark(165,122,8,b);
    case 17:return rep(8,i=>at(100,110,cord('M0 0Q14 39 0 55Q-11 67 -17 53',i%2?d:F,20)+bead(-14,56,4,W,1.5),-66+19*i))+el(100,88,61,60)+face(100,91,1.53)+shine('M58 63Q65 48 87 42',6)+star(136,58,15,e)+star(115,52,6,W);
    case 18:return p('M22 100L129 66L176 110V172L22 182Z')+mouse(103,62,1.4,d)+p('M22 100L176 110V172L22 182Z',d)+el(60,91,16,6,b,2.5)+el(115,90,16,7,b,2.5)+bead(53,132,17,b)+bead(92,157,10,b)+bead(128,138,21,b)+shine('M31 159V171L53 169',4);
    case 19:return stick+l('M140 34Q179 40 144 95',I,3)+at(127,117,rep(4,i=>petal(0,0,[-61,61,-135,135][i],i<2?1.44:1,i<2?F:d))+el(0,0,7,19,b)+l('M0 -15L-12 -35M0 -15L12 -35',I,2.5)+bead(-12,-35,4,d)+bead(12,-35,4,d)+bead(-35,-19,9,e)+bead(35,-19,9,e),22);
    case 20:return rep(3,i=>rotate(103,98,-18+17*i,p('M57 129Q128 111 121 31L137 49L164 37Q135 106 57 129Z',[d,e,b][i],3)))+fluffy(72,126,58)+star(74,127,33,d)+star(74,127,15,e)+spark(167,128,13,d)+spark(50,41,12,e);
    case 21:return rotate(97,106,-20,p('M43 41Q97 21 146 41Q179 111 146 171Q91 188 43 171Q16 107 43 41Z')+rep(4,i=>l('M'+(53+i*26)+' 40q'+(-26+i*17)+' 62 0 130',b,2.7))+rep(2,i=>at(94,45+i*103,p('M-59 0Q0 11 57 0V19Q0 27 -59 19Z',d,3)+bead(-42,10,4,W)+bead(41,10,4,W)))+bead(85,105,23,b)+o(86,108,18,I,0)+bean(86,119,-22,d)+star(134,94,13,e))+bean(156,172,-21,d)+bean(179,178,20,d);
    case 22:return rep(2,i=>group('translate('+(i?200:0)+' 0) scale('+(i?-1:1)+' 1)',rep(3,j=>cord('M76 '+(130+9*j)+'L'+(37+7*j)+' '+(131+8*j)+'l-13 21',d,6))+cord('M74 125L36 84',F,11)+p('M36 96Q-2 77 25 36L40 66L55 37Q82 79 36 96Z')+shine('M23 63L24 58')+l('M76 128L82 82',I,5)+bead(82,80,12,W)+bead(84,81,5,I)))+el(100,135,60,39)+l('M89 128Q100 143 111 128',I,3)+el(71,129,9,4,d,0)+el(129,129,9,4,d,0)+shine('M60 119Q65 111 74 110',5);
    case 23:return p('M56 52Q90 16 135 32C191 53 201 143 158 162L70 183Z',b)+rep(5,i=>el(131-16*i,96+5*i,52,64,i%2?d:F,4))+el(67,116,40,51,b,3)+el(74,120,33,44,I,0)+paw(79,130,1.3,e)+dotted('M31 86Q61 39 101 79',W,4,'3 8');
    case 24:return plinth()+cord('M99 73V161',b,12)+rep(4,i=>rotate(99,87,90*i,p('M99 87L37 28Q93 3 122 27Q131 53 99 87Z',[a,b,d,e][i])+p('M99 87Q78 44 122 27Q131 53 99 87Z',F,3)+shine('M56 30L72 25',4)))+bead(99,87,14,G,3);
    case 25:return p('M54 72Q59 22 98 22Q140 22 146 77C198 138 158 184 100 184C34 185 9 134 54 72Z',b)+p('M63 77Q68 32 98 32Q129 32 137 81C184 140 142 174 101 174C45 174 25 129 63 77Z',F,0)+el(99,128,46,40,d,0)+bead(99,128,32,e,3)+face(101,68,1.15)+heart(141,90,.58,'#FC7688');
    case 26:return el(100,124,86,56,b,4)+el(100,111,86,56)+el(100,106,71,43,I,4)+el(100,103,41,19,d,3)+paw(100,100,1.29,b)+rep(5,i=>{const t=.55+1.256*i;return rotate(100+56*Math.cos(t),105+31*Math.sin(t),t*57,rect(83+56*Math.cos(t),98+31*Math.sin(t),34,14,7,b,3));})+bead(72,132,13,e)+shine('M29 92Q37 79 53 74',4);
    case 27:return rect(41,83,118,91,4)+rect(41,83,118,91,4,U,0)+p('M24 91L97 22L176 91L164 102L97 49L36 102Z',e)+o(100,112,36,b,4)+o(100,112,30,I,0)+bird(97,116,.79)+rect(30,168,138,14,4,d)+bead(98,78,6,G)+heart(98,41,.72,W);
    case 28:return rep(2,i=>el(52+62*i,166,23,14,b))+cord('M89 81L84 46',G,7)+o(73,37,13,N,8,d)+o(92,31,13,N,8,d)+
      p('M13 149C20 54 127 28 145 148Z')+rep(3,i=>p(poly(48+i*34,[118,95,119][i],22,23,3,1,-90),[d,b,d][i],3))+rect(16,141,130,20,9,d)+el(151,127,32,30)+face(153,122,.88)+shine('M136 111L143 106');
    case 29:return rep(4,i=>rotate(89,130,i*14-32,p('M83 135Q111 85 148 119L183 110L170 161Q127 132 83 135Z',[a,e,d,W][i],3)))+rotate(84,105,-22,rect(47,47,84,119,9)+rep(9,i=>l('M51 '+(63+i*10)+'l76 8',b,3))+rep(2,i=>rect(28,41+i*111,117,26,11,d,4))+el(86,45,57,14,e,3)+el(86,46,24,6,I,0)+star(88,108,27,G));
    case 30:return p('M92 139Q128 149 164 116Q197 95 177 139Q111 208 33 152Z',b)+el(101,133,60,44)+
      p('M89 117L145 49L146 71L173 57L159 102Q149 153 89 117Z',d)+l('M98 116L143 70M100 116L158 86',b,3)+p('M34 70L24 31L63 55L88 21L99 69Z',e)+el(68,101,51,43)+at(68,94,blink)+el(57,126,36,18,e)+o(42,123,3,I,0)+o(65,122,3,I,0)+el(76,154,23,13)+el(121,162,21,12)+heart(143,133,.58,e);
    case 31:return spring(100,20,3)+bead(100,78,9,d)+rotate(100,124,-19,ball(100,124,54)+p('M59 92Q112 84 148 105L153 118Q95 103 48 110Z',e,0)+p('M50 105C-8 110 1 146 101 146Q219 144 152 107L154 119Q193 131 94 133Q14 130 46 118Z',d,3)+star(129,105,10,d))+starTrail(29,73,.85)+spark(162,157,13,e);
    case 32:return cord('M30 175L116 22M173 175L81 22',b,7)+p('M98 42L16 170Q102 195 185 170Z')+p('M98 86L52 177Q90 186 144 177Z',I)+p('M98 85L34 151L52 177ZM98 85L166 151L144 177Z',d,3)+dotted('M42 136L99 56L155 132',W,3,'4 7')+bow(98,48,.64,e)+star(71,121,9,G)+paw(98,150,1.1,e);
    case 33:return rect(32,63,88,84,9)+mouse(68,101,1.21,e)+rect(23,49,101,24,10,d)+rect(20,112,154,42,11)+rect(127,84,25,30,4,b)+rect(120,76,38,14,4,d,3)+rect(12,132,177,22,9,b)+wheel(54,155,27,e)+wheel(123,158,22,e)+wheel(165,164,15,e)+cloud(148,55,.52)+cloud(113,26,.37,d);
    case 34:return el(100,134,84,48,b)+el(100,120,84,48)+rep(8,i=>{const x=100+58*Math.cos(i*.785),y=113+33*Math.sin(i*.785);return petal(x,y,-60+i*18,1.32,F)+flower(x,y,.93,i%2?e:d);})+flower(96,108,1.37,d)+bean(102,112,21,W)+dotted('M36 153Q100 187 164 153',W,3);
    case 35:return cord('M70 58Q96 -6 129 58',d,7)+rep(3,i=>at(51+48*i,78,l('M0 0V67',I,3)+p('M0 44Q-31 81 0 84Q31 81 0 44Z',[a,d,e][i],3)+shine('M-8 66L-5 61',3),[8,0,-7][i],[1,1.23,.89][i]))+cloud(100,72,1.28,F)+face(98,66,1.25)+star(154,48,13,e);
    case 36:return spring(97,76,3)+p('M29 110L47 179H149L171 110Z')+rep(4,i=>l('M'+(47+32*i)+' 126l'+(7-4*i)+' 45',b,7))+stripes(46,137,109,13,3,d)+rect(21,110,155,19,5,e)+star(98,56,49,d)+face(99,57,.81)+spark(158,36,13,e)+spark(32,80,11,d);
    case 37:return rep(5,i=>rotate(82,84,-48+i*23,cord('M82 79Q71 24 96 31',i%2?e:d,6)+bead(97,30,7,e)))+p('M135 123Q137 71 166 77L164 110L189 96Q186 134 159 142C122 207 9 186 13 122C14 49 113 46 135 123Z')+p('M15 139Q76 180 153 143Q121 199 36 169Z',W,2)+bead(50,117,6,I)+heart(85,133,.92,e)+shine('M37 92Q45 83 60 81',5);
    case 38:return ball(101,106,76)+o(101,106,60,W)+rep(10,i=>rotate(101,106,36*i,bead(101,60,11,[d,e,a,b][i%4],2)))+o(101,106,32,b,4)+star(101,106,26,d)+paw(101,107,.83,b)+dotted('M41 86A65 65 0 0 1 157 70',W,4,'7 12');
    case 39:return rep(4,i=>p('M'+(19+12*i)+' 159Q'+(13+12*i)+' 34 100 '+(34+i*15)+'Q'+(187-12*i)+' '+(34+i*15)+' '+(181-12*i)+' 159Z',[a,d,e,b][i],3))+p('M64 158Q66 95 100 95Q135 95 136 158Z',I)+cloud(46,163,.59,W)+cloud(154,163,.59,W)+paw(100,138,1.12,a)+spark(149,34,10,d)+spark(42,27,8,e);
    case 40:return cord('M42 175L49 140M159 177L152 140',e,9)+el(100,135,78,24,e,4)+el(100,132,66,15,b,3)+el(100,130,55,11,d,2.5)+rotate(99,70,24,el(100,67,46,43,b)+el(100,55,45,37)+l('M98 17V80',b,4)+rep(6,i=>o([78,71,84,117,126,112][i],[37,61,75,36,50,66][i],5,b,0))+el(100,92,28,21,b)+face(100,87,.85))+l('M38 72L40 92M51 82L54 94M162 41L161 60',I,3);
    case 41:return rect(36,43,130,86,31)+rect(46,55,110,59,22,b,3)+stripes(50,72,99,13,3,a)+rect(26,106,143,72,9)+rep(2,i=>rect(40+99*i,106,15,72,4,d,3))+rep(7,i=>bead(38+i*20,103-16*Math.sin(i*.5),12,i%2?W:e,2.4))+rect(22,108,151,14,5,d,3)+at(98,123,rep(5,i=>petal(0,11,-55+27*i,.88,i%2?d:e))+bead(0,7,10,W))+spark(140,38,12,d)+star(59,70,13,e);
    case 42:return rep(6,i=>rotate(92,94,-46+19*i,p('M86 87C108 133 46 160 89 183Q108 181 109 151Q98 140 99 84Z',[b,d,e][i%3],3)+bead(90,160,9,i%2?G:b)+shine('M88 150L93 140',3)))+wing(94,110,93,-56,b)+wing(93,106,104,-28,d)+petal(113,48,4,1,e)+petal(110,49,-35,1,d)+bird(110,71,1.36)+star(102,97,15,d)+spark(33,104,11,d);
    case 43:return cord('M53 96L75 147M149 96L125 149',b,4)+el(99,80,80,50)+el(99,80,59,49,e,3)+el(99,80,27,48,d,3)+p('M17 80L10 49L46 60V99L10 107Z',b)+rect(35,72,141,16,7,b,2.5)+rep(5,i=>bead(49+i*26,80,6,d))+rep(2,i=>at(80+38*i,146,p('M-17 0L-15 -21L-7 -12H7L15 -21L17 0Q15 18 0 18Q-16 18 -17 0Z',i?d:e,3)+face(0,0,.6)))+p('M57 149H144L129 179H76Z')+star(100,161,11,d);
    case 44:return starTrail(23,127,.81)+spark(37,74,11,d)+rotate(100,104,38,p('M92 163L109 163L124 129L95 148L72 132Z',d,3)+p('M74 99L46 125V157L97 136L144 157V118L115 91Z',b)+p('M74 142Q41 74 99 18Q154 69 122 142Z')+p('M72 55Q80 33 99 18Q119 34 126 55Z',d,3)+bead(96,88,21,d,3)+bead(96,88,15,e)+star(99,123,9,d))+wheel(79,157,23)+wheel(141,156,23)+star(163,40,13,d);
    case 45:return rotate(100,104,25,rect(33,50,137,115,9)+rep(5,i=>p('M'+(35+i*26)+' 66l13 86 13 -86Z',i%2?e:b,3))+el(100,163,68,15,d)+rect(30,144,141,22,8,d)+
      rect(28,41,145,24,8,d)+el(100,44,72,18,e,4)+el(100,44,55,13,W,3)+rep(4,i=>bead(46+36*i,156,5,e)))+p('M33 99L15 149L40 153Z',e)+bow(37,106,.5,d)+p('M161 50L172 103L187 92Z',d)+bow(163,57,.57,b);
    case 46:return plinth()+cord('M100 42V165',d,10)+rep(3,i=>at(45+i*55,106,l('M0 -41V0',I,3)+fish(0,8,.98,[e,d,F][i])))+p('M20 71L100 23L181 71Z')+p('M49 71L100 23L77 71ZM121 71L100 23L150 71Z',d,3)+rep(6,i=>at(32+i*27,72,p('M-14 0Q0 36 14 0Z',i%2?d:e,3)))+star(100,25,17,d);
    case 47:return rep(3,i=>rotate(128,128,19*i,p('M115 131Q128 83 172 89Q146 107 174 144Q155 156 115 131Z',[a,d,e][i],3)))+el(97,137,61,41)+el(97,137,61,41,U,0)+
      p('M72 85L82 27L110 67Z',e)+rep(4,i=>petal(99,103,-21+i*24,1.3,[b,d,e,b][i]))+p('M41 70L33 22L64 67Z',G)+l('M40 46L48 44M41 56L56 53',b,2.5)+el(65,96,47,44)+at(62,90,blink)+el(52,120,32,17,W)+el(36,117,3,5,b,0)+el(61,117,3,5,b,0)+ellipseFoot()+star(95,67,13,d);
    case 48:return ball(100,109,69)+rep(7,j=>{const y=(j-3)*18,r=Math.sqrt(64*64-y*y);return rep(6,i=>{const w=r/3;return rect(100-r+i*w,102+y,w-1,15,2,[a,e,d,W,b][(i+3*j)%5],1.8);});})+spark(42,54,19,G)+spark(136,74,18,W)+spark(122,146,11,W)+star(162,32,14,e)+star(26,141,10,d)+spark(98,19,11,b);
    case 49:return rect(43,111,115,65,5)+rect(43,111,115,65,5,U,0)+p('M26 113Q32 32 100 32Q170 31 174 113Z')+p('M80 112Q81 43 100 32Q125 44 127 112Z',b)+rect(22,104,156,20,7,e)+
      rotate(100,82,-35,rect(68,68,87,29,7,d)+rect(136,61,26,43,7,b)+el(158,82,10,20,e,4)+shine('M158 71V77',4))+o(100,146,17,b)+star(100,146,11,d)+rect(33,166,135,14,5,e)+star(100,114,12,d)+star(49,47,13,d)+spark(89,17,9,e);
    case 50:return roof(98,134,66,35,e)+rep(2,i=>roof(47+104*i,167,72,33,e))+rect(35,110,131,68,5)+rep(6,i=>rect(33+i*23,99,18,19,2,d,2.8))+p('M73 175V152A27 27 0 0 1 127 152V175Z',b)+p('M80 170V151A20 20 0 0 1 120 151V170Z',I,0)+p('M75 166H125L141 185H60Z',d)+l('M76 179H126M80 173H119',b,2)+rep(2,i=>star(54+i*94,144,14,e))+spark(148,24,12,d)+spark(30,50,9,d);
    default:throw Error('Unknown toy '+n);
  }
  function ellipseFoot(){return el(85,165,21,15,e)+el(128,160,24,15,e);}
};
// end

'use strict';

function jewels(section,n,v,c) {
  const {a,b,d=b,e=d,f=e,ink,light,shade,gold}=c;
  const fab="url(#fabric)", tile="url(#pattern)", none="none";
  const palette=[a,b,d,e,f,gold];
  const col=i=>palette[i%palette.length], round=x=>+x.toFixed(2);
  const many=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join("");
  const group=(transform,body)=>`<g transform="${transform}">${body}</g>`;
  const at=(x,y,body,deg=0,k=1)=>group(`translate(${round(x)} ${round(y)})${deg ? ` rotate(${round(deg)})` : ''}${k===1 ? '' : ` scale(${round(k)})`}`,body);
  const mirror=(body,x=70)=>body+group(`translate(${x*2} 0) scale(-1 1)`,body);
  const around=(x,y,count,fn,angle=0)=>many(count,i=>at(x,y,fn(i),angle+i*360/count));
  const attr=(fill,sw,stroke,opacity=1)=>` fill="${fill}" stroke="${sw?stroke:none}"${sw?` stroke-width="${sw}"`:''}${opacity!==1?` opacity="${opacity}"`:''}/>`;
  const p=(path,fill=fab,sw=3.6,stroke=ink,opacity=1)=>`<path d="${path}"`+attr(fill,sw,stroke,opacity);
  const line=(path,stroke=ink,sw=3,opacity=1)=>p(path,none,sw,stroke,opacity);
  const hi=(path,sw=3)=>line(path,light,sw,.84);
  const dot=(x,y,r,fill=fab,sw=3,stroke=ink,opacity=1)=>`<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}"`+attr(fill,sw,stroke,opacity);
  const oval=(x,y,rx,ry,fill=fab,sw=3,stroke=ink,opacity=1)=>`<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(rx)}" ry="${round(ry)}"`+attr(fill,sw,stroke,opacity);
  const box=(x,y,w,h,rx,fill=fab,sw=3,stroke=ink,opacity=1)=>`<rect x="${round(x)}" y="${round(y)}" width="${w}" height="${h}" rx="${rx}"`+attr(fill,sw,stroke,opacity);
  const textile=(path,fill=fab,sw=3.6)=>p(path,fill,sw)+p(path,tile,0,none,.53);
  const strokeRope=(path,fill=fab,width=10,border=2.7,pattern=true)=>
    line(path,ink,width+border*2)+line(path,fill,width)+(pattern?line(path,tile,width*.94,.66):'')+line(path,light,Math.max(1.4,width*.18),.5);
  const gem=(x,y,r,fill=d,sw=2.5)=>dot(x,y,r,fill,sw)+p(`M${x-r*.78} ${y+r*.2}q${r*.88} ${r*.63} ${r*1.6} -${r*.6}a${r*.84} ${r*.84} 0 0 1 -${r*1.6} ${r*.6}`,ink,0,none,.21)+dot(x-r*.26,y-r*.34,r*.24,light,0);
  const shape=(count,x,y,r,turn=0,inner=1)=>many(count,i=>{
    const t=(turn+i*360/count)*Math.PI/180, R=i%2?r*inner:r;
    return `${i?'L':'M'}${round(x+R*Math.sin(t))} ${round(y-R*Math.cos(t))}`;
  })+'Z';
  const star=(x,y,r,fill=gold,turn=0)=>p(shape(10,x,y,r,turn,.54),fill,r>12?3:1.8)+hi(`M${x-r*.23} ${y-r*.22}l${r*.2} -${r*.23}`,r*.13);
  const twinkle=(x,y,r,fill=light)=>at(x,y,p("M0 -10Q1 -1 8 0Q1 1 0 10Q-1 1 -8 0Q-1 -1 0 -10Z",fill,0),0,r/10);
  const leaf=(x,y,deg,k=1,fill=b)=>at(x,y,p("M0 0Q-16 -13 0 -32Q16 -13 0 0Z",fill,3)+line("M0 -2V-20M0 -9L5 -15",ink,2.4)+hi("M-4 -11Q-6 -15 -2 -22",2.3),deg,k);
  const petal=(x,y,deg,k=1,fill=b)=>at(x,y,p("M0 0C-26 -14 -14 -28 0 -43C13 -28 26 -14 0 0Z",fill,3)+p("M0 -3Q-14 -12 0 -31Q13 -14 0 -3",light,0,none,.34)+hi("M-7 -18Q-8 -22 -4 -27",2.7),deg,k);
  const daisy=(x,y,r,fill=light,mid=gold)=>around(x,y,7,()=>oval(0,-r*.57,r*.29,r*.46,fill,Math.max(1.4,r*.14)))+gem(x,y,r*.4,mid,Math.max(1.3,r*.14));
  const jewel=(x,y,r,fill=b)=>at(x,y,p("M0 -20L14 -2 0 20 -14 -2Z",fill,3.3)+p("M0 -20L4 -2H-14Z",light,0,none,.55)+p("M4 -2L0 20 14 -2Z",ink,0,none,.27)+line("M-13 -2H13M0 18L4 -2 0 -18",ink,1.4,.57)+twinkle(-3,-5,4),0,r/20);
  const drop=(x,y,r,fill=b,angle=0)=>at(x,y,p("M0 -21Q13 -5 13 4A13 13 0 1 1 -13 4Q-13 -5 0 -21Z",fill,3.4)+p("M-9 8Q4 13 10 0Q11 20 -9 8",ink,0,none,.24)+hi("M-6 2Q-6 -2 -3 -6",3.7),angle,r/19);
  const bow=(x,y,k=1,fill=b,angle=0)=>at(x,y,mirror(p("M0 0Q-22 -20 -23 -8L-22 10Q-18 17 0 2",fill,3)+line("M-5 0L-14 -2",ink,2.3)+hi("M-17 -7L-12 -5",2.8),0)+gem(0,0,6,gold,2.5),angle,k);
  const tassel=(x,y,k=1,fill=b)=>at(x,y,line("M0 -10V2",ink,3)+p("M-4 0L-11 21Q0 27 11 21L4 0Z",fill,2.8)+line("M-4 19L-2 8M3 8L5 19",ink,2,.75)+box(-7,-5,14,8,3,gold,2.6)+hi("M-4 -2H0",1.9),0,k);
  const moon=(x,y,r,fill=gold,deg=0)=>at(x,y,p("M5 -24A25 25 0 1 0 23 8C-1 16 -14 -5 5 -24Z",fill,3.5)+hi("M-18 0Q-18 -7 -13 -12",3),deg,r/25);
  const eye=(x,y,r=5)=>dot(x,y,r,ink,0)+dot(x-.24*r,y-.29*r,.35*r,light,0);
  const face=(x,y,k=1)=>at(x,y,eye(-10,0,3.9)+eye(10,0,3.9)+line("M-4 5Q0 11 4 5",ink,2.6)+mirror(oval(-15,6,4,2,b,0),0),0,k);
  if (section==='jewelry') return pendant();
  if (section==='collars') return collar();
  if (section==='leashes') return leash();
  throw new RangeError('Unknown section '+section);

  function pendant(){
    // All charms share a jump ring at (70,10). Keep the clasp above the artwork.
    const link="M70 10V"+({3:17,11:17,17:31,20:17}[n]||54);
    const loop=line(link,ink,9)+line(link,gold,4)+oval(70,17,9,9,none,6)+oval(70,17,9,9,none,2.8,gold);
    let art='';
    switch(n) {
      case 1: {
        const handle=around(0,-26,3,()=>p("M0 0C-35 -5 -22 -34 0 -24C22 -34 35 -5 0 0Z",fab,3.8)+hi("M-14 -13Q-16 -20 -7 -20",3.3));
        art=at(70,70,box(-8,-23,16,83,7,gold,4)+line("M-3 -6V52",light,3)+leaf(5,49,76,.82,b)+leaf(6,31,62,.68,d)+handle+dot(0,-26,14,gold)+gem(0,-26,8,b,2)+box(-13,6,26,9,4,b),36);
        break;
      }
      case 2:
        art=textile("M90 69Q125 28 130 42Q121 68 130 98Q119 114 90 78Z",b)+line("M100 73L122 60M100 74L121 84",ink,2.6)+
          p("M46 47Q65 4 95 31L86 55ZM54 94Q57 128 82 115L90 91Z",d)+
          textile("M10 70Q41 11 104 73Q51 136 10 70Z")+
          p("M44 42Q68 70 44 100Q21 95 10 70Q24 47 44 42Z",light,3.2)+
          p("M57 69Q83 44 81 78Q69 86 57 69Z",b,3)+eye(33,65,7.6)+line("M18 77Q27 84 32 78",ink,2.5)+hi("M25 56Q29 51 36 50",3.7);break;
      case 3:
        art=strokeRope("M70 15C-6 12 5 103 70 86C135 103 146 12 70 15",gold,5,2,false)+
          mirror(drop(34,33,16,b,-48)+drop(20,60,16,fab,-15)+drop(33,85,16,d,-43)+petal(70,83,-129,.91,b))+
          drop(70,109,25,fab)+daisy(70,83,15,d,b)+mirror(gem(48,17,5,gold,2));break;
      case 4:
        art=mirror(p("M41 65C35 37 14 15 7 22Q5 44 15 48C5 46 8 65 21 68C11 70 15 84 36 86Z",light)+line("M18 40L29 57M18 57L28 67",b,3))+
          box(25,47,90,66,10,fab,4)+box(27,49,86,62,9,tile,0)+p("M28 109L71 71L112 109Q70 119 28 109Z",b,3)+
          p("M25 55Q24 46 35 46H105Q116 46 115 55L76 87Q70 91 64 87Z",d,3)+hi("M36 53H77",3.8)+dot(70,82,17,fab)+moon(69,82,11,gold,-15);break;
      case 5:
        art=at(70,70,box(-33,-54,66,113,13,shade,4)+box(-33,-58,66,111,13,fab,4)+box(-30,-55,60,105,11,tile,0,ink,.6)+
          line("M-26 -3H26",ink,4)+hi("M-24 -32V-42Q-24 -50 -15 -50H6",3.5)+
          [[-15,-37],[15,-20],[-15,12],[15,12],[0,26],[-15,39],[15,39]].map(([x,y],i)=>gem(x,y,6.2,i>1?b:light,2.2)).join(''),-25);break;
      case 6:
        art=at(70,70,box(-6,-10,12,80,6,light,3.7)+dot(0,-14,43,fab,4.2)+
          line("M-37 -18C-32 -58 30 -62 35 -17C39 20 -19 36 -25 -8C-30 -35 10 -47 17 -20C25 3 -8 6 -9 -9Q-11 -19 1 -16",b,10)+
          hi("M-32 -30Q-24 -45 -8 -47",5)+twinkle(21,2,7)+bow(0,34,.88,d),21);break;
      case 7:
        art=strokeRope("M67 42Q66 18 84 13",gold,6,2,false)+leaf(68,32,-70,1.13,b)+
          textile("M70 32C97 32 89 57 106 70C141 102 103 132 71 125C13 139 12 88 34 70C49 59 41 32 70 32Z")+
          p("M30 91Q62 127 109 87C113 104 99 122 71 118Q39 124 30 91",ink,0,ink,.17)+face(69,84,1.35)+hi("M42 80Q51 73 54 61",6)+dot(56,51,3,light,0);break;
      case 8:
        art=p(shape(48,70,72,61,0,.927),gold,4)+dot(70,72,49,fab,3.5)+dot(70,72,47,tile,0,ink,.47)+
          p("M43 90C43 79 58 61 70 61C82 61 99 81 97 92C93 111 78 101 70 101S42 112 43 90Z",b)+
          mirror(at(39,64,oval(0,0,8,11,b,2.9)+dot(-2,-4,2.5,light,0),-28)+at(58,49,oval(0,0,8,12,b,3)+dot(-2,-4,2.5,light,0),-15))+hi("M52 88Q55 79 64 73",4);break;
      case 9:
        art=p(shape(8,70,72,62,22.5),gold,4)+dot(70,72,48,fab,3.6)+dot(70,72,45,tile,0,none,.43)+
          around(70,72,16,i=>line("M0 -42V"+(i%4?-38:-32),i%4?light:gold,i%4?2.4:4))+
          at(70,72,p("M0 -43L12 0 0 42 -12 0Z",light,3.5)+p("M0 -43L12 0H-12Z",b,3)+p("M0 -41V40L12 0Z",ink,0,none,.24),32)+gem(70,72,7,gold)+
          around(70,72,4,()=>dot(0,-53,2.4,ink,0));break;
      case 10:
        art=line("M45 47C24 35 53 32 40 20M67 45C50 30 81 26 68 12",ink,8)+line("M45 47C24 35 53 32 40 20M67 45C50 30 81 26 68 12",light,3.2)+
          oval(69,110,58,12,b,3.6)+oval(69,107,46,6,light,2.6)+
          strokeRope("M89 66C138 37 140 96 88 95",gold,9,3,false)+textile("M18 57Q17 113 60 111Q103 113 102 57Z")+
          oval(60,57,42,10,light,3.6)+oval(60,59,34,6,shade,0)+hi("M30 71Q31 82 38 90",4)+
          face(62,82,1.06)+gem(107,48,12,b,3)+leaf(107,38,54,.68,d);break;
      case 11:
        art=line("M21 47Q69 -13 119 47",ink,6)+line("M21 47Q69 -13 119 47",gold,2.6)+
          many(2,j=>strokeRope(`M20 ${55+j*33}H120`,gold,5,2,false)+many(6,i=>oval(36+i*13.5,55+j*33,6.6,14,i===j*3+1?fab:col(i+j),2.8)+hi(`M${34+i*13.5} ${48+j*33}v4`,2)))+
          mirror(box(10,29,16,83,6,fab)+box(12,32,12,77,5,tile,0)+gem(18,33,9,d,2.6)+gem(18,108,9,b,2.8)+line("M13 71H23",ink,2.6));break;
      case 12:
        art=textile("M61 90L74 11L93 83L129 45L110 94L72 120Z",b)+
          p("M6 72L27 42L59 79L87 91L72 120L28 58Z",d)+p("M27 42L28 58L6 72Z",gold,3)+eye(31,53,2.4)+
          textile("M41 91L31 14L109 94L72 120Z")+p("M31 14L72 120L41 91Z",e,2.6)+
          line("M41 91L109 94",ink,2.6)+hi("M42 36L69 66",3.5);break;
      case 13:
        art=line("M47 81L56 110H84L93 81M70 86V115",ink,3.6)+
          textile("M52 91C-18 -8 156 -10 88 91Q71 99 52 91Z")+
          p("M57 92Q17 15 70 14Q123 15 83 92Z",b,3)+p("M67 94Q49 29 70 15Q91 29 73 94Z",d,3)+
          hi("M37 48Q38 34 47 29",4)+box(53,104,34,24,6,gold,3.6)+box(50,101,40,9,4,e,3.1)+line("M59 114L68 122L79 114",shade,2.6);break;
      case 14:
        art=strokeRope("M80 41C28 45 46 6 67 16Q85 25 63 30",e,5,2,false)+
          at(70,74,textile("M-40 48Q-10 31 -31 5Q-56 -41 16 -51L30 -60L34 -37Q70 28 -40 48Z")+
          p("M23 -40Q56 19 -30 38Q-2 22 -23 -1Q-47 -30 23 -40Z",shade,2.4)+
          gem(7,-25,15,b)+gem(12,2,15,d)+gem(-7,22,13,e)+
          p("M30 -39Q67 34 -39 48Q26 23 30 -39Z",b,3.3)+leaf(17,-41,-74,.84,d),20);break;
      case 15:
        art=dot(70,72,59,gold,4)+dot(70,72,47,fab,3.4)+around(70,72,12,()=>dot(0,-53,2.8,shade,1.3))+
          dot(93,51,11,d,2.5)+line("M68 38V92",ink,4)+p("M62 43L36 77H62Z",light,2.6)+textile("M73 50L97 75H73Z",b,2.6)+
          p("M33 81H105L88 99H48Z",e,3)+p("M29 91Q39 81 52 93T78 93T111 91Q98 116 70 118Q43 118 29 91Z",b,3)+hi("M47 101Q55 110 68 103T92 102",3.1);break;
      case 16:
        art=mirror(strokeRope("M70 14Q37 13 15 50L50 70",gold,6,2,false)+gem(22,40,8,b)+gem(17,56,8,e))+
          gem(70,115,15,d)+gem(56,93,16,e)+gem(84,93,16,b)+gem(41,66,16,d)+gem(99,66,16,e)+gem(70,68,19,fab)+
          mirror(leaf(70,42,-55,1.24,b))+strokeRope("M70 44Q61 33 74 19",gold,5,2,false)+twinkle(70,45,8);break;
      case 17:
        art=around(70,71,2,i=>at(0,0,p("M21 24Q55 24 50 50Q35 36 17 43Q12 31 2 26Z",i?f:d,3)+
          p("M-25 -11Q0 -18 4 10Q-7 1 -29 4Z",i?e:b,3)+
          textile("M-6 -24C-61 -5 -19 51 24 29C-30 81 -81 14 -45 -33C-26 -62 19 -46 -6 -24Z",i?b:fab)+
          p("M-46 -32C-27 -65 21 -47 -6 -24L-20 -14Q-36 -11 -46 -32Z",i?d:f,2.8)+eye(-19,-33,5)+hi("M-48 -9Q-54 5 -45 20",4)+line("M-39 0Q-31 8 -31 -2M-34 16Q-26 20 -26 12",light,2.6)))+gem(70,71,8,gold);break;
      case 18:
        art=mirror(p("M29 47Q16 20 23 12Q40 14 55 30Z",b)+p("M32 35L29 22L42 29Z",d,0))+
          dot(70,65,50,fab,4)+dot(70,65,41,light,3)+around(70,65,12,i=>line("M0 -35V"+(i%3?-32:-28),i%3?ink:b,i%3?2.5:4))+
          line("M58 45L70 65L92 57",ink,4)+at(57,43,oval(0,0,5.2,8,d,2.8),-30)+at(91,57,oval(0,0,5.2,8,b,2.8),72)+gem(70,65,6,gold)+
          line("M112 75Q137 71 122 104",ink,4)+dot(121,100,6,gold,2.6)+tassel(121,110,.87,e);break;
      case 19:
        art=textile("M54 93V72Q21 73 21 47Q22 32 35 43Q36 59 54 54V36Q53 14 70 14Q87 14 86 36V63Q104 62 104 49Q121 32 121 58Q121 82 86 82V94Z")+
          hi("M61 53V37Q61 29 66 29",3.5)+face(70,60,.81)+
          daisy(38,33,13,b,d)+daisy(106,43,14,e,b)+daisy(79,23,15,d,f)+
          p("M35 95H105L96 126H44Z",b)+p("M35 95H105L96 126H44Z",tile,0)+box(29,86,82,13,5,e,3.5)+jewel(70,112,12,d);break;
      case 20:
        art=mirror(line("M70 16Q28 13 14 39",ink,5)+gem(42,20,6,gold)+gem(28,27,6,d))+
          many(3,j=>line(`M14 39Q70 ${76+j*35} 126 39`,ink,3.5)+many(9,i=>{
            const t=(i+1)/10;
            return gem(14+112*t,39+2*(37+j*35)*t*(1-t),4.6,col(i+j),1.6);
          }))+mirror(gem(14,39,7,b)+line("M17 46V82M41 78V100",ink,2.6)+star(18,84,11,e,-9)+star(41,103,14,d,17))+line("M70 91V111",ink,3.4)+star(70,114,20,gold);break;
      case 21:
        art=mirror(line("M67 58Q57 23 46 24",ink,3.3)+gem(46,22,5,e,2)+
          petal(67,74,-139,1.26,d)+drop(36,93,15,e,-32)+tassel(31,112,.8,b)+
          textile("M65 63Q3 -21 10 52Q18 90 68 80Z")+
          p("M61 66Q18 15 19 44Q19 71 64 75Z",b,2.6)+gem(31,51,10,f)+jewel(49,64,8,d))+
          oval(70,75,9,31,e,3.2)+gem(70,54,10,gold)+line("M65 77H75M65 86H75",ink,2.3);break;
      case 22:
        art=[-59,59,-38,38,-19,19,0].map((angle,i)=>{
          const k=1-Math.abs(angle)*.0073;
          return at(70,117,textile("M0 0Q-3 -23 -16 -61Q-30 -85 0 -106Q30 -85 16 -61Q3 -23 0 0Z",col(i))+
            p("M0 -42Q-34 -67 0 -95Q34 -67 0 -42Z",gold,2.8)+drop(0,-68,16,col(i+2))+jewel(0,-68,11,d)+line("M0 -10V-43",ink,2.7),angle,k);
        }).join('')+bow(70,114,1.14,b)+gem(70,114,11,f);break;
      case 23:
        art=mirror(line("M34 80V102M48 91V112",ink,3)+jewel(34,106,14,d)+jewel(48,115,14,b))+
          around(70,62,14,i=>p("M-8 -36L0 -54L8 -36Z",i%2?d:gold,2.5))+
          dot(70,62,41,gold,3.5)+dot(78,57,35,fab,3.5)+dot(78,57,32,tile,0)+twinkle(68,53,12,f)+star(93,68,9,e)+gem(70,102,6,b,2)+drop(70,119,17,e);break;
      case 24:
        art=line("M69 16V42M34 53V114M70 55V118M106 53V114",ink,5)+line("M34 55V114M70 55V118M106 53V114",gold,2.6)+
          p("M70 13Q85 7 102 20Q80 19 70 29Z",f)+textile("M16 58Q56 46 70 28Q92 48 124 58Z")+
          p("M43 57L70 28L98 57Z",b,2.8)+p("M70 31L81 57H59Z",d,2.4)+
          many(5,i=>at(26+i*22,56,p("M-11 0H11Q12 25 -11 13Z",col(i),2.4)+dot(0,7,3,gold,0)))+
          many(3,i=>at(34+36*i,91+i%2*5,p("M-10 -5L-20 4L-17 -6L-10 -9Z",e,2.3)+
          p("M-10 3Q-22 -12 2 -8L6 -18L11 -14Q30 -7 13 -5L10 4L16 13L9 14L3 7L-6 8L-11 14L-16 11Z",col(i+2),2.4)+eye(10,-10,1.9)+p("M-9 -8H2V0H-6Z",b,1.5)))+
          box(17,113,106,12,6,gold,3.2)+many(7,i=>dot(28+14*i,119,3,col(i),1));break;
    }
    const trim=[
      strokeRope("M70 31C46 5 70 7 70 18C70 7 94 5 70 31",b,4.5,1.8,false),
      jewel(70,20,14,b),
      drop(70,20,12,d),
      line("M70 13Q88 9 92 23",ink,3.2)+tassel(92,25,.8,b),
      mirror(strokeRope("M70 24C58 3 36 9 45 21C54 30 63 12 52 17",gold,3.6,1.7,false))
    ][v-1];
    // Set the motif on the clasp even on openwork brass and wire designs.
    return loop+at(70,72,group("translate(-70 -72)",art),0,.94)+trim+dot(70,13,6.5,a,2)+dot(70,13,5.7,tile,0)+dot(68,11,1.5,light,0);
  }
  function collar(){
    const both=s=>mirror(s,120);
    const band=(y=17,h=36,fill=fab)=>box(9,y,222,h,12,fill,4)+box(11,y+2,218,h-4,10,tile,0,none,.55)+
      line(`M21 ${y+h-5}H218`,ink,5,.23)+hi(`M17 ${y+8}Q17 ${y+5} 24 ${y+5}H206`,2.6);
    const wave=(start,y,count,width,height)=>`M${start} ${y}`+many(count,i=>`q${width/2} ${i%2?-height:height} ${width} 0`);
    const facet=(x,y,size,fill)=>at(x,y,p(shape(8,0,0,24,22.5),gold,3.2)+p(shape(8,0,0,18,22.5),fill,2.4)+p("M-16 -7L-7 -16H7L16 -7H-16Z",light,0,none,.48)+p("M-16 7H16L7 16H-7Z",ink,0,none,.24)+twinkle(-6,-5,7),0,size/24);
    let art='';
    switch(n) {
      case 1:
        art=both(strokeRope("M17 24Q48 21 102 33",fab,13)+strokeRope("M17 42Q53 52 109 42",d,13)+
          box(47,17,27,37,6,gold,3.4)+line("M54 20V51M61 20V51M68 20V51",ink,2.6)+hi("M53 25H67",2.2))+
          strokeRope("M84 39C118 4 137 69 155 40C169 17 123 13 110 39Q96 61 84 39",b,11,3.4)+
          strokeRope("M151 34Q134 13 111 35Q83 61 78 32Q80 12 111 30L145 50",fab,10,3.1)+
          strokeRope("M104 47L117 34",d,10,2.6);break;
      case 2:
        art=band(28,26,b)+both(textile("M10 42L37 20L51 30L72 12L109 47L100 55H16Z")+
          p("M51 30L72 12L90 29L80 27L74 33L69 26L61 32Z",light,2.7)+p("M18 36L37 20L52 31L40 29L34 34L29 30Z",d,2.2))+
          p(shape(24,120,39,27,0,.77),gold,3)+gem(120,39,16,d,3)+face(120,40,.72);break;
      case 3:
        art=box(10,18,220,36,15,shade,4)+strokeRope(wave(16,20,18,11.5,8),b,9,2.5,false)+
          strokeRope(wave(16,52,18,11.5,8),b,9,2.5,false)+
          box(14,22,212,27,9,fab,3)+box(16,24,208,23,9,tile,0)+many(13,i=>at(24+16*i,36,p("M-8 0L0 -11L8 0L0 11Z",none,2.5,shade)+hi("M-4 1L0 -5",1.8)))+
          at(120,36,box(-17,-17,34,34,6,gold,3.6)+box(-12,-12,24,24,4,d,2.6)+line("M0 -11V12M-11 0H11",b,3),45);break;
      case 4:
        art=band(19,34,b)+both(many(5,i=>at(18+i*18,36,p("M-7 0L8 -14L21 -14L9 0L21 14H8Z",i%2?d:fab,2.6)+hi("M0 0L9 -9",2.1))))+
          both(p("M120 42Q93 57 84 14Q122 15 120 42Z",fab,3.6)+line("M94 23L118 42M102 31V24M107 34L99 36",ink,2.3)+hi("M99 21Q111 22 113 29",2.8))+
          drop(120,53,14,gold);break;
      case 5:
        art=band(24,26)+line("M14 30H226M14 44H226",b,4)+both(many(3,i=>line(`M${61+11*i} 34l4 3l-4 3`,light,2.4)))+
          textile("M116 14H139L125 33H139L106 64L114 43H100Z",b)+hi("M119 20L109 37",3.2);break;
      case 6:
        art=band(17,39,b)+many(12,i=>box(18+i*17,20+16*(i%2),17,16,1,fab,1.4))+
          box(96,13,48,48,9,gold,3.6)+box(104,21,32,32,5,fab,3)+box(105,22,30,30,5,tile,0)+
          line("M139 37H118",ink,9)+line("M138 37H118",gold,4)+hi("M105 17H124",2.7);break;
      case 7:
        art=both(many(4,i=>at(14+i*21,36,
          textile("M-4 1C-4 -18 12 -24 30 -8L46 13Q25 21 12 8L2 -3",col(i%3),3)+
          p("M-4 1Q-4 26 23 15L39 -6Q20 -15 10 -4Z",col((i+1)%3),3)+hi("M6 6Q12 6 19 -2",2.6))))+
          box(96,14,48,45,11,shade,3.6)+box(102,14,36,45,7,b,2.7)+hi("M110 23H130M111 30V43",3.7);break;
      case 8:
        art=box(9,15,222,42,20,b,4)+line("M27 50H215",ink,5,.2)+
          textile("M10 35Q10 15 34 15H206Q229 15 230 35Q229 51 212 39Q194 26 190 42Q182 58 166 40Q156 28 146 42Q133 52 127 36Q117 25 109 46Q95 58 87 39Q78 29 68 41Q54 52 47 37Q41 30 31 41Q13 49 10 35Z")+
          many(15,i=>at(25+i*13.5,23+(i*5%12),box(-5,-2.4,10,4.8,2.4,i%3?b:light,1.6),i*68))+hi("M23 21L37 20",2.8);break;
      case 9:
        art=band(15,42,shade)+many(14,i=>box(18+i*15,19,9,5,1.5,light,0)+box(18+i*15,48,9,5,1.5,light,0))+
          many(6,i=>box(18+i*35,26,28,20,2,i%2?b:fab,1.5)+box(18+i*35,26,28,20,2,tile,0))+
          box(92,29,56,35,4,b,3.4)+at(119,23,box(-27,-5,56,11,2,ink,2.7)+many(4,i=>p(`M${-24+i*13} -4h7l-6 8h-7Z`,light,0)),-13)+
          line("M95 36H144",ink,3)+p("M114 41L130 49L114 57Z",light,2.1);break;
      case 10:
        art=band(16,39,b)+many(15,i=>box(15+i*14,17,14,36,3,light,2))+
          many(14,i=>i%7===2||i%7===6?'':box(24+i*14,16,10,21,2,ink,2))+
          dot(120,40,25,gold,3.6)+dot(120,40,20,fab,2)+p("M110 48V30L132 25V44H128V33L114 36V48Z",d,2.2)+
          oval(108,48,6,4.6,d,2.2)+oval(126,44,6,4.6,d,2.2);break;
      case 11:
        art=band(22,28,b)+many(7,i=>at(28+i*30.7,36,p(shape(6,0,0,20),i%2?gold:fab,3.4)+p(shape(6,0,0,16),tile,0)+hi("M-10 -7L0 -13L10 -7",2.4)))+
          both(at(105,31,oval(0,0,11,22,light,3.1)+hi("M-5 -3V-10",2.8),-53)+line("M118 30L112 17",ink,3)+dot(111,16,3,ink,0))+
          oval(120,44,16,20,gold,3.5)+line("M107 45H133M111 55H129",ink,6)+eye(113,35,3.2)+eye(127,35,3.2);break;
      case 12:
        art=many(7,i=>at(30+i*30,29,p(`M-17 0H17L0 ${i===3?39:31}Z`,col(i%3),3.2)+
          (i%2?line("M-8 8L6 16M-4 17L2 22",light,3.6):dot(-5,8,3,light,0)+dot(5,8,3,light,0)+dot(0,18,3,light,0))))+
          band(13,18)+both(gem(20,22,6,d,2))+bow(120,27,.86,b);break;
      case 13:
        art=band(14,26,b)+many(13,i=>at(120+(i-6)*13,19,p("M-7 0L-12 36Q0 46 12 36L7 0Z",i%2?d:fab,2.7)+line("M0 8L-3 33",shade,2.4)+hi("M3 13V32",2.4),-(i-6)*5.3))+
          oval(120,41,22,30,gold,3.4)+oval(120,41,16,24,b,2.9)+oval(120,41,14,21,tile,0)+jewel(120,41,18,d);break;
      case 14:
        art=band(22,32)+both(strokeRope("M46 49L45 29L39 19M44 35L32 28M44 40L58 27M58 28V18",b,6,2.4,false)+
          gem(24,43,8,d)+gem(63,42,8,e))+
          [79,161,120].map((x,i)=>at(x,38,p("M-7 19Q-30 4 -23 -8Q-21 -15 -14 -13Q-11 -22 -4 -18Q0 -25 6 -18Q14 -21 17 -13Q29 -12 23 0L8 19Z",col(i+1),3.1)+
            many(5,j=>line(`M0 14L${(j-2)*7} ${-14+Math.abs(j-2)*4}`,ink,1.9,.64))+gem(0,16,7,light,2),i===2?0:i?20:-20,i===2?1.26:.88)).join('');break;
      case 15:
        art=strokeRope("M16 44C70 77 171 -6 224 27",b,10,3)+strokeRope("M16 26C77 3 165 77 224 44",fab,10,3)+
          both(strokeRope("M16 26Q8 32 16 44",e,10,3,false)+gem(52,23,7,gold))+
          at(120,39,oval(0,0,41,12,none,6)+dot(0,0,25,fab,3.4)+dot(0,0,23,tile,0)+
            line("M-41 0C-41 16 41 16 41 0",ink,9)+line("M-41 0C-41 16 41 16 41 0",d,4.5)+hi("M-16 -7Q-15 -13 -7 -16",3.6),-21);break;
      case 16:
        art=band(14,43)+many(10,i=>at(25+i*21,36,p("M0 -20L19 0L0 19L-16 0Z",col(i%4),2.6)+p("M-16 0H19L0 19Z",ink,0,none,.23)))+
          around(120,38,8,i=>jewel(0,-15,13,i%2?b:e))+gem(120,38,11,d,3);break;
      case 17:
        art=both(textile("M110 23Q78 29 66 12L68 22Q42 6 19 21L27 23Q11 27 9 43Q41 42 52 58L54 51Q78 67 110 49Z")+
          p("M10 42Q12 28 26 23L19 21Q37 10 52 16L43 27L55 26L42 36L52 40L34 46Z",light,2.8)+hi("M61 27Q73 35 90 32",3))+
          p("M91 41L93 11L111 24H129L147 11L149 41Q139 57 120 65Q97 52 91 41Z",d,3.6)+
          both(p("M95 41Q115 41 120 61Q102 57 95 41Z",light,0)+p("M99 29V20L107 26Z",b,0)+eye(110,39,4))+
          p("M114 49H126Q120 60 114 49Z",ink,2);break;
      case 18:
        art=band(27,25)+many(9,i=>at(21+i*24.75,i%2?42:47,
          leaf(0,1,126,.53,f)+p("M-11 -26L-5 -20L0 -32L5 -20L11 -26Q16 4 0 4Q-16 4 -11 -26Z",col(1+i%4),2.6)+
          p("M-11 -24Q-4 -21 5 0Q-12 1 -11 -24Z",fab,1.8)+hi("M5 -14L3 -8",2.1),i%2?-8:8))+bow(120,53,.9,e);break;
      case 19:
        art=band(25,32)+both(many(4,i=>at(23+i*22,25,box(-10,-10,14,16,2,b,2.8)+box(-4,12,8,11,4,light,2)))+
          box(65,28,25,31,3,e,3)+p("M60 29L78 11L95 29Z",d,2.8)+box(73,36,9,12,4,light,2.4))+
          box(97,22,46,44,3,shade,3.3)+p("M105 66V49Q120 28 135 49V66Z",b,3.2)+
          line("M120 48V64",ink,2.5)+dot(120,28,17,gold,3.2)+dot(120,28,12,light,2.1)+line("M120 20V29L126 31",ink,2.8);break;
      case 20:
        art=band(18,34)+many(3,j=>many(8+j%2,i=>at(32-j%2*9+i*(j%2?24:25),38-j*11,
          p("M-13 0Q0 -6 13 0Q15 13 0 22Q-15 13 -13 0Z",col(1+(i+j)%4),2.3)+hi("M-8 4L-5 11",2.3))))+
          both(textile("M107 37Q91 9 62 12Q68 26 65 36Q80 32 85 47Q93 43 107 54Z")+
          line("M68 17L102 38L83 27L86 44",ink,2.5))+facet(120,40,24,f);break;
      case 21:
        art=band(28,26,b)+both(many(4,i=>at(27+21*i,56,
          p("M0 0Q-21 -1 -16 -27L-9 -22Q-14 -38 2 -45Q0 -34 10 -29L14 -35Q25 -10 0 0Z",col(i+1),2.8)+
          p("M-1 -3Q-14 -11 -3 -24Q0 -14 6 -13L7 -20Q15 -7 -1 -3Z",gold,1.8),0,i%2?.79:1))+twinkle(51,19,7,d))+
          facet(120,41,30,b)+jewel(120,41,17,e);break;
      case 22:
        art=band(18,34)+both(strokeRope("M16 45C32 8 70 63 53 47C41 36 80 13 88 21",gold,6,2,false))+
          many(5,i=>at(49+i*36,33,p("M-23 -12H23Q20 20 0 20Q-20 20 -23 -12Z",col(i+1),3.4)+
          p("M-18 -8H18Q14 15 0 15Q-14 15 -18 -8Z",i%2?d:b,2.2)+line("M-11 5L0 -8L10 6M0 -7V13",light,2.3),i%2?-20:20))+
          both(daisy(27,34,14,light,b)+daisy(82,48,11,e,b))+daisy(120,53,14,f);break;
      case 23:
        art=band(19,31)+both(many(6,i=>line(`M${31+i*14} 45v${7+i*2}`,ink,2.4)+gem(31+i*14,53+i*2,5,col(1+i%4),2))+
          many(4,i=>at(103,44,p("M0 0Q-28 -5 -54 -31Q-11 -38 0 0Z",col(i+1),2.8)+line("M-5 -4L-40 -25",light,2.7),-i*9,.94+i*.12)))+
          p("M120 35Q99 21 78 26Q83 64 109 53L120 60L132 53Q158 64 162 26Q139 21 120 35Z",fab,3.8)+
          both(p("M91 35Q107 35 110 45Q95 48 91 35Z",light,2.3))+jewel(120,39,13,gold);break;
      case 24:
        art=band(20,29)+both(many(4,i=>at(24+i*23,41,petal(0,0,-25,.69,col(i))+petal(0,2,29,.74,col(i+1))+
          petal(1,6,0,.79,col(i+2))+drop(0,53-41+i*2,10,col(i+1)))))+
          [-58,58,-36,36,-16,16,0].map((deg,i)=>petal(120,55,deg,1.04,col(i))).join('')+
          [-73,73,-38,38,0].map((deg,i)=>petal(120,55,deg,.68,col(i+1))).join('')+
          gem(120,51,10,gold)+drop(120,65,10,e);break;
    }
    const lace=many(7,i=>at(22+i*14,47,p("M-7 0H7Q8 19 0 13Q-9 17 -7 0Z",light,2.3)+dot(0,6,2.2,b,0)));
    const trim=[
      box(26,22,20,27,4,b,2.6)+box(28,24,16,23,3,tile,0)+hi("M31 26H40",2.2)+dot(36,43,2.5,gold,1.2),
      line("M39 35V49",ink,6)+oval(39,51,10,13,gold,2.8)+oval(39,51,6,9,b,1.8)+twinkle(38,49,5),
      many(3,i=>gem(26+12*i,36,5.5,gold,2)),
      strokeRope("M27 22L47 49",b,6,2,false)+strokeRope("M47 22L27 49",d,6,2,false),
      both(lace)
    ][v-1];
    return group(n===15?"translate(2 2) scale(.983 1)":"translate(0 2)",art+trim);
  }
  function leash(){
    // The cubic is parameterized for beads and links to follow the tangent.
    const bend="M28 32C76 38 79 77 115 130";
    const point=t=>{
      const u=1-t;
      const x=28*u*u*u+228*u*u*t+237*u*t*t+115*t*t*t;
      const y=32*u*u*u+114*u*u*t+231*u*t*t+130*t*t*t;
      const angle=Math.atan2(6*u*u+78*u*t+53*t*t,48*u*u+6*u*t+36*t*t)*180/Math.PI;
      return [x,y,angle];
    };
    const on=(t,body,tilt=0,k=1)=>{
      const [x,y,angle]=point(t);
      return at(x,y,body,angle+tilt,k);
    };
    const lineUp=(count,fn,start=.08,end=.97)=>many(count,i=>on(start+(end-start)*i/(count-1),fn(i)));
    const grip=(r=36,fill=fab,w=13)=>dot(0,0,r,none,w+6)+dot(0,0,r,none,w,fill)+dot(0,0,r,none,w-1,tile,.7)+hi(`M${-r+1} -1A${r} ${r} 0 0 1 -5 ${-r+1}`,3.6);
    const cord=(fill=fab,w=13)=>strokeRope(bend,fill,w,3);
    const baseGrip=()=>strokeRope("M-25 -27C5 -51 45 -19 36 12C30 32 9 44 -17 31Q-49 8 -25 -27Z",fab,13);
    const bubble=(x,y,r,fill=b)=>dot(x,y,r,fill,2.8,ink,.74)+dot(x,y,r*.65,light,1.7,ink,.57)+at(x,y,hi("M-12 -2Q-11 -10 -4 -12",3.6)+dot(8,8,2.8,light,0),0,r/17);
    const chevron=(x,y,color)=>at(x,y,line("M-5 -6L1 0L-5 6",color,3.6));
    let lead='',handle='';
    switch(n) {
      case 1:
        lead=cord(fab,18)+line("M32 28C78 34 85 78 118 126",b,4)+line("M31 37C73 42 73 76 111 132",d,3.6);
        handle=grip(35,b,14)+star(-19,-23,26,d,-12)+star(30,18,11,gold,14)+twinkle(36,-3,6,light);break;
      case 2:
        lead=cord(fab,17)+lineUp(5,i=>leaf(0,0,i%2?25:155,.52,b),.25,.88)+daisy(49,39,16,light,d);
        handle=baseGrip()+leaf(-28,-29,-40,.7,b)+daisy(-25,-25,20,light,d)+daisy(23,26,14,light,d);break;
      case 3:
        lead=lineUp(9,i=>oval(0,0,14,i%2?5:8,none,9)+oval(0,0,14,i%2?5:8,none,4,i%2?b:gold)+hi("M-8 -4H-3",1.9),.08,.94);
        handle=grip(34,light,20)+around(0,0,4,()=>p("M-12 -43A45 45 0 0 1 12 -43L6 -23Q0 -25 -6 -23Z",b,2.6)+hi("M-6 -38H4",2.6),45)+dot(0,0,34,none,1.6,gold);break;
      case 4:
        lead=strokeRope("M28 32C32 50 61 23 62 54C63 70 89 54 87 86C86 105 111 106 116 130",fab,18,3)+
          [[42,39],[62,49],[73,65],[87,81],[93,101],[108,116]].map(([x,y],i)=>dot(x,y,4.9,i%2?b:d,0)).join('');
        handle=strokeRope("M-25 -27C11 -57 56 1 26 28C-16 65 -60 -11 -14 -12Q12 -13 4 11",fab,16,3)+
          gem(4,10,15,b,3)+eye(8,5,3.4)+line("M16 13L28 15M28 15L31 19M28 15L32 12",ink,2.4)+
          [[4,-30],[23,-14],[30,11],[6,34],[-22,21]].map(([x,y])=>dot(x,y,4,d,0)).join('');break;
      case 5:
        lead=cord(fab,11)+lineUp(9,()=>line("M-4 0H4",light,2.8));
        handle=at(0,0,box(-32,-40,64,80,15,none,19)+box(-32,-40,64,80,15,none,13,fab)+
          box(-32,-40,64,80,15,none,10,tile)+many(4,i=>line(`M-32 ${i*13-24}v8M32 ${i*13-24}v8`,light,3))+
          hi("M-16 39H15",3.5),-38);break;
      case 6:
        lead=cord(b,12)+lineUp(10,i=>at(0,0,oval(0,0,5.8,9.8,i%2?fab:b,2)+hi("M-2 -4L1 -6",1.9),32));
        handle=at(-1,-2,box(-7,-40,14,44,7,gold,3.5)+box(-43,-13,86,29,12,fab,3.6)+box(-42,-11,84,25,10,tile,0)+
          line("M-27 -9V11M-20 -9V11M21 -9V11M28 -9V11",b,3)+mirror(dot(-42,1,10,gold,3)+dot(-42,1,4.5,b,2),0)+hi("M-12 -6H12",3),-40);break;
      case 7:
        lead=cord(fab,13)+lineUp(11,i=>box(-3.8,-11,7.6,22,3,i%2?b:d,2.4)+hi("M0 -7V-3",1.6),.25,.84);
        handle=at(0,0,strokeRope("M-39 12A39 43 0 1 1 39 12Z",fab,15,3)+box(-29,1,58,22,9,b,3.6)+hi("M-19 7H16",3.4),-20);break;
      case 8:
        lead=strokeRope("M29 27C80 31 83 77 118 126",b,8,2.8)+strokeRope("M29 38C68 44 73 77 110 131",fab,8,2.8)+
          lineUp(3,()=>box(-7,-15,14,30,4,gold,3.1)+hi("M-2 -10V6",2.4),.25,.83);
        handle=strokeRope("M-31 -35Q-40 -37 -38 -24L-27 32Q-26 42 -15 37L39 -2Q46 -11 34 -14Z",fab,13,3)+
          at(10,20,box(-26,-10,52,19,7,b,3.2)+hi("M-19 -4H11",3.2),-35);break;
      case 9:
        lead=cord(fab,8)+on(.49,box(-17,-8,34,16,6,b,2.7)+dot(-6,0,3,light,0)+line("M2 0H10",light,3));
        handle=strokeRope("M-39 15C-49 -58 49 -58 39 15",fab,12,3)+hi("M-20 -32Q-1 -41 17 -32",3)+
          mirror(at(-34,16,box(-13,-22,26,44,11,b,3.4)+box(-5,-19,13,39,6,shade,2.6)+hi("M-8 -12V2",2.8),-19),0);break;
      case 10:
        lead=cord(fab,19)+lineUp(12,i=>line(i%3?"M0 -8V-2":"M0 -8V4",ink,i%3?2:2.8),.12,.93);
        handle=at(0,0,box(-31,-36,62,72,11,b,3.7)+box(-42,-41,84,13,6,d,3.1)+box(-42,28,84,13,6,d,3.1)+
          many(7,i=>box(-34,i*7.5-27,68,9,4,i%2?fab:b,2.1))+
          strokeRope("M-31 16L29 -13Q42 -21 39 -6",fab,7,2)+hi("M-34 -36H18",2.4),-21);break;
      case 11:
        lead=strokeRope("M28 32Q85 26 115 130",b,7,2.8)+strokeRope("M28 32Q71 49 115 130",fab,7,2.8)+
          on(.45,leaf(0,0,36,.91,b))+on(.65,leaf(0,0,204,.84,d));
        handle=baseGrip()+leaf(-25,-23,-68,.76,d)+line("M-25 -25L-43 -2M-25 -25L-17 0",ink,3.2)+gem(-39,-1,13,b)+gem(-17,6,14,b)+twinkle(-24,2,5);break;
      case 12:
        lead=strokeRope("M28 32L60 42L59 61L88 69L86 97L111 104L115 130",fab,16,3)+
          on(.13,chevron(1,0,d))+at(75,66,chevron(0,0,b),17)+at(87,85,chevron(0,0,b),92)+at(101,101,chevron(0,0,d),13);
        handle=strokeRope("M-41 0L0 -43L42 0L0 43Z",b,13,3.2)+
          around(0,0,4,()=>at(21,-22,chevron(0,0,light),47));break;
      case 13:
        lead=cord(b,7)+lineUp(3,i=>at(0,0,bow(0,0,.81,col(i+1)),80+i*10),.25,.86);
        handle=textile("M0 -49L44 -13L0 48L-44 -13Z")+p("M0 -49V-13H-44Z",b,2.7)+p("M0 -13H44L0 48Z",d,2.7)+
          line("M-44 -13H44M0 -49V48",ink,3.6)+gem(0,-13,7,gold)+hi("M-28 -17L-8 -34",3.4)+bow(0,44,.72,e);break;
      case 14:
        lead=cord(fab,16)+lineUp(10,i=>at(0,(i%3-1)*3,box(-3,-1.7,6,3.4,1.5,light,0),47*i));
        handle=strokeRope("M-19 18C-69 -36 -23 -45 -8 -15L20 22C48 54 63 -46 18 -31C6 -28 -3 11 -22 23Q-48 38 -37 -10",fab,13,3.2)+
          strokeRope("M-31 -23C-59 0 -11 54 28 19",b,12,3.2)+
          [[-29,-25],[39,3],[26,-31],[-12,-17],[8,5],[-14,26]].map(([x,y],i)=>at(x,y,box(-3,-2,6,4,1,light,0),31*i)).join('');break;
      case 15:
        lead=strokeRope(bend,b,4,1.9,false)+lineUp(7,i=>bubble(0,0,i%2?10:15,col(i%4)),.12,.92);
        handle=grip(33,d,13)+around(0,0,6,i=>bubble(0,-33,11+i%3*2,col(i%4)),18)+bubble(28,-38,6,e);break;
      case 16:
        lead=cord(fab,16)+lineUp(7,i=>at(0,0,box(-4,-9,8,18,2,col(1+i%3),1.9),-18));
        handle=at(0,0,p("M-11 -33L-36 -41L-36 -29L-15 -19L-17 27L-4 33L7 -14L14 -36L5 -45Z",b,3.4)+
          p("M-9 -14L13 -44H28L15 -8L14 24L34 37H-3Z",d,3.2)+
          textile("M-44 -24Q-14 -27 11 -8L33 9L8 24Q-18 11 -44 -24Z")+
          line("M-28 -12L1 7",light,3.8)+at(24,16,around(0,0,3,i=>oval(0,-14,7,16,col(i+1),2.7),-15)+gem(0,0,9,gold)),4);break;
      case 17:
        lead=cord(fab,16)+lineUp(5,i=>box(-4,-12,8,24,3,e,2.5)+
          (i%2?leaf(3,0,30,.86,f)+leaf(3,0,61,.63,b):leaf(-1,3,165,.58,d)),.15,.93);
        handle=grip(36,b,18)+around(0,0,15,i=>at(0,-36,p("M-11 -7Q0 -11 12 -7L2 8Q-8 10 -13 6Z",col(i%3),2.3)+hi("M-3 -4H4",2.1),1))+
          leaf(29,-20,26,.69,f)+leaf(29,-20,87,.69,e);break;
      case 18:
        lead=cord(b,5)+lineUp(3,i=>line("M-18 0H18",ink,3)+oval(0,0,14,8,col(i+2),2.7)+
          p("M0 -8Q17 -6 14 0Q16 8 0 8Z",b,1.9)+hi("M-9 -2L-4 -4",2),.26,.86);
        handle=moon(2,-1,43,gold,-22)+star(22,-19,17,d)+twinkle(4,-8,9,e)+textile("M-42 36Q-55 20 -36 14Q-29 -3 -11 9Q-3 8 1 16Q18 19 12 34Q10 40 -42 36Z",f,3.4)+hi("M-34 17Q-30 11 -23 12",3);break;
      case 19:
        lead=cord(b,13)+lineUp(6,i=>box(-10,-11,22,22,5,col(i),2.8)+p("M-6 -4H7Q3 9 -6 -4Z",light,1.7)+hi("M-6 -7H3",1.8));
        handle=at(0,0,box(-8,12,16,40,7,gold,3.6)+textile("M-30 15V-13Q-29 -46 1 -46Q31 -46 31 -13V15Q31 26 20 26H-19Q-30 26 -30 15Z")+
          p("M-30 -9Q-30 -45 0 -46Q29 -45 31 -12Q24 4 16 -2Q6 -13 1 6Q-6 16 -11 0Q-13 -12 -21 -6Q-29 -1 -30 -9Z",b,3.1)+
          face(0,10,.9)+hi("M-20 -20Q-17 -31 -9 -33",4)+gem(3,-25,6,d,1.8)+twinkle(14,-17,6,e),-32);break;
      case 20:
        lead=cord(b,6)+lineUp(3,i=>at(0,0,tassel(0,17,.61,d)+box(-7,-18,14,7,2,gold,2.6)+box(-7,10,14,7,2,gold,2.6)+
          oval(0,-1,15,15,col(1+i),2.9)+oval(0,-1,8,15,none,1.8,ink,.78)+line("M0 -15V12",ink,1.6,.8)+hi("M-10 -5L-8 -9",2.6),-46),.25,.88);
        handle=strokeRope("M-33 32V-2A33 32 0 0 1 33 -2V32H-33Z",fab,13,3.3)+mirror(box(-44,15,22,9,3,gold,2.6)+tassel(-33,31,.77,b),0)+
          textile("M-43 -18Q-8 -33 0 -48Q8 -33 43 -18Q33 -9 0 -23Q-33 -9 -43 -18Z",e,3.2)+jewel(0,-29,12,d);break;
      case 21:
        lead=strokeRope("M28 34C72 11 85 113 115 130",b,9,2.5)+strokeRope("M28 32C45 60 87 49 91 87Q100 127 115 130",d,10,2.6)+
          strokeRope("M28 32Q82 32 82 88Q83 114 115 130",fab,9,2.6)+
          lineUp(5,i=>twinkle(0,i%2?-19:17,9,i%2?f:e),.16,.88);
        handle=around(0,0,6,i=>strokeRope("M0 -6V-43M0 -21L-13 -31M0 -21L13 -31",col(i%3+1),6,2.4,false)+
          jewel(0,-42,9,f),15)+grip(18,b,5)+p(shape(6,0,0,15,15),e,3)+jewel(0,0,12,d);break;
      case 22:
        lead=strokeRope("M28 32Q57 23 61 42T91 65T102 99T115 130",d,8,2.6)+
          strokeRope("M28 32Q50 39 62 65T83 99T115 130",e,9,2.5)+
          strokeRope("M28 32C45 73 74 24 78 81S124 100 115 130",fab,9,2.7);
        handle=many(5,i=>at(-31+15*i,0,strokeRope(`M0 0Q12 18 0 30Q-8 37 1 ${i%2?50:41}`,col(i+1),7,2.6)))+
          textile("M-44 4C-46 -62 45 -63 43 4Q30 20 23 4Q11 21 0 4Q-13 21 -23 4Q-34 18 -44 4Z")+
          face(0,-9,1.2)+hi("M-31 -17Q-26 -29 -14 -32",5)+dot(8,-32,5,d,0)+dot(20,-23,3,e,0)+dot(-12,-24,2.7,f,0);break;
      case 23:
        lead=cord(fab,8)+lineUp(5,i=>mirror(leaf(0,0,42,.88,col(i+1)),0),.24,.94);
        handle=grip(34,b,11)+petal(-17,-30,-65,.61,e)+petal(-13,-30,-22,.56,f)+petal(-11,-29,17,.58,b)+
          petal(9,7,167,1,f)+petal(14,6,139,1,b)+textile("M-31 -9C-50 -44 3 -52 16 -26Q26 -20 32 18Q21 44 -10 17Q-21 8 -18 -11Z")+
          p("M-8 -1Q13 -24 34 20Q-6 27 -8 -1Z",d,3.2)+line("M5 4L16 14M14 3L22 11",shade,2.5)+
          dot(-14,-18,11,light,2.7)+eye(-14,-18,5.3)+p("M-25 -19Q-49 -26 -43 2L-20 -9Z",gold,3.3);break;
      case 24:
        lead=strokeRope("M28 32Q54 18 75 63T91 100T115 130",b,9,2.6)+
          strokeRope("M28 32C41 68 83 30 85 82Q88 110 115 130",fab,9,2.7)+
          on(.34,at(0,0,gem(0,0,11,d)+oval(0,0,19,5,none,2.8,ink)+line("M-17 3Q0 9 17 3",gold,2.1),-50))+
          on(.73,star(0,0,14,f))+lineUp(4,i=>twinkle(0,i%2?-18:16,8,e),.22,.97);
        handle=strokeRope("M-24 -28C37 -72 73 21 6 38C-46 49 -49 -33 -3 -22C37 -14 15 20 -6 11",b,10,3)+
          around(0,0,10,i=>jewel(0,-37,12,col(i%5)),13)+star(-2,0,19,f,-15)+twinkle(26,18,7,light);break;
    }
    const clasp=at(20,32,strokeRope("M10 0Q-5 15 -10 3Q-14 -8 0 -9L10 -3",gold,5.2,2.4,false)+
      line("M-4 7L9 0",ink,4)+line("M-4 7L9 0",light,1.8)+box(7,-8,9,16,3,gold,2.6)+hi("M10 -4H12",2.1),8);
    const trim=[
      on(.125,box(-10,-8,22,16,5,b,2.4)+box(-7,-4,15,8,3,tile,0)+dot(7,0,2,gold,1.2)),
      at(115,130,box(-14,-9,28,18,8,b,3)+line("M-6 -6V6M1 -6V6M8 -6V6",shade,2.3)+hi("M-9 -3H3",2.4),-40),
      line("M116 130Q91 124 87 144",ink,5)+line("M116 130Q91 124 87 144",gold,2.4)+tassel(87,154,.99,b)+bow(89,145,.63,d),
      on(.17,many(3,i=>at(i*6-5,0,p("M-8 -9L0 0L-8 9H0L8 0L0 -9Z",i%2?b:d,1.9)))),
      line("M114 130L91 146",ink,6)+line("M114 130L91 146",gold,3)+dot(91,146,9,none,6)+dot(91,146,9,none,2.6,gold)+star(91,164,13,d,12)
    ][v-1];
    return lead+at(141,157,handle,0,n===14?.92:1)+trim+clasp;
  }
};


const palettes=[["#FBE9C5","#C58D57","#FFF9EE"],["#80CDB0","#214F43","#E9F8D9"],["#9F2D52","#F57D83","#FEEACC"],["#244F89","#F7FAF8","#E54C3C"],["#FF9532","#176750","#FFD881"],["#986147","#F0D5B3"],["#A9C3D2","#45677E"],["#AD99D1","#61467C"],["#393442","#9D9BA4"],["#FFA78F","#B34048"],["#3C8794","#F8EACE","#E4B75B"],["#774637","#D9B68D","#1D6053"],["#B1A0E9","#F0DBFC","#564296"],["#E46351","#FFE8D6","#5C9780"],["#154954","#7DC79F","#F9C1C0"],["#20254D","#FA658D","#F8B365","#92D1EB"],["#134C61","#48C0AE","#87B451","#E8BB65"],["#C53B49","#F07443","#FFCB55","#55265B"],["#32385D","#DB885A","#FFDD83","#F5B4AE"],["#652D76","#CF5493","#60C3B4","#FABB58"],["#BF285B","#24A9BB","#FFD56E","#614AA4","#FDE4BF"],["#065877","#1CBCAF","#FF7781","#F6CD6A","#E8F8E8"],["#35547E","#7CBCE4","#E6F7FB","#9877C2","#E2B66D"],["#172F44","#C34134","#FFAD3B","#FFE691","#48AF89"],["#F3386A","#834DEA","#35BFE2","#8DDB62","#FDD356"],["#21194C","#5238CA","#D75FB3","#6EBFEA","#FDD459","#F7EFFF"],["#0E2446","#32B6C6","#69E7A3","#A1E7EF","#8C68EB","#F6ABDE"],["#832651","#E54D38","#F9A534","#FEE07E","#35C8A4","#194264"],["#2C4785","#17B9B6","#94D95D","#FFE061","#FF794D","#DC3C87"],["#30235B","#5C5DDC","#38CDD4","#77F3BD","#FBD177","#FB8C9C"]]
const dims={clothes:[240,220],costumes:[240,220],hats:[200,140],glasses:[260,110],jewelry:[140,140],collars:[240,84],leashes:[200,220],backs:[200,200],toys:[200,200]}
const mix=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('')
function palette(p){
 const [a,b]=p, light='#fff6dd',ink='#37233f',gold='#ffc756',d=p[2]||mix(b,light,.55)
 return {a,b,d,e:p[3]||mix(a,light,.58),f:p[4]||mix(b,ink,.35),ink,light,gold,shade:mix(a,ink,.35)}
}
function motif(k,c){
 const {a,b,d,e,f,light:L,ink:I,gold:G}=c
 const P=(path,color='none',line='',w=1.7)=>'<path d="'+path+'" fill="'+color+'"'+(line?' stroke="'+line+'" stroke-width="'+w+'"':'')+'/>'
 const C=(x,y,r,color)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>'
 const R=(x,y,w,h,col,rad=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rad+'" fill="'+col+'"/>'
 const O=(x,y,rx,ry,r,col)=>'<ellipse transform="translate('+x+' '+y+') rotate('+r+')" rx="'+rx+'" ry="'+ry+'" fill="'+col+'"/>'
 const star=(x,y,s,col)=>'<g transform="translate('+x+' '+y+') scale('+s+')">'+P('M0 -7 Q1 -1 6 0Q1 1 0 7Q-1 1 -6 0Q-1 -1 0 -7Z',col)+'</g>'
 const radial=(x,y,t,n)=>Array.from({length:n},(_,i)=>'<g transform="translate('+x+' '+y+') rotate('+(360*i/n)+')">'+t+'</g>').join('')
 const motifs=[
  P('M-4 28L28 -4 M4 36L36 4M-4 4L28 36M4 -4L36 28','none',b,2.7)+P('M1 29L29 1M2 5L26 29','none',d,1.2),
  O(9,11,3.9,8,-42,b)+O(20,9,3.5,7,38,d)+P('M14 20L15 15','none',b,2)+C(26,25,2,d),
  C(9,16,6,b)+C(19,19,6,d)+O(17,9,5,2.8,-25,L)+C(7,14,1.6,L)+C(20,16,1.4,L),
  R(0,3,32,5,b)+R(0,25,32,2,b)+C(16,13,3,d)+P('M16 14V23M9 18Q16 27 23 18M12 16H20','none',d,2),
  C(11,13,9,L)+C(11,13,7,d)+radial(11,13,P('M0 0V-7','none',a,1.4),6)+O(22,22,3,6,48,b),
  P('M0 8H32M0 24H32','none',b,2)+P('M0 10H32M0 26H32','none',L,.9),
  P('M10 3Q-1 16 10 16Q20 16 10 3Z',b)+P('M23 18Q14 29 23 29Q31 29 23 18Z',L)+C(8,12,1.5,L),
  P('M9 29Q12 17 22 4','none',b,1.8)+[0,1,2].map(i=>O(11+3*i,16-5*i,2,3.8,-25,b)+O(16+3*i,19-5*i,2,3.8,66,d)).join(''),
  P('M-5 5L5 -5M-5 37L37 -5M27 37L37 27','none',b,6)+P('M-2 29L29 -2','none',L,1.2),
  C(13,17,7,b)+C(19,16,7,d)+O(20,7,5,2.3,-34,b)+C(10,15,1.5,L),
  O(14,19,7,5,-18,b)+C(6,13,2.4,b)+C(11,9,2.5,b)+C(17,8,2.5,b)+C(22,12,2.4,b)+C(27,26,2,d),
  R(2,7,6,19,d,1)+R(9,4,6,22,b,1)+R(16,9,6,17,L,1)+P('M22 7L27 25','none',b,4)+R(3,11,4,2,L)+R(10,21,4,2,L),
  P('M-2 13Q5 8 9 12Q11 3 18 5Q23 5 23 11Q29 9 34 13','none',b,3)+P('M0 25Q4 16 11 24Q14 20 19 24H32','none',d,2),
  R(3,0,7,32,b)+R(0,4,32,7,b)+C(14,22,4,d)+C(23,23,4,d)+P('M14 19L20 11L23 19','none',I,1.5),
  O(14,19,12,4,0,b)+radial(14,14,O(0,-3,2.6,5,0,d),6)+C(14,14,2,L)+O(25,28,5,1.5,0,b),
  P('M8 0V7M23 0V14','none',L,1)+R(2,7,12,14,b,5)+R(18,14,10,13,d,4)+P('M4 10H12M4 17H12M20 18H26M20 23H26','none',L,1.3),
  P('M14 30Q-5 4 14 3Q33 4 14 30Z',b)+O(14,13,6,8,0,e)+C(14,12,4,a)+C(15,11,1.5,L),
  C(16,12,9,d)+P('M0 17L8 10L17 18V22L23 15L32 20V32H0Z',e)+R(6,19,4,5,L)+R(22,23,3,4,d),
  R(4,6,8,10,d,1)+R(18,3,8,11,e,1)+R(16,20,8,10,b,1)+P('M8 5V16M3 11H12M22 3V14M17 8H26','none',a,1),
  P('M16 1L30 16L16 31L2 16Z',b,I,1.6)+P('M16 6L24 16L16 26L8 16Z',d,I,1.4)+C(16,16,3,e),
  P('M-2 8Q16 17 34 8','none',L)+P('M2 10L10 12L5 23Z',d)+P('M11 12H21L16 24Z',b)+P('M22 12L30 10L27 21Z',e),
  P('M11 30Q16 18 11 7M13 20Q24 19 24 10M12 14L6 12L4 7','none',d,4)+C(19,5,2.2,L)+C(26,24,3,b),
  radial(16,16,P('M0 0V-13M-3 -10L0 -7L3 -10','none',b,1.8),6)+C(16,16,3,d),
  P('M6 32Q4 19 11 10M19 32Q26 26 25 14','none',f,2)+C(11,10,4,d)+C(25,14,2.7,e)+C(16,21,1.8,L),
  O(11,11,6,9,-40,d)+O(23,22,6,9,32,f)+C(8,9,2,L)+C(24,19,1.8,L),
  P('M4 21Q8 5 20 9T18 22Q7 21 14 14','none',b,3)+star(24,9,1,e)+star(9,26,.8,L)+C(15,14,2,f),
  P('M-2 18Q6 20 12 10T34 5','none',d,4)+P('M-2 25Q5 27 19 14Q26 8 34 12','none',b,4)+star(24,23,1,L),
  P('M0 3Q8 22 16 3Q24 22 32 3M-8 19Q0 38 8 19Q16 38 24 19Q32 38 40 19','none',d,2.6)+star(16,16,.8,e),
  O(15,16,5.5,13,32,b)+O(15,13,4,6,32,f)+C(16,11,2,L)+P('M6 29L16 12','none',d,1.5)+star(26,22,.7,e),
  P('M-4 17Q7 7 16 17T36 17','none',d,4)+P('M-4 23Q7 13 16 23T36 23','none',e,2)+star(13,7,.85,f)+C(24,28,1.4,L)
 ]
 return motifs[(k-1)%30]
}

function draw(item,fn){
 const {id,section:s}=item,[w,h]=dims[s],n=Number(id.split('_')[1]),v=Number(id.split('_')[2])||1
 const c=palette(item.art.palette),k=s==='toys'?n:Math.floor((n-1)/4)*5+v
 const body=fn(s,n,v,c)
 if(!body||/undefined|NaN|<script|<image|<text|Infinity|href\s*=|<foreignObject/i.test(body))throw Error(id+' invalid SVG')
 const defs='<defs><linearGradient id="fabric" x1="0" x2=".32" y1="0" y2="1"><stop stop-color="'+mix(c.a,c.light,.30)+'"/><stop offset=".44" stop-color="'+c.a+'"/><stop offset="1" stop-color="'+c.shade+'"/></linearGradient><pattern id="pattern" patternUnits="userSpaceOnUse" width="32" height="32"><g opacity=".84" stroke-linecap="round" stroke-linejoin="round">'+motif(k,c)+'</g></pattern></defs>'
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+defs+'<g fill="url(#fabric)" stroke="'+c.ink+'" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">'+body+'</g></svg>'
 return svg
}

const slots={hats:'head',glasses:'face',collars:'neck',jewelry:'chest',costumes:'body',clothes:'body',leashes:'leash',backs:'back'}
const covers={head:[1,2,7,8,10,12,15,17,18,19,24],back:[1,4,9,10,11,12,13,14,16,17,18,19,20,21,22,23,24],face:[20]}
const methods={hats:wear,clothes:wear,costumes:wear,glasses:extras,backs:extras,jewelry:jewels,leashes:jewels,collars:jewels}
export function v2Key(id,slot){
 if(typeof id!=='string')return null
 const m=/^([a-z]+)_(0[1-9]|1[0-9]|2[0-4])_0([1-5])$/.exec(id)
 if(!m||!Object.hasOwn(slots,m[1])||slot&&slots[m[1]]!==slot)return null
 return {section:m[1],n:+m[2],v:+m[3]}
}
export function visibleGear(eq={}){
 const visible={...eq},body=v2Key(eq.body,'body')
 const suit=atelierItem(eq.body);if(suit)for(const s of suit.covers)delete visible[s]
 if(body?.section==='costumes')for(const [slot,list] of Object.entries(covers))if(list.includes(body.n))delete visible[slot]
 return visible
}
export function isDressed(eq={}){
 if(atelierItem(eq.body))return true
 return Object.keys(eq).some(slot=>v2Key(eq[slot],slot)||packGear(eq[slot],slot))
}
const cache=new Map()
export function thumbnail(id){
 const key=v2Key(id)
 if(!key)return ''
 const {section,n,v}=key
 return draw({id,section,art:{palette:palettes[5*Math.floor((n-1)/4)+v-1]}},methods[section])
}
export function piece(eq,slot,look={},p={}){
 const suit=atelierItem(eq.body);if(suit)return atelierPart(suit,slot,look,p)
 const id=eq[slot],spec=v2Key(id,slot),drawn=packGear(id,slot)
 if(drawn)return packImage(drawn,packPlace(slot,look,p))
 if(!spec)return ''
 const {section,n,v}=spec
 if(!cache.has(id)){
  const row={id,section,art:{palette:palettes[5*Math.floor((n-1)/4)+v-1]}}
  const svg=draw(row,(s,i,j,c)=>methods[section](s,i,j,{...c,live:true}))
  const inside=svg.slice(svg.indexOf('>')+1,svg.lastIndexOf('</svg>'))
   .replace(/\s+>/g,'>')
   .replace(/id="([^"]+)"/g,'id="@wd-'+slot+'-$1"')
   .replace(/url\(#([^)]+)\)/g,'url(#@wd-'+slot+'-$1)')
  if(cache.size>=48)cache.delete(cache.keys().next().value)
  cache.set(id,inside)
 }
 const {size,y:hatY}=hatFit(look,p)
 // Glasses follow the eyes: a kitten's big eyes get slightly bigger frames (p.eyes, the eye size of her age).
 const lens=Math.sqrt(p.eyes||1)
 const tr={
   head:'translate(0 '+hatY+') scale('+size+') translate(-100 -124)',
   face:lens===1?'translate(0 5) scale(.79310345 1.02) translate(-130 -55)':'translate(0 5) scale('+(.79310345*lens).toFixed(5)+' '+(1.02*lens).toFixed(5)+') translate(-130 -55)',
   neck:'translate(0 78) scale(.445 .42) translate(-120 -36)',
   chest:'translate(0 85) scale(.34) translate(-70 -10)',
   body:'translate(0 -108) scale(.706 .48) translate(-120 -24)',
   back:'translate(-46 -71) scale(.595 .53) translate(-152 -100)',
   leash:'translate(51 -61) scale(.494 .39) translate(-14 -32)'
 }[slot]
 const liner=slot==='body'?panels(spec):''
 return '<g pointer-events="none" data-wear="'+id+'" transform="'+tr+'">'+liner+cache.get(id)+'</g>'
}
// A pack draws on an adult with plain ears. Hats and glasses then follow the head of this cat, like V3 ones.
const PACK_HAT_Y=-75,PACK_EARS=.55
function packPlace(slot,look,p){
 if(slot==='head'){
  const {size,y}=hatFit(look,p)
  return size===PACK_EARS&&y===PACK_HAT_Y?'':'translate(0 '+y+') scale('+(size/PACK_EARS).toFixed(4)+') translate(0 '+-PACK_HAT_Y+')'
 }
 const lens=Math.sqrt(p.eyes||1)
 return slot==='face'&&lens!==1?'translate(0 5) scale('+lens.toFixed(4)+') translate(0 -5)':''
}
export function frontGear(eq,part='all'){
 const strap=(key,shape,x,y)=>{
  const spec=v2Key(eq[key],key)
  if(!spec)return ''
  const [a,b]=palettes[5*Math.floor((spec.n-1)/4)+spec.v-1]
  return '<g pointer-events="none" fill="none" stroke-linecap="round"><path d="'+shape+'" stroke="#382540" stroke-width="10"/><path d="'+shape+'" stroke="'+a+'" stroke-width="6"/><path d="'+shape+'" stroke="'+b+'" stroke-width="2" stroke-dasharray="2 5"/><circle cx="'+x+'" cy="'+y+'" r="6" fill="#ffda78" stroke="#382540" stroke-width="2.4"/><circle cx="'+x+'" cy="'+y+'" r="2.8" fill="#523953"/></g>'
 }
 const pack=strap('back','M-30 -113Q-38 -78 -63 -64L-78 -59',-60,-66)
 const hook=strap('leash','M31 -114Q39 -79 51 -61L69 -48',51,-61)
 // 'suit' and 'pack' are the two halves of 'coat': a shirt, then the bag's strap, so a bag can go between them.
 const suit='<g data-part="wdBody">'+piece(eq,'body')+'</g>',strapPart='<g data-part="wdPack">'+pack+'</g>'
 const leash='<g data-part="wdLeash">'+hook+piece(eq,'leash')+'</g>'
 return {suit,pack:strapPart,coat:suit+strapPart,hook:leash}[part]??suit+strapPart+leash
}
// A young cat's head is big for her body; her hat is a little smaller than that head, so a kitten's hat is a
// kitten's hat. `head` is the rig's head size of her age (cat-live.js), an adult's .97 is the measure.
export const hatSize=head=>Math.min(1,(.97/head)**.8)
// Where a hat sits on the head and how big it is, in head units: it fits the ears, times p.hat (hatSize).
export function hatFit(look={},p={}){
 const ears=p.bare?.49:look.ears==='fold'?.6:look.ears==='big'?.515:look.ears==='lynx'?.53:.55
 return {size:ears*(p.hat||1),y:p.bare?-71:look.ears==='fold'?-73:-75}
}
// Dressed, she keeps the size of her age and breed, so her things grow with her. Only when a hat would
// rise past the top of the picture (catSVG's viewBox, 340 above the paws) or a bag or leash past its
// sides (200) is she drawn smaller, just enough to keep it in.
export const GEAR_FRAME={top:336,side:198}
export function gearScale(cat){
 // An atelier set (atelier.js) has its own tallest point per design: the hat and the train stay inside the picture.
 if(cat.cut?.atelier){
  const top=[0,164,147,167,153,181,168,170,181,161,185,173,157][cat.cut.atelier.index]
  return Math.min(cat.scale,.9,330/((85+top)*cat.head+95*cat.height+21))
 }
 if(!cat.wardrobe)return cat.scale
 const {equipped:eq,head,height,width}=cat
 let fit=cat.scale
 const packHat=packGear(eq.head,'head')
 if(packHat||v2Key(eq.head,'head')){
  const {size,y}=hatFit(cat.l,{...cat.p,hat:hatSize(head)})
  const tall=packHat?(PACK_HAT_Y-packHat.game.box[1])/PACK_EARS:124 // how far the art rises over the crown
  fit=Math.min(fit,GEAR_FRAME.top/(85*head+95*height+head*(tall*size-y)))
 }
 const reach=(slot,v3)=>{ // how far the thing sticks out to a side
  const x=packGear(eq[slot],slot)
  return x?Math.max(-x.game.box[0],x.game.box[0]+x.game.box[2]):v2Key(eq[slot],slot)?v3:0
 }
 const side=Math.max(reach('back',136)*Math.min(width,1.235),reach('leash',143)*Math.min(width,1.22))
 if(side)fit=Math.min(fit,GEAR_FRAME.side/side)
 const bag=packGear(eq.back,'back')
 if(bag&&bag.game.box[1]<0)fit=Math.min(fit,GEAR_FRAME.top/(-bag.game.box[1]*height*1.08))
 return fit
}

// The shirt is assembled in the live rig only. Product thumbnail art remains unchanged.
// V3: both sleeves are continuous from the fitted chest to the moving cuffs.
export function tailoring(id,width) {
 const item=atelierItem(id);if(item)return atelierCut(item,width)
 const size=Math.max(.91,Math.min(1.22,1+(width-1)*.56))
 const drawn=packGear(id,'body'),sleeves=drawn?.game.sleeves
 if(sleeves){ // a pack's shirt is a picture; its sleeves are sewn here, in its two colours
  const {color,trim}=sleeves,light=mix(color,'#fff6e4',.72)
  return {n:0,v:0,id,cloth:drawn.cloth,shell:false,sweater:false,sailor:false,flare:false,sleeveBase:color,r:17.9*size,size,
   col:{a:color,b:trim,d:trim,e:trim,light,gold:trim,shade:mix(color,'#2b1a33',.4),ink:mix(color,'#2b1a33',.72)}}
 }
 const spec=v2Key(id,'body')
 if(!spec)return null
 const {section,n,v}=spec
 const col=palette(palettes[5*Math.floor((n-1)/4)+v-1])
 const sweater=section==='clothes'&&[2,8,11,12,14,16,18,20].includes(n)
 const sailor=section==='clothes'&&n===4
 const shell=section==='costumes'
 const sleeveBase=!shell&&(n===3||n===10)?col.d:shell&&n===23?col.b:col.a
 const r=(sweater?18.8:shell?17.5:17.9)*size
 const flare=(n===19||n===22)&&!shell
 return {n,v,id,shell,sweater,sailor,flare,col,sleeveBase,r,size}
}

function panels(spec){
 const {n,section,v}=spec
 const {a,b,d,shade,ink}=palette(palettes[5*Math.floor((n-1)/4)+v-1])
 const fill=section==='clothes'&&(n===3||n===10)?d:section==='costumes'&&n===23?b:'url(#@wd-body-fabric)'
 const shape='M65 -26Q42 -1 30 76C5 112 5 165 25 187Q37 203 63 207Q120 219 177 207Q203 203 215 187C235 165 235 112 210 76Q198 -1 175 -26Z'
 const seam='M18 160Q31 191 71 194Q120 202 169 194Q209 191 222 160'
 return '<g stroke-linecap="round" stroke-linejoin="round"><path d="'+shape+'" fill="'+fill+'" stroke="'+ink+'" stroke-width="4"/>'+
   '<path d="'+shape+'" fill="url(#@wd-body-pattern)" opacity=".26"/>'+
   '<path d="M18 116Q18 198 107 201Q222 204 222 116Q238 202 174 205Q120 216 65 205Q1 197 18 116" fill="'+ink+'" opacity=".31"/>'+
   '<path d="'+seam+'" fill="none" stroke="'+b+'" stroke-width="4"/>'+
   '<path d="'+seam+'" fill="none" stroke="#fffaef" stroke-dasharray="4 6" stroke-width="1.7" opacity=".76"/></g>'
}

function detail(pat,side) {
 if(pat.atelier)return atelierMotif(pat.atelier,side)
 const {n,v,shell,sweater,sailor,col}=pat
 const {ink,b,d,light,gold,a,e}=col
 if(sailor && side===1) return '<path d="M0 -5V10M-8 3Q0 15 8 3M-5 -1H5" stroke="'+light+'" stroke-width="2.4" fill="none"/><circle cy="-7" r="3" fill="'+a+'" stroke="'+light+'" stroke-width="2"/><path fill="'+light+'" d="M-11 0L-5 2L-10 6ZM11 0L5 2L10 6Z"/>'
 if(n===2&&!shell) return '<g stroke="'+ink+'" stroke-width="1.2">'+[-9,0,9].map(y=>'<path transform="translate(0 '+y+')" d="M0 7Q-11 3 -7 -5Q1 -5 0 7Q10 4 7 -5Q0 -4 0 7Z" fill="'+a+'"/><path d="M-5 '+(y-2)+'l3 5" stroke="'+light+'" opacity=".55"/>').join('')+'</g>'
 if(n===12&&!shell)return '<path d="M0 -13L10 0L0 13L-10 0Z" fill="'+b+'" stroke="'+ink+'" stroke-width="1.6"/><path d="M-9 -12L9 12M9 -12L-9 12" stroke="'+light+'" stroke-width="1.4" stroke-dasharray="3 3"/>'
 if(shell&&n===21)return '<g stroke="'+ink+'" stroke-width="1.6">'+[0,1,2].map(i=>'<path transform="translate(0 '+(i*7-6)+')" d="M-15 -3Q-10 -6 15 -9Q9 7 -14 5Z" fill="'+[b,d,e][i]+'"/><path d="M-10 '+(i*7-7)+'l12 -2" stroke="'+light+'" opacity=".61"/>').join('')+'</g>'
 if(shell&&[3,6,13,16,22,23,24].includes(n))return '<path d="M0 -12L4 -4L11 0L4 4L0 12L-4 4L-11 0L-4 -4Z" stroke="'+ink+'" stroke-width="1.5" fill="'+gold+'"/><circle r="3" fill="'+light+'"/>'
 if(!shell&&[7,11,14,17,20].includes(n))return '<path d="M-15 -7Q0 1 15 -7M-15 1Q0 9 15 1" fill="none" stroke="'+b+'" stroke-width="3.2"/>'
 return '<path d="M-11 1Q0 6 11 0" fill="none" stroke="'+ink+'" opacity=".22" stroke-width="2.7"/>'
}
export function sleeve(pat,side,cuffOnly=false){
 const {r,id,n,v,shell,sweater,sailor,flare,col,sleeveBase:base}=pat
 const {ink,b,d,light,gold}=col
 const ns='@wd-arm'+side
 const edge=shell?gold:sailor?light:b
 const stripe=shell?d:sailor?d:base
 const gradient='<linearGradient id="'+ns+'-silk" gradientUnits="userSpaceOnUse" x1="'+(r*1.15)+'" y1="0" x2="'+(-r*1.15)+'" y2="-41">'+
  '<stop stop-color="'+mix(base,ink,.35)+'"/><stop offset=".42" stop-color="'+base+'"/><stop offset="1" stop-color="'+mix(base,light,.29)+'"/></linearGradient>'
 const motifId=pat.cloth?ns+'-cloth':'@wd-body-pattern'
 const cloth=pat.cloth?'<pattern id="'+motifId+'" patternUnits="userSpaceOnUse" width="112" height="112"><image href="'+pat.cloth+'" width="112" height="112"/></pattern>':''
 const weave=pat.cloth?.86:sweater?.31:.22
 const band='M-19 -5 Q0 2 19 -5 Q22 -1 19 6 Q1 13 -19 6 Q-22 2 -19 -5Z'
 const ridges=Array.from({length:8},(_,k)=>{
   const x=4.6*(k-3.5),y=+(1.4-.009*x*x).toFixed(2)
   return '<path d="M'+x+' '+y+'v5" stroke="'+ink+'" opacity=".54" stroke-width="1.3"/>'
 }).join('')
 const stripeLine='<path d="M-17 -.5Q0 5 17 -.5" fill="none" stroke="'+stripe+'" stroke-width="2.8"/>'
 const embroidery=sailor?
   '<path d="M-16 -10Q0 -4 16 -10" stroke="'+light+'" stroke-width="2.6"/>':
   shell?'<path d="M-15 -11Q0 -4 15 -11" stroke="'+d+'" stroke-width="2.3"/><path d="M0 -14L5 -9L0 -4L-5 -9Z" fill="'+gold+'" stroke="'+ink+'" stroke-width="1.7"/>':
   n===12?'<path d="M-16 -10Q0 -3 16 -10" fill="none" stroke="'+d+'" stroke-width="2"/>':
   v===2||v===5?'<path d="M-15 -10Q0 -4 15 -10" stroke="'+d+'" stroke-width="2.8" stroke-dasharray="2 4"/>':''
 const ribbed=sweater||(!shell&&[7,9,13,17].includes(n))
 const clip='<clipPath id="'+ns+'-hem"><path d="'+band+'"/></clipPath>'
 // The shoulder cap stays sewn behind the chin. Only the fabric nearest the
 // cuff enters the paw's foreground group when the cat raises its hand.
 if(cuffOnly==='shoulder')return '<g data-upper="'+id+'" data-part="wdShoulder'+side+'" transform="scale('+side+' 1)" pointer-events="none" stroke-linecap="round" stroke-linejoin="round">'+
  '<defs>'+gradient+clip+cloth+'<pattern id="'+ns+'-repeat" data-part="wdGrain'+side+'" href="#'+motifId+'"/></defs>'+
  '<g fill="none"><path data-part="wdTube'+side+'" stroke="#321e35" stroke-width="'+(r*2+4.8)+'"/>'+
  '<path data-part="wdFabric'+side+'" stroke="url(#'+ns+'-silk)" stroke-width="'+(r*2)+'"/>'+
  '<path data-part="wdWeave'+side+'" stroke="url(#'+ns+'-repeat)" stroke-width="'+(r*2-.5)+'" opacity="'+weave+'"/>'+
  '<path data-part="wdFold'+side+'" stroke="'+ink+'" opacity=".22" stroke-width="'+(r*.32)+'"/>'+
  '<path data-part="wdLight'+side+'" stroke="'+light+'" opacity=".44" stroke-width="2.5"/>'+
  '</g><g data-part="wdPatch'+side+'">'+detail(pat,side)+'</g></g>'
 if(!cuffOnly)return '<g pointer-events="none" data-sleeve="'+id+'" data-side="'+side+'" data-part="wdSleeve'+side+'" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
  '<path data-part="wdFore'+side+'" stroke="url(#'+ns+'-silk)" stroke-width="'+(r*1.82)+'"/>'+
  '<path data-part="wdRib'+side+'" stroke="url(#'+ns+'-repeat)" stroke-width="'+(r*1.80)+'" opacity="'+weave+'"/>'+
  '<path data-part="wdCrease'+side+'" stroke="'+ink+'" stroke-width="2.6" opacity=".24"/></g>'
 return '<g pointer-events="none" data-cuff="'+id+'" data-part="wdBand'+side+'"><g data-part="wdCuff'+side+'" fill="none">'+
  '<path d="M-17 -8Q0 -2 17 -8L17 -3Q0 7 -17 -3Z" fill="'+ink+'" opacity=".26"/>'+
  embroidery+
  '<path d="'+band+'" stroke="'+ink+'" stroke-width="2.4" fill="'+edge+'"/>'+
  (pat.atelier?atelierTrim(pat.atelier):ribbed?ridges:stripeLine)+
  '<g clip-path="url(#'+ns+'-hem)"><path d="M-21 -10L-13 -9L-12 14H-21ZM19 -11L11 -10L13 14H22Z" fill="'+ink+'" opacity=".18"/></g>'+
  '<path d="M-11 -1l6 1" stroke="'+light+'" stroke-width="2.4" opacity=".72"/>'+
  '</g></g>'
}

// All points are in mirrored actor coordinates. Use the exact transform of the
// shirt for the top stitch, and the native transformed paw ellipse at the wrist.
export function stitchSleeve(cut,side,limb,torso,set){
 const {x,y,angle,sx,sy,px,py,lift,ask,bat,reach}=limb
 const {dx,dy,width,scale,turn,low,sleep}=torso
 const round=t=>Math.round(100*t)/100
 const point=(a,b)=>round(a)+' '+round(b)
 const rad=Math.PI/180
 const st=Math.sin(angle*rad),ct=Math.cos(angle*rad)
 const ax=side*(x+12.5*sy*py*st),ay=y-12.5*sy*py*ct
 const r=cut.r,tilt=turn*rad
 const shX=side*dx+45.5*width*Math.cos(tilt)+side*81*scale*Math.sin(tilt)
 const shY=dy+side*45.5*width*Math.sin(tilt)-81*scale*Math.cos(tilt)
 // Blend angles through a bent elbow, avoiding a flip when wrist and shoulder coincide.
 const rest=Math.atan2(19.5*width,Math.max(24,49*scale-12.5))/rad
 const raised=lift*105+ask*53
 const theta=(rest*(1-lift-bat-low)+raised+low*(36+18*side)+sleep*8-bat*(61-19*reach))*rad
 const dirX=-Math.sin(theta),dirY=Math.cos(theta)
 const nx=side*dirX*ct+dirY*st,ny=dirY*ct-side*dirX*st
 const pawRadius=Math.hypot(20.5*sx*px*nx,14.1*sy*py*ny)
 const cuffX=ax-dirX*(pawRadius+1.8),cuffY=ay-dirY*(pawRadius+1.8)
 // Follow the real height of the wrist (including bob), so the chest, patch,
 // texture and elbow do not freeze during the held pose or the batting cycle.
 const bend=4*lift*(1-lift)
 const easeX=side*dx*.52+43.5*width+18*lift+7*bend-17*side*sleep
 const easeY=-49*scale+7*lift+6*bend-1.5*low
 const follow=.26*lift+.14*bend
 const ex=((1-follow)*easeX+follow*(cuffX-dirX*19))*(1-bat)+bat*(ax-31-reach*4)
 const ey=((1-follow)*easeY+follow*(cuffY-dirY*23))*(1-bat)+bat*(ay-17-20*reach)
 const turnArm=Math.atan2(shX-ex,ey-shY)/rad
 const attr=(name,key,value)=>set(name+side,key,value)
 const tr=(name,value)=>attr(name,'transform',value)
 const path=(name,value)=>attr(name,'d',value)
 const inv='scale('+1/sx+' '+1/sy+') rotate('+(-angle)+') translate('+point(-x,-y)+') scale('+side+' 1)'
 tr('wdSleeve',inv)
 tr('wdBand',inv)
 const patch=round(cut.size*(1-.32*low-.17*lift))
 tr('wdPatch','translate('+point(.43*shX+.57*ex,.43*shY+.57*ey)+') rotate('+round(turnArm)+') scale('+patch+')')
 attr('wdGrain','patternTransform','translate('+point(shX-45,shY+81)+') rotate('+round(turnArm*.55)+' 45 -81) scale(.65 .54)')
 const pad=round((.82*r+3.4*px*sx)/19.5)
 tr('wdCuff','translate('+point(cuffX,cuffY)+') rotate('+round(theta/rad)+') scale('+pad+' '+round(1-.26*low)+')')
 const endX=cuffX+dirX*2.5,endY=cuffY+dirY*2.5
 const midX=ex+(shX-ex)*.34,midY=ey+(shY-ey)*.34
 const softX=.73*endX+.27*ex-dirX*4.6,softY=.73*endY+.27*ey-dirY*4.6
 const elbowX=ex+3+lift*4,elbowY=ey+1.5+lift*4
 const tip=' L'+point(endX,endY)
 const d='M'+point(shX,shY)+' Q'+point(shX+3.5+lift*5,(midY+shY)*.5)+' '+point(midX,midY)+
   ' Q'+point(elbowX,elbowY)+' '+point(softX,softY)+tip
 // Paint actual paths in the mounted SVG. No dependency on the browser
 // refreshing <use> clones of a changing path inside <defs>.
 for(const key of ['wdTube','wdFabric','wdWeave'])path(key,d)
 path('wdFold','M'+point(shX-r*.63,shY+3)+' Q'+point(ex-r*.68,ey+4)+' '+point(softX-r*.49,softY-3))
 path('wdLight','M'+point(shX+r*.45,shY-r*.45)+' Q'+point(shX+r*.84,shY-2)+' '+point(shX+r*.69,shY+r*.31))
 // De Casteljau at 0.65: the foreground segment lies on the same curve.
 const k=.65, u=1-k
 const qx=u*elbowX+k*softX,qy=u*elbowY+k*softY
 const startX=u*(u*midX+k*elbowX)+k*qx,startY=u*(u*midY+k*elbowY)+k*qy
 const fore='M'+point(startX,startY)+' Q'+point(qx,qy)+' '+point(softX,softY)+tip
 path('wdFore',fore)
 path('wdRib',fore)
 const crease=(a,b)=>point(cuffX+a*dirY-b*dirX,cuffY-a*dirX-b*dirY)
 path('wdCrease','M'+crease(-r*.68,15)+' Q'+crease(0,10)+' '+crease(r*.48,16))
}

// A collar is drawn as a straight band. On the cat it wraps the neck: the band is
// cut into vertical strips and each strip is sheared onto a cylinder, so the front
// stays wide and the ends foreshorten and rise behind the cheeks. Strips share
// their vertical edges, so there are no gaps. The art itself is reused by <use>.
export const COLLAR_WRAP={half:53.4,strips:10,angle:58,lift:9}
export function collarCurve(x,{half,angle,lift}=COLLAR_WRAP){
 const max=angle*Math.PI/180,r=half/max,phi=Math.max(-max,Math.min(max,x/r))
 return [r*Math.sin(phi),-lift*(1-Math.cos(phi))/(1-Math.cos(max))]
}
export function wrapCollar(art,ns='@wd-neck'){
 if(!art)return ''
 const {half,strips}=COLLAR_WRAP,round=t=>Math.round(1e4*t)/1e4
 let clips='',body=''
 for(let i=0;i<strips;i++){
  const x0=-half+2*half*i/strips,x1=-half+2*half*(i+1)/strips
  const [X0,Y0]=collarCurve(x0),[X1,Y1]=collarCurve(x1)
  const a=(X1-X0)/(x1-x0),b=(Y1-Y0)/(x1-x0)
  // The outer strips also take whatever art sticks out past the band.
  const left=i?x0:x0-40,right=i===strips-1?x1+40:x1+.35
  clips+='<clipPath id="'+ns+'-cut'+i+'"><rect x="'+round(left)+'" y="-60" width="'+round(right-left)+'" height="260"/></clipPath>'
  body+='<g transform="matrix('+[a,b,0,1,X0-a*x0,Y0-b*x0].map(round).join(' ')+')"><g clip-path="url(#'+ns+'-cut'+i+')"><use href="#'+ns+'-art"/></g></g>'
 }
 return '<defs><g id="'+ns+'-art">'+art+'</g>'+clips+'</defs>'+body
}
