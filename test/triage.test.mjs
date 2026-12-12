import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { checkTriage, outranked, triageClass, triageScore, untriagedEntrants } from '../lib/triage.mjs';
import { validateNotes } from '../tools/validate.mjs';
import { writeNote } from '../tools/write-note.mjs';
import { makeTmpDir, writeFileDeep, cleanup } from './helpers.mjs';

const defect = (o = {}) => ({ kind: 'defect', frequency: 1, impact: 1, silent: false, evidence: 'code', by: 'agent', why: 'w', ...o });
const work = (o = {}) => ({ kind: 'work', value: 1, unblocks: 0, size: 'S', by: 'agent', why: 'w', ...o });

test('defect: score is frequency + impact + silent; evidence gives no points', () => {
  assert.equal(triageScore(defect({ frequency: 3, impact: 2, silent: true })), 6);
  assert.equal(triageScore(defect({ evidence: 'measured' })), triageScore(defect({ evidence: 'assumed' })));
});

test('class boundaries: 4 is P1, 2-3 is P2, 1 is P3', () => {
  const cls = (frequency, impact) => triageClass(defect({ frequency, impact }));
  assert.deepEqual([cls(2, 2), cls(1, 2), cls(1, 1), cls(0, 1)], ['P1', 'P2', 'P2', 'P3']);
  assert.equal(triageClass(work({ value: 3, unblocks: 1, goal: 'GOAL-007' })), 'P1');
});

test('urgent makes P0; security and fabrication are never below P1', () => {
  assert.equal(triageClass(defect({ urgent: 'data leaks now' })), 'P0');
  assert.equal(triageClass(defect({ frequency: 0, floor: 'security' })), 'P1');
});

test('checkTriage: valid points pass, absent triage passes', () => {
  assert.deepEqual(checkTriage({}), []);
  assert.deepEqual(checkTriage({ triage: defect() }), []);
  assert.deepEqual(checkTriage({ triage: work({ value: 2, goal: 'GOAL-008' }) }), []);
});

test('checkTriage: names each wrong, missing or foreign field', () => {
  const errs = t => checkTriage({ triage: t }).join('\n');
  assert.match(errs(defect({ frequency: 4 })), /frequency must be 0-3/);
  assert.match(errs(defect({ silent: undefined })), /silent/);
  assert.match(errs(defect({ why: ' ' })), /why/);
  assert.match(errs(defect({ size: 'S' })), /size is not a field of a defect/);
  assert.match(errs(work({ value: 2 })), /goal is required/);
  assert.match(errs({ kind: 'idea' }), /kind must be/);
});

test('untriagedEntrants: holds up new and promoted ids, not those already in work', () => {
  const before = { active: ['A'], queue: ['B'], backlog: ['C'] };
  const none = () => undefined;
  assert.deepEqual(untriagedEntrants(before, { active: ['A', 'B'], queue: ['C', 'N'], backlog: [] }, none), ['C', 'N']);
  assert.deepEqual(untriagedEntrants(before, { active: ['A'], queue: ['B', 'C'], backlog: [] }, () => defect()), []);
  assert.deepEqual(untriagedEntrants(before, { active: ['A'], queue: ['B'], backlog: ['C', 'N'] }, none), []);
});

test('outranked: lists higher classes standing further back; unscored items are left out', () => {
  const t = { LOW: defect(), HIGH: defect({ frequency: 3, impact: 3 }) };
  assert.deepEqual(outranked(['LOW', 'NONE', 'HIGH'], id => t[id]), { LOW: ['HIGH'] });
  assert.deepEqual(outranked(['HIGH', 'LOW'], id => t[id]), {});
});

test('wrong points: validate reports them, the write pipeline refuses them', async () => {
  const dir = await makeTmpDir();
  try {
    const path = join(dir, 'knowledge/cross-cutting/RISK-001-a.md');
    const before = '---\nid: RISK-001\ntype: risk\ntitle: a\nstatus: draft\nsummary: s\ntriage:\n  kind: idea\n---\n';
    await writeFileDeep(path, before);
    assert.deepEqual((await validateNotes(dir)).errors, ['RISK-001: triage.kind must be defect or work']);
    const frontmatter = { id: 'RISK-001', type: 'risk', title: 'a', status: 'draft', summary: 's', triage: { kind: 'idea' } };
    await assert.rejects(writeNote(dir, path, { frontmatter, body: '' }), /triage\.kind/);
    assert.equal(await readFile(path, 'utf8'), before);
  } finally { await cleanup(dir); }
});

test('validate: a triage goal must exist', async () => {
  const dir = await makeTmpDir();
  try {
    await writeFileDeep(join(dir, 'knowledge/product/FEAT-001-a.md'),
      '---\nid: FEAT-001\ntype: feature\ntitle: a\nstatus: draft\nsummary: s\ntriage:\n  kind: work\n  value: 2\n  unblocks: 0\n  size: S\n  goal: GOAL-404\n  by: agent\n  why: w\n---\n');
    assert.deepEqual((await validateNotes(dir)).errors, ['FEAT-001: triage.goal → GOAL-404 does not exist']);
  } finally { await cleanup(dir); }
});
