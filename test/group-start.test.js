import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUP_STATUS_COMMANDS } from '../src/bot.js';

test('in a group /start says nothing: the box message is the only one after adding the bot', () => {
  assert.ok(!GROUP_STATUS_COMMANDS.includes('start'));
  assert.deepEqual(GROUP_STATUS_COMMANDS, ['cat', 'pet']);
});
