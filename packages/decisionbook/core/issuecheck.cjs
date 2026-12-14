// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The gates of an issue, as judges: before it opens, whether the session loaded the issue format's skill (the names the host
// showed loaded: a Skill tool call or the person's own /<name>; a text naming it loads nothing); after it opened, the issue as the host
// holds it (the JSON of `gh issue view <n> --json number,title,body,labels`) judged against its finding: the format, the label, each
// evidence link at the commit that holds the file and that commit on the remote, each screenshot shown and each step carrying its own;
// and the person's waiver of that check for an issue they changed by hand: one sentence of their own typed words in the chat that
// names the issue and states it in one of a closed set of forms, never an AI's text, never inside a subagent.
const { text: { lines: { filled } }, said: { halfWidth, tight } } = require('@atlasbound/kit');
const ISSUE = require('../contracts/issue.json');
const { WORDS } = require('../contracts/codes.cjs');
const { issueShots, issueFormatProblems } = require('./bugissue.cjs');

const W = WORDS.bug.check;
// an evidence link as either host writes it: .../blob/<commit>/<path>?raw=true or .../-/raw/<commit>/<path>
const HELD = /\/(?:blob|-\/raw)\/([0-9a-f]{7,64})\/([^?#)\s]+)(?:\?raw=true)?$/u;

/** Whether the session loaded the skill that holds the issue format (`loaded`: the names the host showed it loaded). */
const issueSkillLoaded = (loaded) => loaded.includes(ISSUE.skill);

/** The evidence links of a body (`![...](url)` or `[...](url)` whose path is under `folder`), each with the step it stands under (its
 * line in Steps to reproduce at or after that step's number; elsewhere null) -> [{ image, commit, path, step }]. */
function issueLinksIn(body, folder) {
  let section = null;
  let step = null;
  return String(body).split('\n').flatMap((line) => {
    if (line.startsWith('### ')) [section, step] = [line.slice(4).trim(), null];
    const numbered = /^(\d+)\. /u.exec(line);
    if (numbered && section === 'Steps to reproduce') step = Number(numbered[1]);
    return [...line.matchAll(/(!?)\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/gu)].map(([, bang, url]) => ({ bang, held: HELD.exec(url) }))
      .filter(({ held }) => held && decodeURIComponent(held[2]).startsWith(`${folder}/`))
      .map(({ bang, held }) => ({ image: bang === '!', commit: held[1], path: decodeURIComponent(held[2]), step }));
  });
}

/** The evidence links of `issue`'s body under `folder` (the finding's evidence folder): what the step asks git of, each by its commit. */
const issueLinks = (issue, folder) => issueLinksIn(String(issue.body ?? ''), folder);

/** Every way `issue` as the host holds it is not the issue of finding `bug`; [] when it is. `at`: { folder (its evidence folder),
 * linked(link): why the commit a link names does not show the file as kept (it holds no such file, another file than the one kept, or
 * no remote branch holds it), null where it does: git's own word on each link, never a compare of commit names }. */
function issueCheckProblems(issue, bug, at) {
  const body = String(issue.body ?? '');
  const labels = (issue.labels ?? []).map((label) => (typeof label === 'string' ? label : label?.name));
  const links = issueLinks(issue, at.folder);
  const kept = new Set(bug.evidence.map((one) => `${at.folder}/${one.file}`));
  const shown = (file, step) => links.some((one) => one.image && one.path === `${at.folder}/${file}` && (step === undefined || one.step === step));
  return [
    ...issueFormatProblems({ title: issue.title, body }),
    ...(labels.includes(ISSUE.label) ? [] : [filled(W.label, { label: ISSUE.label })]),
    ...[...new Set(links.map((one) => at.linked(one)).filter(Boolean))],
    ...links.filter((one) => !kept.has(one.path)).map((one) => filled(W.notKept, { path: one.path })),
    ...bug.evidence.filter((one) => one.kind === 'screen' && !shown(one.file)).map((one) => filled(W.notShown, { file: one.file })),
    ...bug.steps.flatMap((_, i) => issueShots(bug, i + 1).filter((file) => !shown(file, i + 1))
      .map((file) => filled(W.stepShot, { n: i + 1, file }))),
  ];
}

const WORD_ENDS = /[^\p{L}\p{N}'#]+/u; // what parts a sentence's words: all but letters, digits, an apostrophe and an issue's #
const CASE_ENDING = /^(#\d+)'\p{L}+$/u; // an issue's number with a case ending after an apostrophe (#7'yi) reads as the number
// whether sentence `text` holds waiver form `form` said of issue `number` (the number where the form holds {n}): its words standing
// together in its order, case aside
function formSaid(text, form, number) {
  const read = (one) => tight(halfWidth(String(one))).toLowerCase().split(WORD_ENDS).filter(Boolean).map((word) => word.replace(CASE_ENDING, '$1'));
  const words = read(text);
  const want = read(filled(form, { n: number }));
  return words.some((_, i) => want.every((word, k) => words[i + k] === word));
}
/** The waiver forms of issue `number` as a person reads them, each in quotes. */
const waiverForms = (number) => ISSUE.waiver.forms.map((form) => `"${filled(form, { n: number })}"`).join(', ');

/** Whether the person's own words waive the check of issue `number`: `said`, the sentences typed in this chat SINCE that issue opened
 * (the caller hands no earlier word: a number in a task's words is no waiver of an issue that did not exist yet), each { by: person |
 * ai, text }; `subagent`, whether the judge runs inside one. A sentence waives only where it holds one of the closed set of waiver
 * forms (contracts/issue.json), each of which holds the issue's own number: a statement that they changed that issue themselves or
 * accept it as it is. A sentence that names the issue beside other words of a form (a complaint about it after they changed
 * something else) waives nothing; a question never does. -> { waived: true, words } | { waived: false, why } */
function issueWaived({ number, said, subagent }) {
  if (subagent) return { waived: false, why: W.waiver.subagent };
  const names = new RegExp(`#${number}(?!\\d)`, 'u');
  const naming = said.filter((one) => names.test(halfWidth(one.text)));
  const own = naming.filter((one) => one.by === 'person');
  if (!own.length) return { waived: false, why: naming.length ? W.waiver.notPerson : filled(W.waiver.none, { number }) };
  const states = ({ text }) => !halfWidth(text).trim().endsWith('?') && ISSUE.waiver.forms.some((form) => formSaid(text, form, number));
  const stated = own.filter(states).at(-1);
  return stated ? { waived: true, words: stated.text.trim() }
    : { waived: false, why: filled(W.waiver.unsaid, { number, forms: waiverForms(number) }) };
}

module.exports = { issueSkillLoaded, issueLinks, issueCheckProblems, issueWaived };
