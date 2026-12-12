// triage CLI — set the points of one task without touching the rest of its note.
//   echo '{"kind":"defect",…}' | node tools/triage.mjs set ID
// Fields and scale: .claude/skills/kb-triage/SKILL.md. Does not commit.
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { loadNotes } from '../lib/load-notes.mjs';
import { triageLabel } from '../lib/triage.mjs';
import { writeNote } from './write-note.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const [verb, id] = process.argv.slice(2);
if (verb !== 'set' || !id) {
  console.error("usage: echo '<json>' | node tools/triage.mjs set ID");
  process.exit(2);
}
const notes = await loadNotes(ROOT);
const note = notes.find(n => n.frontmatter.id === id);
if (!note) {
  console.error(`triage: ${id} does not exist in the KB`);
  process.exit(1);
}
let input = '';
for await (const chunk of process.stdin.setEncoding('utf8')) input += chunk;
try {
  const triage = JSON.parse(input);
  if (triage?.goal && !notes.some(n => n.frontmatter.id === triage.goal)) {
    throw new Error(`goal ${triage.goal} does not exist in the KB`);
  }
  await writeNote(ROOT, note.filePath, { frontmatter: { ...note.frontmatter, triage }, body: note.body });
  console.log(`✓ ${id}: ${triageLabel(triage)}`);
} catch (e) {
  console.error(`triage: ${e.message}`);
  process.exit(1);
}
