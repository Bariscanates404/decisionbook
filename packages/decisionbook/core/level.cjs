// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The level ratchet (ADR I-11): the AI proposes, code decides from what the plan touches, never its words. Hard path: critical,
// never waived; soft signal (risk area, shared consumers) unless waived; the person's own word raises it; a micro that may change what
// someone sees, pays or loses (each but a plan of UNCHANGING_KIND), past MICRO_FILES, on a glob or a shared path is normal unless it
// writes only QUIET_ROLES; none proposed: critical. A policy's `risk` areas are its own.
const { repo: { fileRole }, person: { isAiName }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { LEVELS, higher, HARD_PATHS, RISK_AREAS, areasInForce, UNCHANGING_KIND, MICRO_PATHS, FANOUT_MIN, MICRO_FILES,
  GROWN_FACTOR, GROWN_FLOOR, QUIET_ROLES } = require('../contracts/rubric.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { globsOverlap, globCovers, isGlob } = require('../base/glob.cjs');
const { ofKind, personsDecisions } = require('../contracts/line.cjs');
const { areaNamed } = require('./patharea.cjs');
const { scopeOf } = require('./fold.cjs');

const OUTCOMES = [[(s) => s.below && (s.hard || (s.soft && !s.waived)), 'level-raised'], [(s) => s.below && s.soft, 'level-waived'],
  [(s) => s.rejected, 'level-micro-rejected']];
// the gate's words for each raising signal, and for a level that runs as proposed
const [WHAT, KEPT] = [WORDS.levelWhy, WORDS.levelKept].map((words) => Object.fromEntries(Object.entries(words)
  .map(([name, text]) => [name, filled(text, { max: MICRO_FILES, fanout: FANOUT_MIN, kind: UNCHANGING_KIND })])));
const LEVEL_KEY = 'plan.level'; // the person's own word that this work is of that level
const COUNTS = ['files', 'seen', 'fanout']; // a signal that holds a count, or every file, is one signal however high
const SIZES = ['files', 'seen']; // what tells a small fix from normal work, and nothing above it
const NEVER_WAIVED = ['danger', 'hard']; // the kinds of signal no waiver lowers
function signalsOf(view, danger, risk) {
  const files = scopeOf(view);
  const zone = files.filter((f) => danger.some((z) => globsOverlap(f, z)));
  // its own plan is no shared caller
  const consumers = ofKind(view, 'consumer').filter((c) => !files.some((glob) => globCovers(glob, c.text))).length;
  // a test, fixture or doc counts for nothing among its like, and it names what it covers, no risk area; a glob: its path's role
  const loud = files.filter((f) => !QUIET_ROLES.includes(fileRole(f).role));
  const counted = loud.length ? files : [];
  // what may change something for someone: each such file, but those a READY judged small work, at micro
  const seen = view.kind === UNCHANGING_KIND ? [] : loud.filter((f) => !(view.ready?.level === 'micro' && view.ready.scope?.includes(f)));
  // the loud files named so, `<name>: <path>` each: the risk areas in force (the built-in ones, the policy's own `risk` list), and those
  // that list leaves out
  const inForce = areasInForce(risk ?? null);
  const [area, left] = [inForce, { names: RISK_AREAS.filter((name) => !inForce.names.includes(name)) }].map((asked) => loud
    .flatMap((file) => [areaNamed(file, asked)].filter(Boolean).map((name) => ({ name, said: `${name}: ${file}` }))));
  const held = { danger: zone, hard: files.filter((f) => !zone.includes(f) && HARD_PATHS.some((re) => re.test(f))),
    area: area.map(({ name, said }) => (inForce.own.includes(name) ? `${said}, ${WORDS.riskOwn}` : said)),
    fanout: consumers >= FANOUT_MIN ? [consumers] : [], files: loud.length > MICRO_FILES ? [loud.length] : [],
    glob: counted.filter(isGlob), micro: files.filter((f) => MICRO_PATHS.some((re) => re.test(f))),
    seen: seen.length ? [filled(WORDS.seenKind, { kind: UNCHANGING_KIND })] : [] };
  const saidOf = (kinds) => kinds.flatMap((kind) => held[kind].map((h) => `${WHAT[kind]} (${h})`));
  const hard = saidOf(NEVER_WAIVED);
  const soft = saidOf(['area', 'fanout']);
  const big = saidOf(['files', 'glob', 'micro', 'seen']);
  const names = Object.keys(held)
    .flatMap((kind) => held[kind].map((h) => [COUNTS.includes(kind) ? kind : `${kind} ${h}`, `${WHAT[kind]} (${h})`]));
  return { hard, soft, small: !big.length && !soft.length && !hard.length, big, names, left: left.map((one) => one.said) };
}

/** The level a plan is proposed at -> { proposed, stated: whether anyone proposed one (none: critical), isTheirs?: the person raised it, by
 * their decision of key LEVEL_KEY, above the AI's }. */
function proposedLevel(view) {
  const own = view.level || 'critical';
  const theirs = personsDecisions(view, LEVEL_KEY).at(-1)?.value;
  const isRaised = LEVELS.includes(theirs) && higher(theirs, own);
  return { proposed: isRaised ? theirs : own, stated: Boolean(view.level), ...(isRaised && { isTheirs: true }) };
}
/** -> { proposed, stated, isTheirs? (proposedLevel), level, code: how code moved it (null: it
 * runs as proposed), signals, names, left: the built-in risk areas of its paths that the repository's own list leaves out } */
function planLevel(view, danger, risk) {
  const { hard, soft, small, big, names, left } = signalsOf(view, danger, risk);
  const from = proposedLevel(view);
  const { proposed } = from;
  const asked = proposed === 'micro' && !small ? 'normal' : proposed;
  const said = { below: asked !== 'critical', hard: hard.length > 0, soft: soft.length > 0,
    waived: Boolean(view.waiver) && !isAiName(view.waiver.by), rejected: asked !== proposed };
  const code = OUTCOMES.find(([holds]) => holds(said))?.[1] ?? null;
  return { ...from, level: code === 'level-raised' ? 'critical' : asked, code,
    signals: code === 'level-micro-rejected' ? big : [...hard, ...soft], names, left };
}

/** Why a level code did not move is what it is: none proposed, the person raised it, a frozen plan keeps its READY's (core/ready levelAt),
 * or as proposed. */
const keptWhy = (level) => (!level.stated && KEPT.none) || (level.level !== level.proposed && KEPT.ready) || (level.isTheirs && KEPT.theirs)
  || KEPT[level.level];

/** `now` past `seen`: a higher level, added files past the cap, a new raising signal (SIZES only as a level's why). */
function grownSince(seen, now, danger, risk) {
  const was = planLevel(seen, danger, risk);
  const is = planLevel(now, danger, risk);
  const had = scopeOf(seen);
  const rose = higher(is.level, was.level)
    ? [filled(WORDS.grewLevel, { level: WORDS.levels[is.level], was: WORDS.levels[was.level] })] : [];
  const added = scopeOf(now).filter((file) => !had.includes(file)).length;
  const many = added > Math.max(GROWN_FACTOR * had.length, GROWN_FLOOR) ? [filled(WORDS.grewFiles, { added, held: had.length })] : [];
  const named = is.names.filter(([name]) => (!SIZES.includes(name) || rose.length) && !was.names.some(([held]) => held === name));
  return [...rose, ...many, ...named.map(([, text]) => text)];
}

/** Whether the person's waiver lowers a level: one raised by soft signals alone (a name is its signal's kind, then what holds it). */
const isWaivable = (level) => level.code === 'level-raised' && !level.names.some(([name]) => NEVER_WAIVED.includes(name.split(' ')[0]));

module.exports = { planLevel, grownSince, isWaivable, keptWhy, LEVEL_KEY };
