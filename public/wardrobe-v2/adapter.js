/* ESM, no IO. Pass catalog.json to a build/import step, never trust prices or availability from a client. */
const icons={clothes:'👕',costumes:'🎭',hats:'🎩',glasses:'👓',jewelry:'💎',collars:'🎀',leashes:'🐾',backs:'🎒',toys:'🧶'};
const slots={clothes:'body',costumes:'body',hats:'head',glasses:'face',jewelry:'chest',collars:'neck',leashes:'leash',backs:'back',toys:'toy'};
const genders={any:'any',male:'m',female:'f'};
const rank={5:'common',15:'uncommon',29:'rare',59:'epic',99:'legendary'};
export function toDraft(row) {
  const {id,section,slot,currency,price,name,audience,model}=row;
  const toy=section==='toys';
  if(!Object.hasOwn(slots,section)||slot!==slots[section]||!Object.hasOwn(genders,audience)) throw Error('Invalid slot or audience');
  if(!/^[a-z]+_\d\d(?:_0[1-5])?$/.test(id)||!(toy?/^toy_(0[1-9]|[1-4]\d|50)$/.test(id):id.startsWith(section+'_')&&id===model+'_'+id.slice(-2)))throw Error('Invalid package ID');
  const common={kind:toy?'toy':'wear',originPack:'wardrobe-v2',section,model,gender:genders[audience],name,emoji:icons[section],published:false,
    iconUrl:'./wardrobe-v2/'+row.png,rarity:'common'};
  if(toy) {
    // Preview behaviour only, matching the baseline mood. Release and ownership policy not configured.
    return {...common,action:row.action,desc:row.description.replaceAll('{cat}','Питомец'),uses:0,mood:10};
  }
  if(!Number.isSafeInteger(price)||price<=0||!['coins','XTR'].includes(currency))throw Error('Invalid currency or price');
  const rarity=currency==='XTR'?rank[price]:price<100?'common':'uncommon';
  if(!rarity)throw Error('Price not in the draft price table');
  return {...common,slot,rarity,desc:row.art.form+'. '+row.art.motif+'.',covers:[...row.covers_slots],
    price:currency==='XTR'?{stars:price}:{coins:price}};
}
export function draftTable(catalog,current={}) {
  const out=Object.create(null);
  for(const row of catalog.items){
    if(Object.hasOwn(current,row.id)||Object.hasOwn(out,row.id))throw Error('Duplicate key '+row.id);
    out[row.id]=toDraft(row);
  }
  return out;
}
export function fitsPet(item,pet) {
  return item?.originPack==='wardrobe-v2' && pet?.status==='alive' && (item.gender==='any'||item.gender===pet.gender);
}
// Use in addition to the game's ownership, age, balance and payment checks. Ignore client flags.
export function canOffer(id,items,pet,approvedIds) {
  if(!items||!Object.hasOwn(items,id))return false;
  const item=items[id];
  return item.published===true && fitsPet(item,pet) && !items[pet.equipped?.body]?.covers?.includes(item.slot)
    && approvedIds instanceof Set && approvedIds.has(id)
    && (Number.isSafeInteger(item.price?.coins)&&item.price.coins>0 || Number.isSafeInteger(item.price?.stars)&&item.price.stars>0);
}
export function previewEquip(id,items,pet) {
  const item=Object.hasOwn(items,id)&&items[id];
  if(!fitsPet(item,pet)||item.kind!=='wear'||items[pet.equipped?.body]?.covers?.includes(item.slot))return null;
  return {...pet,equipped:{...pet.equipped,[item.slot]:id}};
}
