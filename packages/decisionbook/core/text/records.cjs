// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. One record on one line, as every text of this package writes it; each value goes through kit's clip, so a
// committed value forges no line.
const { person: { isAiName }, receive: { askNow }, text: { lines: { filled, counted } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { records: shown }, shortCommit } = require('../../contracts/codes.cjs');
const { ASKED, UNANSWERED, questionState, questionsIn, isReplaced, hasWords } = require('../../contracts/line.cjs');
const { planFile } = require('../../contracts/shapes.cjs');
const { dayHere, momentHere } = require('../../base/time.cjs');
const { isWaivable, keptWhy } = require('../level.cjs');

// who signed a record, as a text says it: the name it carries; a line a teammate committed by git's name of them (steps/teammate's mark)
const deciderOf = (by, author = null) => (isAiName(by) ? WORDS.theAi : shown.by(author ?? by));
// whose words a human's decision carries: the one who answered, where the record relays or copies an answer, else the one who signed it
const speakerOf = (d) => (d.saidBy ? shown.by(d.saidBy) : deciderOf(d.by, d.author));
/** Whose a decision is, as every text says it: who decided (of someone else's answer, that one, then who relayed it or the AI), then
 * where the words are and the prompt the person allowed for them, when the record says. */
function whoseOf(d) {
  const by = deciderOf(d.by, d.author);
  const who = d.saidBy ? filled(WORDS.whoseRelayed, { who: shown.by(d.saidBy), by }) : by;
  return [who, d.source && shown.source(d.source), d.confirmed && shown.text(d.confirmed)] // confirmed: as core/whose wrote it, filled
    .filter(Boolean).join(', ');
}
/** What was decided, in a reader's own clips: a person's as their words, beside them the value an AI wrote of those, marked as its reading;
 * one with no words, its value. */
const decidedAs = (d, { said, value }) => (!hasWords(d) ? value(String(d.value))
  : `"${said(d.said)}"${d.said === d.value ? '' : filled(WORDS.readAs, { value: value(String(d.value)) })}`);
// a decision's age as every item handed says it: its day (not where its plan's line says `planDay`), who kept it since and when
const agedOf = (d, planDay = null) => `${d.at && dayHere(d.at) !== planDay ? `, ${dayHere(d.at)}` : ''}${d.kept
  ? filled(WORDS.keptBy, { who: deciderOf(d.kept.by, d.kept.author), day: dayHere(d.kept.at) }) : ''}`;

/** By what a decision was replaced: that decision, whose it is (who said it, who relayed it), when, their sentence; '' where none. */
const replacedBy = (d, { at, said, ...whose } = d.replaced || {}) => (d.supersededBy
  ? filled(WORDS.replacedByWhom, { ref: shown.supersededBy(d.supersededBy), whose: whoseOf(whose), day: dayHere(at),
    said: said ? `: "${shown.quote(said)}"` : '' }) : '');

/** What a draft's decision replaces once READY, and what a person's answer keeps; '' where neither. */
const pendingOf = (d) => `${d.replacing?.length ? filled(WORDS.replacesPending, { refs: shown.replacing(d.replacing.join(', ')) }) : ''}${
  d.keeps?.length ? filled(WORDS.keepsRefs, { refs: shown.keeps(d.keeps.join(', ')) }) : ''}`;

/** One line of a conflict: where it is in the file, whose it is (and whose answer was relayed), their words, the value, its source. */
const rivalLine = (o, many) => filled(WORDS.rivalLine, { line: o.line, of: many ? filled(WORDS.rivalOf, { plan: o.plan }) : '',
  by: whoseOf(o), said: shown.said(o.said ?? ''),
  value: o.said === o.value ? '' : filled(WORDS.rivalValue, { value: shown.value(String(o.value)) }) });
/** What every reader says in place of a decision in a conflict: each line in file order, none holding, the way out (the person's word). */
function rivalText({ lines, refs, plans }) {
  const many = plans.length > 1; // a conflict across plans: each line says its plan
  const keys = [...new Set(lines.map((o) => `"${shown.key(o.key)}"`))].join(WORDS.orWord);
  // where this person's answer goes: a plan of it where no teammate's line stands (steps/teammate refuses writing over one), else a new one
  const free = plans.filter((plan) => !lines.some((o) => o.plan === plan && o.author));
  const place = free.length === plans.length ? ''
    : filled(WORDS.rivalsPlace, { plans: free.map((plan) => `${plan}${WORDS.orWord}`).join('') });
  return filled(WORDS.rivals, { n: lines.length, where: many ? WORDS.rivalsAcross : WORDS.rivalsHere, refs: JSON.stringify(refs), keys,
    place, file: planFile(many ? '<plan>' : plans[0]), lines: lines.map((o) => rivalLine(o, many)).join('; ') });
}

/** A record on one line in a reader's `form` ({ head, line }, with that reader's own clips): in a conflict, its head and what every
 * reader says of a conflict in place of its value; else the form's line (`context`: what that form reads beside the record). The list
 * a line stands in adds its mark. */
const lineAs = (record, form, context) => (record.conflict ? `${form.head(record)} ${rivalText(record.conflict)}`
  : form.line(record, context));

/** A decision as show, a node and why say it: a person's own sentence beside the value an AI wrote of it, after its state, so a long
 * one hides no replacement. */
const DECISION_SHOWN = {
  head: (d) => `${shown.key(d.key)}${d.scope ? ` [${shown.scope(d.scope)}]` : ''}`,
  line: (d) => {
    const theirs = hasWords(d) && d.said !== d.value ? `; ${speakerOf(d)}: "${shown.said(d.said)}"` : '';
    const said = filled(WORDS.decisionSaid, { value: shown.value(d.value), why: shown.why(d.why), who: whoseOf(d) });
    const conflict = `${pendingOf(d)}${d.meets.length ? filled(WORDS.alsoIn, { refs: shown.meets(d.meets.join(', ')) }) : ''}`;
    const touched = Number.isInteger(d.touched) ? filled(WORDS.touchedSince, { n: d.touched }) : '';
    return `${DECISION_SHOWN.head(d)} = ${said} ${d.state}${isReplaced(d) ? replacedBy(d) : ''}${conflict}${theirs}${touched}`;
  },
};

/** A settled decision as a new session reads it: a person's as their sentence, the AI's as no one's. */
const DECISION_SETTLED = {
  head: (d) => shown.key(d.key),
  line: (d) => {
    const replaced = d.supersededBy ? filled(WORDS.settledReplaced, { by: replacedBy(d) }) : '';
    const conflict = `${replaced}${d.meets.length ? filled(WORDS.alsoIn, { refs: shown.meets(d.meets.join(', ')) }) : ''}`;
    if (!hasWords(d)) return filled(WORDS.settledAssumed, { key: shown.key(d.key), value: shown.valueAlone(d.value), why: shown.why(d.why),
      who: whoseOf(d), aged: agedOf(d), conflict });
    return `${shown.key(d.key)} = ${decidedAs(d, shown)}; ${whoseOf(d)}${agedOf(d)}${conflict}`;
  },
};

/** What the research found, with where: what was read here, then what a source the team named answered. */
const findingLines = ({ research, looks }) => [...research, ...looks.filter((look) => look.answer).map(({ answer, source, ref }) => (
  { answer, source: [source, ref].filter(Boolean).join(', ') }))]
  .map((r) => `- ${shown.answer(r.answer)}${r.source ? ` (${shown.findingSource(r.source)})` : ''}`);
/** A look in a source, or the person's word to go on without it, in a line. */
function lookLine({ source, state, asked, answer, ref, observed, by, said }) {
  const id = shown.key(source);
  if (said) return filled(WORDS.sources.leftOut, { id, by: deciderOf(by), said: shown.quote(said) });
  return observed ? filled(WORDS.sources.unused, { id, state, observed: shown.text(observed) })
    : filled(WORDS.sources.looked, { id, state, asked: shown.text(asked), answer: shown.answer(answer), ref: ref ? ` (${shown.source(ref)})` : '' });
}

function stepLine(s) {
  const after = s.after === null ? '' : filled(WORDS.stepAfter, { order: s.after });
  return filled(WORDS.stepLine,
    { order: s.order, file: shown.file(s.file), after, change: shown.change(s.change), verify: shown.verify(s.verify) });
}

/** A gap item a plan recorded: how it was closed (evidence, asked, na), its text and what it cites. */
function gapLine(g) {
  const question = g.q ? ` ${shown.q(g.q)}` : '';
  const source = g.source ? ` (${shown.source(g.source)})` : '';
  const run = g.run ? filled(WORDS.gapRun, { run: shown.run(g.run) }) : '';
  return filled(WORDS.gapLine, { gap: g.gap, status: g.status, question, text: shown.text(g.text), source, run });
}

function linkLine(l) {
  const why = l.why ? `: ${shown.linkWhy(l.why)}` : '';
  return `- ${shown.from(l.from)} ${shown.rel(l.rel)} ${shown.to(l.to)}${why}`;
}

/** What a reader adds to a question the person put off (contracts/line questionState): who put it off, in which words (`later`), and what
 * the work goes on with meanwhile (`assumed`), the AI's. */
const putOffSaid = (later, assumed = null) => (later ? filled(WORDS.putOff, { by: deciderOf(later.by), said: shown.quote(later.said),
  assumed: assumed ? filled(WORDS.putOffAssumed, { text: shown.text(assumed.text) }) : '' }) : '');
/** The questions whose work goes on an assumption, to be told to the person before their yes and by a plan made READY. -> [line] | [] */
function assumedLines(view) {
  const lines = questionsIn(view, [ASKED.assumed]).map((q) => [q, questionState(view, q)])
    .map(([q, { later, assumed }]) => filled(WORDS.assumedNow, { q: shown.q(q.q), question: shown.question(q.text),
      text: shown.text(assumed.text), said: shown.quote(later.said) }));
  return lines.length ? [WORDS.assumedTell, ...lines] : [];
}
const openQuestionText = (view, q, { later, assumed } = questionState(view, q)) => `${shown.q(q.q)}: ${shown.question(q.text)}${
  putOffSaid(later, assumed)}`;
const openQuestionLines = (view) => questionsIn(view, UNANSWERED).filter((q) => !q.to).map((q) => `- ${openQuestionText(view, q)}`);

/** Where a question stands on Team (steps/teammate parkedWaiting): nobody has it, and why; or who has it since when, or who answered it. */
function onTeamSaid({ unsent, sent }) {
  if (unsent) return filled(WORDS.parkedUnsent, { why: shown.unsent(unsent) });
  return sent ? filled(WORDS.parkedSent[sent.state], { to: shown.parkedWith(sent.to.join(', ')), since: momentHere(sent.at),
    by: shown.by(sent.by ?? '') }) : '';
}
/** A question that waits with someone on the team (steps/teammate parkedWaiting), as every reader says it: whom it waits for (marked
 * where that is the person working here), the teammate who asked it where another clone did, its words and where that one is named. */
const parkedText = (r) => `${shown.q(r.q)}${filled(WORDS.forIt, { it: shown.parkedWith(r.to) })}${r.mine ? WORDS.parkedHere : ''}${r.author
  ? filled(WORDS.parkedAsked, { by: shown.by(r.author) }) : ''}${onTeamSaid(r)}${putOffSaid(r.later)}: ${shown.parked(r.text)}${r.source
  ? filled(WORDS.parkedFrom, { source: shown.source(r.source) }) : ''}`;
/** Those questions, each with its plan, said at every session start of every clone that holds the plan: first the ones nobody has, then the
 * ones that wait, each under its heading. */
const parkedLines = (rows) => [[WORDS.unsentAll, rows.filter((r) => r.unsent)], [WORDS.parkedWith, rows.filter((r) => !r.unsent)]]
  .flatMap(([heading, list]) => (list.length ? [heading, ...list.map((r) => `- ${r.id} ${parkedText(r)}`)] : []));
/** Of the questions recorded now: that Team sends those of `goes` by itself, and why it cannot send each of `unsent`. -> [line] */
const teamSendsLines = ({ goes, unsent }) => [...(goes.length ? [filled(WORDS.teamSends, { what: goes.map((q) => shown.q(q)).join(', ') })] : []),
  ...unsent.map(({ q, why }) => filled(WORDS.teamCannot, { q: shown.q(q), why: shown.unsent(why) }))];
/** Said once behind every list of `rows`: that Team sends those not sent yet by itself (`goes`), and of those a colleague has (`sent`) the
 * one call that asks for an answer now. -> [line] */
function teamLines(rows) {
  const plans = [...new Set(rows.filter((r) => r.sent).map((r) => r.id))];
  return [...(rows.some((r) => r.goes) ? [filled(WORDS.teamSends, { what: WORDS.teamDue })] : []),
    ...(plans.length ? [askNow(plans.length > 1 ? WORDS.teamPlan : plans[0])] : [])];
}

/** The records that changed the plan after the person saw it: a count and their kinds, or nothing. */
function amendedText(kinds) {
  if (!kinds.length) return '';
  return filled(WORDS.amendedAfter, { n: kinds.length, kinds: shown.kinds([...new Set(kinds)].join(', ')) });
}
/** The person's yes as a list of one line, or of none when the plan holds no yes. */
function confirmLines(confirm, amended = []) {
  if (!confirm) return [];
  // a line no receipt here backs: hand-added, or another machine's
  const unverified = confirm.here === false ? ` ${WORDS.yesUnverified}` : '';
  return [filled(WORDS.confirmedBy,
    { by: shown.by(confirm.by), said: shown.quote(confirm.said), unverified, amended: amendedText(amended),
      request: confirm.request ? filled(confirm.open.length ? WORDS.requestYes.started : WORDS.requestYes.shown,
        { at: confirm.request, q: shown.q(confirm.open.join(', ')) }) : '' })];
}

/** Who else a plan affects, as it says (core/rubric affectsOf), in the one line (`words`) a reader hands on; none said: no line. */
const affectsLines = (words, affects = []) => (affects.length
  ? [filled(words, { affects: affects.map((text) => shown.said(text)).join('; ') })] : []);
function assumptionLine(a) {
  const question = a.q ? filled(WORDS.forIt, { it: shown.q(a.q) }) : '';
  return `- ${shown.text(a.text)} (${shown.why(a.why)})${question}`;
}

/** What a close recorded as the plan's own, as `close` and `show` count it. */
const shippedCounts = (c) => filled(WORDS.shippedCounts, Object.fromEntries(Object.entries(WORDS.shippedUnits)
  .map(([field, unit]) => [field, counted(c[field].length, unit)])));

/** The commits a close could not tell whose they are, as `close` and `show` say them; none: ''. */
const unsureCommits = ({ unsure = [] }) => (unsure.length
  ? filled(WORDS.closeUnsure, { commits: unsure.map((c) => `${shortCommit(c.sha)} ${shown.text(c.subject ?? '')}`.trimEnd())
    .join(', ') }) : '');

/** A plan's promise link, as the write, READY and show say it. */
const planPromiseLine = (link) => filled(WORDS.promisePlan, { line: link.why, from: link.source });

/** The level in force and why: as proposed with what keeps it there, or how code moved it, with the signals behind that. */
function levelLine(level) {
  // the policy decided it
  const left = level.left.length ? `; ${filled(WORDS.riskLeft, { areas: shown.signals(level.left.join(', ')) })}` : '';
  if (!level.code) return filled(WORDS.levelIs, { level: WORDS.levels[level.level], why: `${keptWhy(level)}${left}`, waive: '' });
  const signals = level.signals.length ? `: ${shown.signals(level.signals.join(', '))}` : '';
  const proposed = filled(WORDS.levelProposed, { level: WORDS.levels[level.proposed], short: shortOf(level.code), signals });
  const waive = isWaivable(level) ? WORDS.levelWaive : '';
  return filled(WORDS.levelIs, { level: WORDS.levels[level.level], why: `${proposed}${left}`, waive });
}

module.exports = { deciderOf, whoseOf, decidedAs, agedOf, replacedBy, rivalText, lineAs, DECISION_SHOWN, DECISION_SETTLED, findingLines,
  lookLine, stepLine, gapLine, linkLine, openQuestionText, openQuestionLines, assumedLines, putOffSaid, onTeamSaid,
  parkedText, parkedLines, teamSendsLines, teamLines, amendedText, confirmLines, affectsLines, assumptionLine, shippedCounts, unsureCommits,
  planPromiseLine,
  levelLine };
