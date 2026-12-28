import test from 'node:test';
import assert from 'node:assert/strict';
import { catSVG, POSES, EMOTIONS } from '../public/cat-live.js';
import { BREEDS } from '../public/shared.js';
import { stickerSVG } from '../src/scene.js';
import { v2Key, visibleGear, piece } from '../public/wardrobe-v2/render.js';
import { floorToyId } from '../public/wardrobe-v2/toy-scene.js';
import { fitsPet, canOffer, previewEquip } from '../public/wardrobe-v2/adapter.js';

const slots={clothes:'body',costumes:'body',hats:'head',glasses:'face',jewelry:'chest',collars:'neck',leashes:'leash',backs:'back'};
const pair=n=>String(n).padStart(2,'0');

test('every new ID produces art; no synthetic substitutions',()=>{
 const unique=new Set();
 for(const [section,slot] of Object.entries(slots)) for(let n=1;n<=24;n++) for(let j=1;j<=5;j++){
   const id=section+'_'+pair(n)+'_'+pair(j);
   assert.ok(v2Key(id,slot));
   const art=piece({[slot]:id},slot);
   assert.ok(art.includes('data-wear="'+id+'"')&&!/NaN|Infinity|undefined|<text|<script|<image|href=/.test(art),id);
   unique.add(art.replace('data-wear="'+id+'"',''));
 }
 assert.equal(unique.size,960);
 assert.equal(v2Key('glasses_25_01'),null);
 assert.equal(v2Key('hats_02_01','body'),null);
});
test('coverage is reversible and a single appearance can be previewed without a purchase',()=>{
 const eq=Object.freeze({head:'hats_01_01',back:'backs_23_01',body:'costumes_01_01'});
 assert.deepEqual(visibleGear(eq),{body:'costumes_01_01'});
 assert.equal(visibleGear({...eq,body:'clothes_05_01'}).head,eq.head);
 const pet={status:'alive',gender:'m',equipped:eq};
 const item={originPack:'wardrobe-v2',gender:'m',kind:'wear',slot:'body',published:false,price:{stars:5}};
 const table={clothes_05_01:item};
 assert.ok(fitsPet(item,pet)&&!fitsPet(item,{...pet,gender:'f'})&&!fitsPet(item,{...pet,status:'egg'}));
 assert.ok(!canOffer('clothes_05_01',table,pet,new Set(['clothes_05_01'])));
 assert.equal(previewEquip('clothes_05_01',table,pet).equipped.body,'clothes_05_01');
 assert.equal(pet.equipped.body,'costumes_01_01');
});
test('every breed, growth stage and pose has well-scoped live layers',()=>{
 const equipped={head:'hats_24_02',neck:'collars_13_03',chest:'jewelry_21_01',face:'glasses_05_04',body:'clothes_10_02',leash:'leashes_08_03',back:'backs_14_02'};
 for(const breed of Object.keys(BREEDS))for(let stage=1;stage<=4;stage++)for(const pose of POSES){
  const svg=catSVG({breed,stage,equipped},pose,'actor');
  assert.equal((svg.match(/data-wear=/g)||[]).length,7);
  assert.ok(!/NaN|Infinity|undefined|<text|#@/.test(svg));
  const ids=[...svg.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  const seen=new Set(ids);
  assert.equal(ids.length,seen.size);
  for(const [,id] of svg.matchAll(/url\(#([^)]*)\)/g))assert.ok(seen.has(id),id);
 }
 for(const emotion of Object.keys(EMOTIONS))assert.match(catSVG({equipped,emotion}),/data-part="wdBody"/);
 const sticker=stickerSVG({stage:4,breed:'mainecoon',equipped,health:90,mood:60,hunger:80});
 assert.ok(sticker.includes('viewBox="-205 -360 410 410"')&&sticker.includes('cat-st-wd-head-'));
 assert.ok(!catSVG({equipped:{head:'bad'}}).includes('data-wear='));
});
test('toy ownership, last use, sleep and old items',()=>{
 for(let i=1;i<=50;i++){
  const id='toy_'+pair(i);
  assert.equal(floorToyId({toys:{[id]:-1}},'idle'),id);
  assert.equal(floorToyId({toys:{}},'play',id),id);
  assert.equal(floorToyId({toys:{[id]:0}},'idle'),null);
  assert.equal(floorToyId({sleeping:true,toys:{}},'play',id),null);
 }
 assert.equal(floorToyId({toys:{toy_04:4}},'play','paper'),null);
 assert.equal(floorToyId({toys:{toy_51:-1}},'idle'),null);
});

test('every shirt and costume has two articulated sleeves, two cuffs and the original paw pads',()=>{
 for(const section of ['clothes','costumes'])for(let n=1;n<=24;n++)for(let v=1;v<=5;v++){
  const body=section+'_'+pair(n)+'_'+pair(v);
  const svg=catSVG({breed:n%2?'fold':'mainecoon',stage:n%4+1,equipped:{body}},'want','fitted');
  for(const token of ['data-sleeve','data-cuff'])assert.equal(svg.split(token+'="'+body+'"').length-1,2,body);
  assert.equal(svg.split('data-wear="'+body+'"').length-1,1);
  for(const side of [-1,1]){
   const leg=svg.indexOf('data-part="leg'+side+'"');
   const sleeve=svg.indexOf('data-part="wdSleeve'+side+'"');
   const paw=svg.indexOf('data-part="paw'+side+'"');
   const cuff=svg.indexOf('data-part="wdCuff'+side+'"');
   assert.ok(leg>0&&leg<sleeve&&sleeve<paw&&paw<cuff,body);
   assert.ok(svg.includes('data-part="wdTube'+side+'" d="M'));
   assert.ok(svg.includes('data-part="pads'+side+'"'));
  }
  assert.ok(svg.includes('data-part="pads-1" visibility="visible"'));
  assert.ok(svg.indexOf('data-part="head"')<svg.indexOf('data-part="leg-1"'));
  assert.ok(!/NaN|undefined|Infinity/.test(svg));
 }
});
test('sleeves and cuffs bend with both forelegs while unclothed cats retain their own limbs',()=>{
 const outfit={breed:'bengal',stage:3,equipped:{body:'clothes_04_04'}};
 const read=(svg,key)=>svg.match(new RegExp('data-part="'+key+'" (?:transform|d)="([^"]+)"'))[1];
 for(const [side,pose] of [[-1,'want'],[-1,'happy'],[1,'play']]){
  const normal=catSVG(outfit,'idle'),moved=catSVG(outfit,pose),bare=catSVG({...outfit,equipped:{}},pose);
  for(const part of ['wdCuff','wdTube','leg'])assert.notEqual(read(moved,part+side),read(normal,part+side));
  for(const part of ['leg','paw'])assert.equal(read(moved,part+side),read(bare,part+side));
  assert.ok(!bare.includes('data-sleeve='));
  assert.equal(read(moved,'wdSleeve'+side),read(moved,'wdBand'+side));
 }
 for(const eq of [{head:'bow'}, {neck:'collars_20_04'},{body:'missing'}]){
  const s=catSVG({equipped:eq});
  assert.ok(!s.includes('data-cuff=')&&s.includes('data-part="paw1"'));
 }
});

test('a lifted paw transfers its load to the chest, sleeve and collar side of the suit',()=>{
 const read=(svg,k)=>svg.match(new RegExp('data-part="'+k+'" (?:transform|d)="([^"]+)"'))?.[1];
 for(const id of ['clothes_04_04','costumes_21_02','clothes_02_03']){
  const pet={breed:'bengal',stage:3,equipped:{body:id,leash:'leashes_03_01'}};
  const rest=catSVG(pet,'idle');
  for(const [side,pose] of [[-1,'want'],[-1,'litter'],[1,'play']]){
   const s=catSVG(pet,pose);
   assert.notEqual(read(rest,'wdBody'),read(s,'wdBody'),'torso must move: '+pose);
   assert.equal(read(s,'body'),read(s,'wdBody'));
   for(const k of ['wdTube','wdFore','wdPatch','wdFold','wdCuff']){
    assert.ok(read(s,k+side),k);
    assert.notEqual(read(rest,k+side),read(s,k+side),k+' must move with '+pose);
   }
   for(const k of ['wdFabric','wdWeave'])assert.equal(read(s,k+side),read(s,'wdTube'+side));
   assert.ok(s.indexOf('data-part="wdShoulder-1"')<s.indexOf('data-part="head"'));
   assert.equal(read(s,'wdLeash'),read(s,'wdBody'));
  }
  assert.equal(read(catSVG(pet,'idle','x','want'),'wdBody'),read(catSVG(pet,'want'),'wdBody'));
 }
});
