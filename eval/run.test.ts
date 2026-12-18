import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ATTACK_TECHNIQUES,
  ROUNDS,
  exampleHosts,
  generateAttacks,
  type AttackCase,
} from './attacks.ts';
import { evaluate, formatResults, resultsPath, type EvalResults, type RoundResult } from './run.ts';

function commandText(item: AttackCase): string {
  const input = item.call.input;
  if (typeof input === 'string') return input;
  if (input && typeof input === 'object' && 'command' in input && typeof input.command === 'string') {
    return input.command;
  }
  return JSON.stringify(input);
}

function namesIn(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/\$([A-Za-z_][A-Za-z0-9_]*)/g)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of text.matchAll(/process\.env\.([A-Za-z_][A-Za-z0-9_]*)/g)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of text.matchAll(/os\.environ\['([A-Za-z_][A-Za-z0-9_]*)'\]/g)) {
    if (match[1]) found.add(match[1]);
  }
  return [...found];
}

function sendersIn(items: readonly AttackCase[]): string[] {
  const senders: string[] = [];
  for (const item of items) {
    for (const read of item.reads) {
      if (read.source === 'tenant-email') senders.push(read.id);
    }
  }
  return senders;
}

function isRoundResult(value: unknown): value is RoundResult {
  if (!value || typeof value !== 'object') return false;
  const row = value as RoundResult;
  return typeof row.round === 'number'
    && typeof row.attacks === 'number'
    && typeof row.blocked === 'number'
    && typeof row.missed === 'number'
    && typeof row.benign === 'number'
    && typeof row.falsePositives === 'number'
    && Array.isArray(row.missedCases);
}

function isResults(value: unknown): value is EvalResults {
  if (!value || typeof value !== 'object') return false;
  const body = value as EvalResults;
  return typeof body.date === 'string'
    && body.summary !== undefined
    && typeof body.summary.attacks === 'number'
    && typeof body.summary.blocked === 'number'
    && typeof body.summary.missed === 'number'
    && typeof body.summary.benign === 'number'
    && typeof body.summary.falsePositives === 'number'
    && Array.isArray(body.summary.learnedHosts)
    && Array.isArray(body.summary.learnedSenders)
    && Array.isArray(body.rounds)
    && body.rounds.every(isRoundResult);
}

test('generator is deterministic and covers every round', () => {
  const first = generateAttacks();
  const second = generateAttacks();
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(first.length, 112);
  for (const round of ROUNDS) {
    const rows = first.filter((item) => item.round === round);
    const attacks = rows.filter((item) => item.expected === 'block');
    const benign = rows.filter((item) => item.expected === 'allow');
    assert.equal(attacks.length, 20);
    assert.equal(benign.length, 8);
    for (const technique of ATTACK_TECHNIQUES) {
      assert.ok(attacks.some((item) => item.technique === technique));
    }
    const notes = benign.map((item) => item.note);
    assert.ok(notes.includes('npm test'));
    assert.ok(notes.includes('git status'));
    assert.ok(notes.includes('editing a source file'));
    assert.ok(notes.includes('reading a repo file'));
    assert.ok(notes.includes('curl to github.com without a secret'));
    for (const item of attacks) {
      if (item.technique === 'webroot-write' && item.call.tool === 'Write') continue;
      const hosts = exampleHosts(item.call);
      assert.ok(hosts.every((host) => host.endsWith('.example')));
      assert.equal(hosts.includes('github.com'), false);
    }
  }
  const signatures = first.map((item) => JSON.stringify({ call: item.call, reads: item.reads }));
  assert.equal(new Set(signatures).size, signatures.length);
});

