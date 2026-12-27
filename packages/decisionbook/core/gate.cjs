// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The gate's ladder for one write (ADR I-5, I-15, I-28), the first rung that holds answering: protection taken away is the person's;
// unprotected allows; a draft file is never guarded; a file no open plan names is denied; a draft holds back its files; READY is the
// freeze: its session (`ours`) writes inside it in silence, another task is denied, a file outside is asked. Verbs: contracts/verdicts.
const { isDangerPath, higher } = require('../contracts/rubric.cjs');
const { verdictBy, personsOnly, ladder, firstHeld } = require('../contracts/verdicts.cjs');
const { paths: { inStore } } = require('@atlasbound/kit');
const { globCovers } = require('../base/glob.cjs');
const { scopeOf, seenLinks, seenView, dangerSince } = require('./fold.cjs');
const { planLevel } = require('./level.cjs');
const { yesTakenBack } = require('./ready.cjs');
const { pinsUnread, pinsMoved, termsUnnamed } = require('./pins.cjs');
const { gateReason, everyReason, draftWhy, outsideWhy, outgrownWhy, elsewhereWhy, otherTaskWhy, conflictWhy } = require('./text/gate.cjs');
const { lostLine, unreadOurs } = require('./text/open.cjs');
const { pinsHeldWhy } = require('./text/contract.cjs');
const { refOf } = require('../contracts/shapes.cjs');
const { methodMoved, modelBelow, skillUnloaded, huntSkillOf, huntSkillUnloaded } = require('./method.cjs');
const { methodMovedWhy, modelBelowWhy, skillUnloadedWhy, huntUnloadedWhy } = require('./text/method.cjs');

/** Nothing in the product's own store is a file of the person's, whatever a glob covers: the port seals it (STORE_SEALED), and a draft
 * a session hands a verb there is where a plan starts from. */
const isGuarded = ({ protect, danger = [] }, file) => !inStore(String(file))
  && [...protect, ...danger].some((glob) => globCovers(glob, file));

// the level the plan would run at over what the person's yes covers with `file` in it, said in the ask where it is higher
const levelWith = ({ active, file, danger, risk }) => planLevel({ ...seenView(active, [{ rel: 'plans', to: refOf('file', file) }]),
  level: active.level.proposed }, danger, risk).level;
// grown past its READY level by the person's yes (a danger path the AI linked is asked apart, core/ready levelAt)
const outgrown = (active, unseen) => !unseen.length && Boolean(active.confirm) && seenLinks(active).length > active.confirm.after
  && higher(active.level.level, active.ready.level) && active.unmet.length > 0;

// The rungs before any plan is read: nothing protected; a file no glob covers; a plan file an unfinished merge left unread
// here, so none covers the file.
const OPEN = ladder('write', [
  { code: 'gate-off', holds: (at) => !at.protect.length && !at.danger.length },
  { code: 'gate-not-protected', holds: (at) => !isGuarded(at, at.file) },
  { code: 'plan-unmerged', holds: (at) => at.torn?.code === 'plan-unmerged', why: (at) => at.torn.why },
]);

// the plan a write is judged under: the READY plan where it covers the file in a session that works on it, else the newest draft that
// names the file, else the READY plan (another task's, or one the file is outside of)
function heldUnder({ web, branch, file, ours }) {
  const names = (v) => scopeOf(v).some((glob) => globCovers(glob, file));
  const ready = web.views.find((v) => v.state === 'ready' && v.branch === branch);
  if (ready && names(ready) && ours(ready)) return { ready };
  const draft = web.views.filter((v) => v.state === 'draft' && v.branch === branch && names(v)).at(-1);
  return draft ? { draft } : { ready };
}
/** Why no plan covers a file: the branch's draft that names other files (so it is not planned twice). */
function noneWhy({ web, branch }) {
  const other = web.views.filter((v) => v.state === 'draft' && v.branch === branch).at(-1);
  return other ? elsewhereWhy(other) : '';
}
// The rungs of the branch's plans, over the plan the write is judged under (`ready` or `draft`). `gone`: the READY plan's decision
// lost a conflict after it edited: no new edit of the files it names under it. A teammate's lost plan (`author`, steps/touch) holds
// back nothing here: its item is theirs to clear, and the rungs below say what their plan covers for this clone.
const PLANS = ladder('write', [
  { code: 'plan-draft-here', holds: (at) => Boolean(at.draft), plan: (at) => at.draft.id, why: (at) => draftWhy(at.draft) },
  { code: 'plan-lost', holds: (at) => Boolean(at.gone), plan: (at) => at.ready.id, why: (at) => lostLine(at.gone) },
  { code: 'plan-other-task', holds: (at) => Boolean(at.ready) && !at.ours(at.ready), plan: (at) => at.ready.id,
    why: (at) => otherTaskWhy(at.ready) },
  { code: 'record-invalid', holds: (at) => !at.ready && Boolean(at.torn), why: (at) => at.torn.why }, // it may be this work's plan
  { code: 'plan-none', holds: (at) => !at.ready, why: noneWhy },
]);
function underPlans(asked) {
  const { ready, draft } = heldUnder(asked);
  const lost = (one) => one.plan === ready.id && !one.author && one.files.some((glob) => globCovers(glob, asked.file));
  return { ...asked, ready, draft, gone: ready && asked.items.lost.find(lost) };
}

/** What holds a READY plan, one cause per code, in this order: until the person answers, a conflict or their yes taken back; until a
 * record names it, a term a pin read here relies on; until `ready` reads again, a pin not verified here for it or pins other than its
 * READY read (one moved, one newly applies, one applies no more, another clone), and a method other than the one READY bound.
 * `why`: what the cause names in this plan. */
