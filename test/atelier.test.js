import test from 'node:test'
import assert from 'node:assert/strict'
import { atelierItems, atelierItem } from '../public/wardrobe-v2/atelier.js'
import { isDressed, visibleGear, tailoring, piece } from '../public/wardrobe-v2/render.js'
import { catSVG, EMOTIONS, POSES } from '../public/cat-live.js'
import { BREEDS } from '../public/shared.js'
import { stickerSVG, sceneSVG } from '../src/scene.js'

// «Зимнее ателье» (the designer's pack Koshka_Atelier_12): 12 complete sets, one thing in the body slot each.
// Prices and sales: test/atelier-shop.test.js; the New Year gift: test/gift.test.js.
test('12 distinct outfits, three for each gender in each series, published with the owner\'s prices',()=>{
 assert.equal(new Set(atelierItems.map(x=>x.id)).size,12)
 for(const section of ['winter','jewels'])for(const g of ['f','m']){
  assert.equal(atelierItems.filter(x=>x.section===section&&x.gender===g).length,3)
 }
 for(const slot of ['head','body','neck','back']){
  const art=new Set(atelierItems.map(x=>piece({body:x.id},slot).replaceAll(x.id,'x')))
  assert.equal(art.size,12)
 }
 for(const d of atelierItems){
  assert.ok(d.id===atelierItem(d.id).id && d.slot==='body' && d.parts.length===4)
  assert.ok(d.published)
  if(d.gift)assert.ok(d.price===null&&d.currency===null&&d.section==='winter',d.id)
  else assert.ok(d.currency==='XTR'&&d.price===(d.premium?299:99),d.id)
 }
})
test('complete look hides occupied slots reversibly and stays visible in stickers',()=>{
 const under={head:'hats_03_01',neck:'collars_03_01',back:'backs_23_01',chest:'jewelry_02_01',face:'glasses_02_01',leash:'leashes_07_01'}
 for(const d of atelierItems){
  const eq=Object.freeze({...under,body:d.id})
  assert.deepEqual(visibleGear(eq),{body:d.id})
  assert.deepEqual(visibleGear({...eq,body:'clothes_01_01'}),{...under,body:'clothes_01_01'})
  assert.ok(isDressed(eq)&&tailoring(d.id,1))
  const svg=stickerSVG({breed:d.breed,equipped:eq,health:100,mood:74,hunger:88})
  assert.ok(svg.includes('data-wear="'+d.id+'"'))
  const scene=sceneSVG({breed:d.breed,stage:3,look:{},equipped:eq,health:100,mood:74,hunger:88},{kind:'gift',hour:12})
  assert.ok(scene.includes('data-wear="'+d.id+'"')&&!/undefined|NaN/.test(scene))
 }
 assert.ok(!atelierItem('__proto__')&&!atelierItem('winter_unknown'))
})
test('outfit art, moving cuffs, headwear and rear layer on the live cat',()=>{
 for(const d of atelierItems)for(const breed of Object.keys(BREEDS))for(const stage of [1,2,3,4]){
  const pet={breed,stage,gender:d.gender,equipped:{body:d.id},branch:['','sport','sweet',''][stage-1]}
  const svg=catSVG(pet,stage===4?'play':stage===2?'idle':'want','fit')
  assert.ok(!/undefined|Infinity|NaN|<image|<script|@/.test(svg))
  for (const key of ['wear','outfit-head','outfit-back','outfit-neck','sleeve','cuff']){
   const n=svg.split('data-'+key+'="'+d.id+'"').length-1
   assert.equal(n,key==='sleeve'||key==='cuff'?2:1)
  }
  const ids=[...svg.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
  assert.equal(new Set(ids).size,ids.length)
  for(const m of svg.matchAll(/(?:url\(#|href="#)([^")]+)/g))assert.ok(ids.includes(m[1]),m[1])
 }
 for (const d of atelierItems){
  const pet={breed:d.breed,stage:d.stage,equipped:{body:d.id}}
  for(const pose of POSES)assert.ok(catSVG(pet,pose,'p').includes('data-cuff="'+d.id+'"'))
  for(const e of Object.keys(EMOTIONS))assert.ok(catSVG(pet,'idle','m',e).includes('data-wear="'+d.id+'"'))
 }
})
