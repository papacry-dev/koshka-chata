import test from 'node:test';
import assert from 'node:assert/strict';
import { upgradeNow } from '../public/clicker.js';

// what the upgrades sheet says an upgrade already gives: the numbers must move when the level does
const view = (paw, stamina, motor, power, energyMax) => ({ power, energyMax, upgrades: { paw: { level: paw }, stamina: { level: stamina }, motor: { level: motor } } });

test('each upgrade shows what it gives now', () => {
  const v = view(5, 2, 2, 9, 500);
  assert.equal(upgradeNow('paw', v), 'Сейчас +9 за тап');
  assert.equal(upgradeNow('stamina', v), 'Сейчас 500 энергии у каждого');
  assert.equal(upgradeNow('motor', v), 'Сейчас +120 в час');
});

test('the motor that is not bought says so', () => {
  assert.equal(upgradeNow('motor', view(0, 0, 0, 1, 300)), 'Пока сам{|а} не мурчит');
});
