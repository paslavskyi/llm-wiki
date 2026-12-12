// triage: what a task is worth, as points on its note. Pure.
// Only the points are stored; score and class are derived here, so they cannot
// drift from the points. Scale and method: .claude/skills/kb-triage/SKILL.md.

const CLASSES = ['P0', 'P1', 'P2', 'P3'];
const EVIDENCE = ['measured', 'code', 'assumed'];
const SIZES = ['S', 'M', 'L'];
const FLOORS = ['security', 'fabrication'];
const FIELDS = {
  defect: ['frequency', 'impact', 'silent', 'evidence', 'floor', 'urgent'],
  work: ['value', 'unblocks', 'size', 'goal'],
};
const COMMON = ['kind', 'by', 'why'];

const points = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const text = v => typeof v === 'string' && v.trim() !== '';

// checkTriage: errors (strings, without the id); a note without triage is fine.
export function checkTriage(fm) {
  const t = fm.triage;
  if (t === undefined) return [];
  if (!t || typeof t !== 'object' || Array.isArray(t)) return ['triage must be a mapping'];
  if (!Object.hasOwn(FIELDS, t.kind)) return ['triage.kind must be defect or work'];
  const errors = [];
  const need = (ok, msg) => { if (!ok) errors.push(`triage.${msg}`); };
  if (t.kind === 'defect') {
    need(points(t.frequency, 3), 'frequency must be 0-3');
    need(points(t.impact, 3), 'impact must be 0-3');
    need(typeof t.silent === 'boolean', 'silent must be true or false');
    need(EVIDENCE.includes(t.evidence), `evidence must be one of ${EVIDENCE.join(', ')}`);
    need(t.floor === undefined || FLOORS.includes(t.floor), `floor must be one of ${FLOORS.join(', ')}`);
    need(t.urgent === undefined || text(t.urgent), 'urgent must say why it cannot wait');
  } else {
    need(points(t.value, 3), 'value must be 0-3');
    need(points(t.unblocks, 2), 'unblocks must be 0-2');
    need(SIZES.includes(t.size), `size must be one of ${SIZES.join(', ')}`);
    need(t.goal === undefined || /^GOAL-\d+$/.test(t.goal), 'goal must be a GOAL- id');
    need(!(t.value >= 2) || t.goal !== undefined, 'goal is required when value is 2 or 3');
  }
  need(t.by === 'agent' || t.by === 'owner', 'by must be agent or owner');
  need(text(t.why), 'why must explain the points');
  for (const k of Object.keys(t)) {
    need(COMMON.includes(k) || FIELDS[t.kind].includes(k), `${k} is not a field of a ${t.kind}`);
  }
  return errors;
}

export function triageScore(t) {
  return t.kind === 'defect' ? t.frequency + t.impact + (t.silent ? 1 : 0) : t.value + t.unblocks;
}

// P0 = cannot wait; security and fabrication are never below P1.
export function triageClass(t) {
  if (t.urgent) return 'P0';
  const score = triageScore(t);
  if (score >= 4 || t.floor) return 'P1';
  return score >= 2 ? 'P2' : 'P3';
}

export function triageLabel(t) {
  if (!t) return 'без оцінки';
  const by = t.by === 'owner' ? ' · оцінка власника' : '';
  const detail = t.kind === 'defect'
    ? { measured: 'виміряно', code: 'за кодом', assumed: 'припущення' }[t.evidence]
    : `розмір ${t.size}`;
  return `${triageClass(t)} · ${triageScore(t)} · ${detail}${by}`;
}

// Ids that enter active or queue (from the backlog or from outside the plan)
// without triage. Items already there are not held up.
export function untriagedEntrants(before, after, triageOf) {
  const was = new Set([...(before.active ?? []), ...(before.queue ?? [])]);
  return [...after.active, ...after.queue].filter(id => !was.has(id) && !triageOf(id));
}

// For each queue item, the items further back that have a higher class.
export function outranked(queue, triageOf) {
  const rank = id => { const t = triageOf(id); return t ? CLASSES.indexOf(triageClass(t)) : null; };
  const out = {};
  queue.forEach((id, i) => {
    if (rank(id) === null) return;
    const higher = queue.slice(i + 1).filter(x => rank(x) !== null && rank(x) < rank(id));
    if (higher.length) out[id] = higher;
  });
  return out;
}
