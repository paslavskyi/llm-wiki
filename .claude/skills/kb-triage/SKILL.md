---
name: kb-triage
description: Use BEFORE proposing, recommending or queueing any task, fix or follow-up to the owner, and when the owner asks to score a task, says "оціни задачу", "яке місце в черзі", "що важливіше", or disputes a score. Scores the task on the agreed scale and names its hypothetical place in the plan.
---

# kb-triage — score a task and place it

Every task that reaches the owner comes with points and a place. Points give a
class; the place inside the class is a judgement. The owner settles the order.

## 1. Does it need a score?
Yes: a task of its own — a defect, a feature, research, a debt worth its own change.
No: a step of work already agreed, a fix inside a change still in review, a question.

## 2. Points

**`kind: defect`** — something works wrong. Score = frequency + impact + silent.

| Field | Points |
|---|---|
| `frequency` — how often a user would hit it in real use | 3 on ordinary use, nearly always · 2 on ordinary use, sometimes · 1 rare · 0 extremely rare or theoretical |
| `impact` — what it costs, after the cheapest recovery | 3 security, or data lost that cannot be restored cheaply · 2 wrong result or broken feature · 1 degraded, or lost but easy to redo · 0 cosmetic |
| `silent` | +1 when nothing tells the user it happened |
| `evidence` (no points) | `measured` · `code` (read, not run) · `assumed` |
| `floor` (optional) | `security` or `fabrication`: never below P1 (fabrication = the product shows something that is not true) |
| `urgent` (optional) | why it cannot wait: a live leak, invented data already shipped, the main flow blocked → P0 |

- A defect proven by forcing it is `measured`, not frequent. Ask what must
  coincide for it to happen by itself.
- Count how often it does harm, not how often the code runs: a leak only a second
  user could read is 0–1 while there is one user.
- A function used once per installation (migration, setup) gets at most 2.
- `assumed`, or `code` with a class that hangs on it: the first step of the task
  is to measure, and the answer says so.

**`kind: work`** — something new, or research. Score = value + unblocks.

| Field | Points |
|---|---|
| `value` | 3 the active goal is not reached without it · 2 moves a goal of the plan (`goal: GOAL-…` required) · 1 convenience · 0 no goal |
| `unblocks` | 2 a stage or several tasks · 1 one task · 0 none |
| `size` (no points) | S one PR · M 2–3 PRs · L more: split it, or score its first step |

**Class** (derived, never stored): P0 urgent → now · P1 ≥ 4 → next in its
lane · P2 2–3 → with other work in the same place · P3 ≤ 1 → backlog, or do not
do it. Defects and work share classes; their points are not comparable
beyond the class.

Both kinds: `by: agent|owner` (`agent` = you), `why` — one or two sentences in
the KB language.

## 3. Place
Run `npm run plan -- show` and compare with neighbours in the **same lane**
(the repository, team or person that would do the work; `CLAUDE.md` may name
them). Inside a class, in this order:
1. dependencies, and the stage of the current plan;
2. security before broken, broken before degraded;
3. work in the same files goes together;
4. smaller first.

Defects of P2 and P3 normally get no place in the queue: name the work that will
carry them, or say "do not do". A goal or a container without named work is not a
task: score its first step. Never move other items to make the score fit; name the
disagreement instead.

## 4. Answer (owner's language, no field names or note ids without their titles)
1. Class and score in bold.
2. Table: component · points · why.
3. What is shaky: the point you are least sure of, and the class if it changes.
4. Hypothetical place: after what, before what, why — or what carries it, or
   "not doing it".
5. One question, when the decision is the owner's.

Several tasks at once: one table, a row per task, shaky points named below it.

## 5. Store
When the task has or gets a note:

```
echo '{"kind":"defect","frequency":1,"impact":2,"silent":false,"evidence":"code","by":"agent","why":"…"}' | npm run -s triage -- set RISK-000
```

- The owner's correction wins: store the points they mean with `by: owner`, put
  their reason in `why`, and do not argue it again without new facts.
- New facts (a measurement, a release) → score again, and say what changed.
- The plan command refuses an unscored id entering the queue or work. Score it;
  never work around the refusal.
- The queue order changes only on the owner's word, through `kb-plan`.
