// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The issue a reproduced finding becomes, built from its record alone (contracts/issue.json): the title, then the summary, the
// environment with links to the commit and branch, the numbered steps each with its screenshots right under it, expected, actual,
// control, the in-app evidence collapsed, the links for fast navigation and a meta line; every evidence file linked at the commit that
// holds it. And the ONE format judge of an issue's text, run on the body before it is opened and on the issue as the host holds it after.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const ISSUE = require('../contracts/issue.json');
const { BUG, bugIdsIn } = require('../contracts/bug.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { WORDS, issueCommit } = require('../contracts/codes.cjs');
const { citedPlace } = require('../base/words.cjs');
const { hostLink } = require('./link.cjs');

const META = '<sub>'; // the last line of a body opens with it: its meta line in small print
const W = WORDS.bug.issue;

/** An issue body's sections by name, each its text between its `### ` heading and the next one. */
const issueSectionsOf = (body) => Object.fromEntries(String(body).split(/^### /mu).slice(1)
  .map((part) => [part.split('\n')[0].trim(), part.slice(part.indexOf('\n') + 1)]));
/** The screenshots of step `n` (1-based) of `bug`: the files the step names and the ones kept for it, screen kind alone. */
const issueShots = (bug, n) => bug.evidence.filter((one) => one.kind === 'screen'
  && ((bug.steps[n - 1].evidence ?? []).includes(one.file) || one.step === n)).map((one) => one.file);

/** The body's environment and links lines: each field the record names, linked where it is a commit, a branch or a file line. */
function issueFacts(bug, { origin, commit, plan }) {
  const env = bug.env ?? {};
  const linked = { commit: (sha) => `[${issueCommit(sha)}](${hostLink(origin, 'commit', { at: sha })})`,
    branch: (name) => `[${name}](${hostLink(origin, 'branch', { at: name })})` };
  const said = (label, field) => env[field] ?? (label === 'Browser' && bug.surface === 'none' ? W.noScreen : null);
  const environment = ISSUE.environment.map(([label, field]) => [label, said(label, field)])
    .filter(([label, value]) => value || ISSUE.needed.includes(label))
    .map(([label, value]) => `- ${label}: ${value ? (linked[ISSUE.environment.find(([l]) => l === label)[1]] ?? String)(value) : W.notGiven}`);
  const lineOf = (ref, { file: path, line } = citedPlace(ref) ?? { file: ref }) => ({ path, line });
  const links = {
    spec: (ref) => `[${ref}](${hostLink(origin, 'line', { at: commit, ...lineOf(ref) })})`,
    code: (ref) => `[${ref}](${hostLink(origin, 'line', { at: env.commit ?? commit, ...lineOf(ref) })})`, decision: String };
  const named = ISSUE.links.filter(([, field]) => bug.links?.[field]).map(([label, field]) => `- ${label}: ${links[field](bug.links[field])}`);
  return { environment, links: [`- Plan: [${plan}](${hostLink(origin, 'line', { at: commit, path: planFile(plan) })})`, ...named] };
}

/** Issue of finding `bug` -> { title, body }; `at`: { origin (core/link originOf), commit (the one that holds the evidence), folder (its
 * evidence folder, as the repository names it), plan (the plan whose records hold it) }. */
function issueOf(bug, at) {
  const link = (file) => hostLink(at.origin, 'evidence', { at: at.commit, path: `${at.folder}/${file}` });
  const shown = new Set(bug.steps.flatMap((_, i) => issueShots(bug, i + 1)));
  const steps = bug.steps.map((step, i) => [`${i + 1}. ${step.text}`, ...issueShots(bug, i + 1).map((file) => `\n   ![${file}](${link(file)})`)]
    .join('\n'));
  const loose = bug.evidence.filter((one) => one.kind === 'screen' && !shown.has(one.file)).map((one) => `![${one.file}](${link(one.file)})`);
  const inApp = bug.evidence.filter((one) => one.kind !== 'screen').map((one) => `- [${one.file}](${link(one.file)}): ${one.kind}`);
  const { environment, links } = issueFacts(bug, at);
  const body = [['Summary', bug.summary ?? bug.title], ['Environment', environment.join('\n')], ['Steps to reproduce', steps.join('\n\n')],
    ['Expected', bug.expected], ['Actual', bug.actual], ['Control', bug.control ?? W.noControl],
    ['Evidence', [filled(W.proof, { how: bug.verified?.how ?? W.notGiven }), ...loose,
      `<details><summary>${inApp.length === 1 ? W.inAppOne : filled(W.inApp, { n: inApp.length })}</summary>\n\n${inApp.join('\n')}\n</details>`]
      .join('\n\n')], ['Links', links.join('\n')]].map(([name, text]) => `### ${name}\n${text}`);
  const meta = filled(W.meta, { id: bug.id, class: bug.class, found: bug.found_by, severity: bug.severity ?? W.severityUnset });
  return { title: bug.title, body: `${[...body, `${META}${meta}</sub>`].join('\n\n')}\n` };
}

/** The visible words of a body: outside the details block, link targets and tags left out. */
const issueWords = (body) => (String(body).replace(/<details>[\s\S]*?<\/details>/gu, ' ').replace(/\]\([^)]*\)/gu, ']')
  .replace(/<[^>]+>/gu, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) ?? []).length;

/** The problems of a body's sections: each there, in order, the needed environment lines said, steps numbered, in-app evidence
 * collapsed. */
function issueSectionProblems(text) {
  const heads = [...text.matchAll(/^### (.+)$/gmu)].map((m) => m[1].trim()).filter((head) => ISSUE.sections.includes(head));
  const sections = issueSectionsOf(text);
  return [
    ...ISSUE.sections.filter((name) => !heads.includes(name)).map((section) => filled(W.judge.section, { section })),
    ...(heads.join('|') === ISSUE.sections.filter((name) => heads.includes(name)).join('|') ? [] : [W.judge.order]),
    ...ISSUE.needed.filter((label) => !new RegExp(`^- ${label}: \\S`, 'mu').test(sections.Environment ?? '')).map((label) => filled(W.judge.env, { label })),
    ...(/^1\. \S/mu.test(sections['Steps to reproduce'] ?? '') ? [] : [W.judge.steps]),
    ...(/<details>[\s\S]*<\/details>/u.test(sections.Evidence ?? '') ? [] : [W.judge.details]),
  ];
}

// whether `line` is a body's meta line: it opens with the finding's id in small print
const metaLine = (line) => bugIdsIn(line).some((id) => line.startsWith(`${META}${id}`));

/** Every way `issue` ({ title, body }) is not an issue of the format; [] when it is one. */
function issueFormatProblems({ title, body }) {
  const text = String(body ?? '');
  const words = issueWords(text);
  const cause = ISSUE.rootCause.filter((phrase) => text.toLowerCase().includes(phrase));
  return [
    ...(!title || /[\n\r]/u.test(title) || title.length > BUG.bounds.title ? [filled(W.judge.title, { max: BUG.bounds.title })] : []),
    ...issueSectionProblems(text),
    ...(words < ISSUE.words.min || words > ISSUE.words.max ? [filled(W.judge.words, { words, ...ISSUE.words })] : []),
    ...cause.map((phrase) => filled(W.judge.cause, { phrase })),
    ...(metaLine(text.trim().split('\n').at(-1)) ? [] : [W.judge.meta]),
  ];
}

module.exports = { issueShots, issueOf, issueFormatProblems };
