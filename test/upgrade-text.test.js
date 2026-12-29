import test from 'node:test';
import assert from 'node:assert/strict';
import { clickRow, upgradeNow } from '../public/clicker.js';
import { CLICK_UPGRADES, TRAITS } from '../public/shared.js';

// what the upgrades sheet says an upgrade already gives: the numbers must move when the level does
const view = (paw, stamina, motor, power, energyMax) => ({ power, energyMax, upgrades: { paw: { level: paw }, stamina: { level: stamina }, motor: { level: motor } } });

test('each upgrade shows what it gives now', () => {
  const v = view(5, 2, 2, 9, 500);
  assert.equal(upgradeNow('paw', v), 'Сейчас +9 за тап');
  assert.equal(upgradeNow('stamina', v), 'Сейчас 500 тапов у каждого');
  assert.equal(upgradeNow('motor', v), 'Сейчас +120 в час');
});

test('the motor that is not bought says so', () => {
  assert.equal(upgradeNow('motor', view(0, 0, 0, 1, 300)), 'Пока сам{|а} не мурчит');
});

// ⚡ is the cat's energy; with the same sign the person's taps read as the same number
test('the tap stock is 👆 taps, not the cat energy ⚡', () => {
  assert.match(clickRow(), /👆/);
  assert.doesNotMatch(clickRow(), /⚡/);
  for (const up of Object.values(CLICK_UPGRADES)) assert.doesNotMatch(`${up.emoji} ${up.desc}`, /⚡|энерги/i, up.name);
  assert.doesNotMatch(upgradeNow('stamina', view(0, 0, 0, 1, 300)), /энерги/i);
  assert.doesNotMatch(TRAITS.sleepy.desc, /⚡/);
});
