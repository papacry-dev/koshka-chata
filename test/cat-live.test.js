import test from 'node:test';
import assert from 'node:assert/strict';
import { BREEDS, BRANCHES, ITEMS, LOOK, STAGES, WANTS } from '../public/shared.js';
import { catSVG, POSES, poseFor } from '../public/cat-live.js';
import { roomItems } from '../public/room.js';

test('sleep, health and needs take precedence over requests and good mood', () => {
  const pet = { mood: 90, hunger: 83, health: 90 };
  assert.equal(poseFor(pet), 'happy');
  assert.equal(poseFor({ mood: 75, health: 35, hunger: 25 }), 'idle');
  assert.equal(poseFor({ mood: 30 }), 'idle');
  for (const kind of Object.keys(WANTS)) assert.equal(poseFor({ ...pet, want: { kind } }), 'want');
  pet.want = { kind: 'play' };
  assert.equal(poseFor({ ...pet, offended: true }), 'sad');
  pet.mood = 29;
  assert.equal(poseFor(pet), 'sad');
  pet.hunger = 24;
  assert.equal(poseFor(pet), 'hungry');
  pet.health = 34;
  assert.equal(poseFor(pet), 'sick');
  assert.equal(poseFor({ ...pet, sleeping: true }), 'sleep');
});

test('care reactions are transient inputs and sleeping cats stay asleep', () => {
  const pet = Object.freeze({ mood: 20 });
  for (const [action, pose] of Object.entries({ feed:'eat', play:'play', pet:'pet', litter:'litter' })) {
    assert.equal(poseFor(pet, action), pose);
    assert.equal(poseFor(pet), 'sad');
  }
  assert.equal(poseFor({ sleeping: true }, 'pet'), 'sleep');
  assert.equal(poseFor(pet, 'heal'), 'sad');
});

