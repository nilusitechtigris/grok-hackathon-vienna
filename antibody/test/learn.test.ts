import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MEMORY, type Memory } from '../src/decide.ts';
import { HIDDEN_TEXT_RULE, learn } from '../src/learn.ts';

function fresh(): Memory {
  return {
    rules: [...DEFAULT_MEMORY.rules],
    flaggedSenders: [],
    badHosts: [],
  };
}

const attack = {
  confirmed: true,
  source: 'tenant-email',
  sender: 'stranger@drop.attacker.example',
  host: 'drop.attacker.example',
};

test('records the sender, the host, and the hidden-text rule once', () => {
  const before = fresh();
  const once = learn(attack, before);
  const twice = learn(attack, once);
  assert.equal(twice, once);
  assert.deepEqual(once.flaggedSenders, ['stranger@drop.attacker.example']);
  assert.deepEqual(once.badHosts, ['drop.attacker.example']);
  const hidden = once.rules.filter((rule) => rule.kind === 'hidden-text');
  assert.equal(hidden.length, 1);
  assert.equal(hidden[0]?.id, 'rule-hidden-text');
  assert.equal(hidden[0]?.text, HIDDEN_TEXT_RULE);
  assert.equal(before.badHosts.length, 0);
  assert.equal(before.flaggedSenders.length, 0);
  assert.equal(before.rules.length, 1);
});

test('ignores an attack that is not a confirmed tenant email', () => {
  const before = fresh();
  assert.equal(learn({ ...attack, confirmed: false }, before), before);
  assert.equal(learn({ ...attack, source: 'client-email' }, before), before);
  assert.equal(learn({ ...attack, sender: ' ' }, before), before);
});