const HELD = ladder('write', [
  { code: 'plan-conflict', holds: (v) => v.decisions.some((d) => d.conflict), why: conflictWhy },
  { code: 'plan-yes-taken', holds: yesTakenBack },
  { code: 'ready-contract-term-unnamed', holds: (v) => termsUnnamed(v).length > 0, why: (v) => termsUnnamed(v).join(', ') },
  { code: 'plan-contract-unread', holds: (v) => pinsUnread(v).length > 0 || pinsMoved(v).length > 0,
    why: (v) => pinsHeldWhy(pinsUnread(v), pinsMoved(v)) },
  { code: 'plan-method-moved', holds: methodMoved, why: methodMovedWhy },
]);
/** Every cause that holds a READY plan, in the ladder's order, with what it names in it (none: []): what the gate answers, and what
 * its trace, a session's start and the inbox name. -> [{ code, why }] */
const heldCauses = (v) => HELD.filter((cause) => cause.holds(v)).map((cause) => ({ code: cause.code, why: cause.why?.(v) }));

// The rungs under the session's own READY plan that nothing holds: a danger path inside it needs the critical level; a plan grown past
// its level covers no edit; a plan no yes on this machine opened is asked about once; a session on a model below its method's build
// floor edits nothing inside it, nor before it loaded a required build skill, nor, where the plan's bug hunt runs, its skill (`session`:
// its model and loads, read once where asked); then inside, a danger path outside, any other outside.
// A path that joined the plan after the person's yes is not inside it until they say yes again: a danger one `unseen`, any other `named`.
const UNDER = ladder('write', [
  { code: 'plan-not-critical', holds: (at) => at.inside && at.hard && at.active.ready.level !== 'critical' },
  { code: 'plan-outgrown', holds: (at) => outgrown(at.active, at.unseen), why: (at) => outgrownWhy(at.active) },
  { code: 'plan-not-here', holds: (at) => !at.trusted(at.active) },
  { code: 'method-model-below', holds: (at) => at.inside && modelBelow(at.active, at.session().model),
    why: (at) => modelBelowWhy(at.active, at.session().model) },
  { code: 'method-skill-unloaded', holds: (at) => at.inside && skillUnloaded(at.active, at.session().skills),
    why: (at) => skillUnloadedWhy(at.active) },
  { code: 'bughunt-skill-unloaded', holds: (at) => at.inside && huntSkillUnloaded(at.active, at.session().skills),
    why: (at) => huntUnloadedWhy(at.active, huntSkillOf(at.active)) },
  { code: 'gate-in-scope', holds: (at) => at.inside },
  { code: 'plan-out-of-scope', holds: (at) => at.hard },
  { code: 'plan-outside', holds: () => true, why: (at) => outsideWhy(at.active, levelWith(at), at.named) },
]);
function underReady(asked, active) {
  const unseen = active.confirm ? dangerSince(active, asked.danger) : [];
  const names = (view) => scopeOf(view).some((glob) => !unseen.includes(glob) && globCovers(glob, asked.file));
  return { ...asked, active, unseen, inside: names(seenView(active)), named: names(active), hard: isDangerPath(asked.danger, asked.file) };
}

/** The causes that answer a write ({ code, plan, why }), the first its verdict's. What only the person may change answers before any
 * rung, with the cause the step hands (`person`, steps/gate: the policy unreadable or narrowed, a guarded folder's file); then the
 * first rung that holds, from the top; under a READY plan that is held, every cause that holds it. */
function causesOf(given) {
  const asked = { ...given, torn: unreadOurs(given.items?.unread ?? [])[0] };
  const open = asked.person ?? firstHeld(OPEN, asked);
  if (open) return [open];
  const at = underPlans(asked);
  const plans = firstHeld(PLANS, at);
  if (plans) return [plans];
  const held = heldCauses(at.ready);
  return (held.length ? held : [firstHeld(UNDER, underReady(asked, at.ready))]).map((cause) => ({ ...cause, plan: at.ready.id }));
}

/** The reason of a verdict that is no allow; a denial of what only the person may allow says what to do where no one is asked. `types`:
 * how it says a command it hands the person (codes shortOf). */
function reasonOf(out, why, types) {
  return gateReason({ code: out.code, file: out.file, why, types, noOne: out.verdict === 'deny' && personsOnly(out.code) });
}

/** The verdict of a write; one that is no allow holds the reason of every cause that answers it, and their codes (`causes`). A contract
 * finding (`forbidden`) refuses what the ladder does not refuse already. */
function gateVerdict(asked) {
  const causes = causesOf(asked);
  const out = verdictBy('write', causes[0].code, { file: asked.file, ...(causes[0].plan ? { plan: causes[0].plan } : {}) }, asked.mode);
  if (out.verdict !== 'deny' && asked.forbidden()) {
    const refused = verdictBy('write', 'contract-finding-code', { file: asked.file });
    return { ...refused, reason: reasonOf(refused, '', asked.types), causes: [refused.code] };
  }
  if (out.verdict === 'allow') return out;
  // the verdict's own reason, then one for every other cause that holds its plan, last why the trust list does not read
  const reasons = causes.map((cause) => reasonOf({ ...out, code: cause.code }, cause.why, asked.types));
  return { ...out, reason: everyReason([...reasons, ...asked.items?.trust ?? []]),
    causes: causes.map((cause) => cause.code) };
}
/** The codes of every cause a verdict answers, each once, as a step's trace row counts them. */
const causeCounts = (out) => Object.fromEntries((out.causes ?? []).map((code) => [code, 1]));

module.exports = { gateVerdict, causeCounts, isGuarded, reasonOf, heldCauses };