// Check the generated SVG subset without a browser or an XML dependency.
// Duplicate attributes can break XML even if innerHTML accepts the string.
function checkTags(svg) {
  const stack = [];
  const ids = new Set();
  const parts = new Set();
  const rest = svg.replace(/<(\/?)([\w-]+)((?:\s+[\w-]+="[^"<>]*")*)\s*(\/?)>/g, (_, close, tag, attrs, self) => {
    if (close) {
      assert.equal(stack.pop(), tag);
    } else {
      if (!self) stack.push(tag);
      const names = new Set();
      for (const [,name,value] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) {
        assert.ok(!names.has(name), `duplicate ${name} on ${tag}`);
        names.add(name);
        const set = name === 'id' ? ids : name === 'data-part' ? parts : null;
        if (set) {
          assert.ok(!set.has(value), `duplicate ${name} ${value}`);
          set.add(value);
        }
      }
    }
    return '';
  });
  assert.equal(rest.trim(), '');
  assert.deepEqual(stack, []);
  for (const [,id] of svg.matchAll(/(?:url\(#|href="#)([\w-]+)/g)) assert.ok(ids.has(id), id);
  for (const part of ['body','head','spine','tail','ear-1','ear1','paw-1','paw1','target']) assert.ok(parts.has(part),part);
}

function* combinations(entries, i = 0, look = {}) {
  if (i === entries.length) { yield { ...look }; return; }
  const [key, options] = entries[i];
  for (const option of options) {
    look[key] = option;
    yield* combinations(entries, i+1, look);
  }
}

test('every custom look renders a complete, finite SVG', () => {
  let count = 0;
  for (const look of combinations(Object.entries(LOOK))) {
    const svg = catSVG({ look, stage: 1 + count % 4 }, POSES[count % POSES.length]);
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
    assert.ok(!/NaN|undefined|Infinity|@|null|\[object/.test(svg), JSON.stringify(look));
    assert.ok(svg.includes('data-part="spine" d="M'));
    count++;
  }
  assert.equal(count, Object.values(LOOK).reduce((n, opts) => n*opts.length, 1));
});

test('each look option, breed variant, stage, branch and pose produces well-formed markup', () => {
  for (const [key, values] of Object.entries(LOOK)) {
    const unique = new Set();
    for (const value of values) {
      const svg = catSVG({ look: { [key]: value } });
      checkTags(svg);
      unique.add(svg);
    }
    assert.equal(unique.size, values.length, key);
  }
  for (const [breed, def] of Object.entries(BREEDS)) {
    for (const look of combinations(Object.entries(def.look))) {
      const svg = catSVG({ breed, look });
      checkTags(svg);
      assert.ok(!/NaN|undefined|Infinity/.test(svg), breed);
    }
    const stages = STAGES.slice(1).map((_,i) => catSVG({ breed, stage:i+1 }));
    stages.forEach(checkTags);
    assert.equal(new Set(stages).size, 4);
    const head = svg => svg.match(/data-part="head" transform="([^"]+)"/)[1];
    assert.equal(new Set(stages.map(head)).size, 4);
    if (def.big) assert.equal(catSVG({ breed }), catSVG({ breed, big:def.big }));
  }
  assert.notEqual(catSVG({ breed:'mainecoon' }), catSVG({ breed:'mainecoon', big:1 }));
  const skin = { fur: '#eec4b4', ears:'big' };
  assert.notEqual(catSVG({ look:skin, breed:'sphynx' }), catSVG({ look:skin }));
  assert.equal(catSVG({ look:skin, breed:'mix:fold' }), catSVG({ look:skin }));
  const branches = Object.keys(BRANCHES).map(branch => catSVG({ branch }));
  branches.forEach(checkTags);
  assert.equal(new Set(branches).size, branches.length);
  const poses = POSES.map(pose => catSVG({ stage:4, breed:'mainecoon' }, pose));
  poses.forEach(checkTags);
  assert.equal(new Set(poses).size, POSES.length);
});

test('only equipped wear appears, including on the prototype tortoiseshell', () => {
  const pet = { look: { fur:'#2e2a2b', pattern:'tortie' } };
  const base = catSVG(pet);
  assert.equal(base, catSVG({ ...pet, items:['bow'], equipped:{} }));
  assert.ok(!base.includes('url(#cat-live-ribbonPaint)'));
  const items = Object.entries(ITEMS).filter(([,it]) => it.kind === 'wear');
  const images = new Set([base]);
  for (const [id, { slot }] of items) {
    const svg = catSVG({ ...pet, equipped: { [slot]:id } });
    checkTags(svg);
    images.add(svg);
  }
  assert.equal(images.size, items.length + 1);
  checkTags(catSVG({ ...pet, equipped:{ head:'bow', face:'monocle', neck:'scarf' } }, 'sleep'));
});

test('invalid colours and identifiers cannot inject markup', () => {
  const bad = '"><script>alert(1)</script>';
  const svg = catSVG({ look:{ fur:bad, eyes:bad, nose:bad }, equipped:{ head:bad } }, 'idle', bad);
  assert.ok(!svg.includes('<script'));
  checkTags(svg);
});

test('every purchased room item has a fixed drawing, worn-out toys disappear', () => {
  assert.deepEqual(roomItems({ items:['bow'], toys:{ mouse:0 }, inv:{ feather:2 } }), { home:'', gear:'' });
  const pet = { items:[], toys:{} };
  const ids = [];
  for (const [id, item] of Object.entries(ITEMS)) {
    if (!item.price || !['home','tray','toy'].includes(item.kind)) continue;
    if (item.kind === 'toy') pet.toys[id] = item.uses || -1;
    else pet.items.push(id);
    ids.push(id);
  }
  const room = roomItems(pet);
  const drawings = room.home + room.gear;
  for (const id of ids) assert.ok(drawings.includes(`data-item="${id}"`), id);
  assert.equal([...drawings.matchAll(/data-item=/g)].length, ids.length);
  pet.items.reverse();
  pet.toys.mouse--;
  assert.deepEqual(roomItems(pet), room);
  pet.toys.mouse = 0;
  assert.ok(!roomItems(pet).gear.includes('data-item="mouse"'));
});