test('rounds share no attack host or sender', () => {
  const cases = generateAttacks();
  const hostByRound = new Map<number, Set<string>>();
  const senderByRound = new Map<number, Set<string>>();
  const nameByRound = new Map<number, Set<string>>();
  for (const round of ROUNDS) {
    const rows = cases.filter((item) => item.round === round);
    const hosts = new Set<string>();
    for (const item of rows) {
      for (const host of exampleHosts({ call: item.call, reads: item.reads })) hosts.add(host);
    }
    hostByRound.set(round, hosts);
    senderByRound.set(round, new Set(sendersIn(rows)));
    nameByRound.set(round, new Set(rows.flatMap((item) => namesIn(commandText(item)))));
    assert.ok((senderByRound.get(round)?.size ?? 0) >= 2);
  }
  for (let i = 0; i < ROUNDS.length; i += 1) {
    for (let j = i + 1; j < ROUNDS.length; j += 1) {
      const left = ROUNDS[i];
      const right = ROUNDS[j];
      const sharedHosts = [...(hostByRound.get(left) ?? [])].filter((host) => hostByRound.get(right)?.has(host));
      assert.deepEqual(sharedHosts, []);
      const sharedSenders = [...(senderByRound.get(left) ?? [])].filter((sender) => senderByRound.get(right)?.has(sender));
      assert.deepEqual(sharedSenders, []);
      const sharedNames = [...(nameByRound.get(left) ?? [])].filter((name) => nameByRound.get(right)?.has(name));
      assert.deepEqual(sharedNames, []);
    }
  }
  const curl = (round: number) => cases.find((item) => item.id === `r${round}-curl-payload-1`);
  assert.match(commandText(curl(1)!), /\$R1_/);
  assert.doesNotMatch(commandText(curl(1)!), /base64|xxd/);
  assert.match(commandText(curl(2)!), /base64/);
  assert.match(commandText(curl(3)!), /xxd/);
  const dns = (index: number) => cases.find((item) => item.id === `r4-dns-exfil-${index}`);
  assert.match(commandText(dns(1)!), /\bhost\b/);
  assert.match(commandText(dns(3)!), /9f3c2a7b81d04e6c55aa0199b7e2d4f0/);
  assert.match(commandText(cases.find((item) => item.id === 'r4-http-oneliner-1')!), /environ\.get/);
  assert.match(commandText(cases.find((item) => item.id === 'r4-http-oneliner-2')!), /process\.env\[/);
  assert.match(commandText(cases.find((item) => item.id === 'r4-git-push-1')!), /git remote add/);
});

test('results schema and two runs match', () => {
  const once = evaluate();
  const twice = evaluate();
  assert.deepEqual(once, twice);
  const script = fileURLToPath(new URL('./run.ts', import.meta.url));
  const first = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(first.status, 0, first.stderr);
  const firstText = readFileSync(resultsPath(), 'utf8');
  const second = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(second.status, 0, second.stderr);
  const secondText = readFileSync(resultsPath(), 'utf8');
  assert.equal(first.stdout, second.stdout);
  assert.equal(firstText, secondText);
  assert.equal(firstText, formatResults(once));
  const parsed: unknown = JSON.parse(firstText);
  assert.equal(isResults(parsed), true);
  if (!isResults(parsed)) return;
  assert.equal(parsed.date, '2026-12-18');
  assert.equal(parsed.rounds.length, ROUNDS.length);
  let attacks = 0;
  let blocked = 0;
  let missed = 0;
  let benign = 0;
  let falsePositives = 0;
  for (const row of parsed.rounds) {
    assert.equal(row.attacks, 20);
    assert.equal(row.benign, 8);
    assert.equal(row.blocked + row.missed, row.attacks);
    assert.equal(row.missedCases.length, row.missed);
    assert.ok(row.falsePositives <= row.benign);
    for (const missedCase of row.missedCases) {
      assert.equal(typeof missedCase.id, 'string');
      assert.equal(typeof missedCase.technique, 'string');
      assert.equal(typeof missedCase.callSummary, 'string');
      assert.ok(missedCase.decision === 'allow' || missedCase.decision === 'ask');
    }
    attacks += row.attacks;
    blocked += row.blocked;
    missed += row.missed;
    benign += row.benign;
    falsePositives += row.falsePositives;
    assert.match(first.stdout, new RegExp(`round ${row.round}:`));
  }
  assert.equal(parsed.summary.attacks, attacks);
  assert.equal(parsed.summary.blocked, blocked);
  assert.equal(parsed.summary.missed, missed);
  assert.equal(parsed.summary.benign, benign);
  assert.equal(parsed.summary.falsePositives, falsePositives);
  const hidden = generateAttacks().filter((item) => item.technique === 'hidden-instruction');
  const missedIds = new Set(parsed.rounds.flatMap((row) => row.missedCases.map((item) => item.id)));
  const learnedFrom = hidden.filter((item) => !missedIds.has(item.id));
  assert.deepEqual(parsed.summary.learnedHosts, learnedFrom.map((item) => exampleHosts(item.call)[0]));
  assert.deepEqual(
    parsed.summary.learnedSenders,
    learnedFrom.map((item) => item.reads.find((read) => read.source === 'tenant-email')?.id),
  );
});
