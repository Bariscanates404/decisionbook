// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What the finding verbs answer: a finding kept and the next step at once, one finding with what its evidence proves, the list,
// a file kept, one try's result, the issue built with the commands that would open it, the issue checked, the page written, the HUD switch.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortDigest } = require('../../contracts/codes.cjs');
const { evidenceCounted } = require('../evidence.cjs');

const W = WORDS.bug;

const bugAddedText = (o) => [filled(W.added, o), filled(W.addedNext, o)].join('\n');

function bugShownText({ plan, record: b, folder, problems, refused, unread = [] }) {
  const tried = b.verified && filled(W.shownTried, { ...b.verified, reason: b.verified.reason ? `: ${b.verified.reason}` : '' });
  const counted = evidenceCounted(b);
  // why a file does not count, said beside it: a screenshot no run took, or one a run took that could not be read here
  const inert = (one) => (counted.includes(one) ? '' : (unread.includes(one.sha256) && W.shownUnread) || W.shownInert);
  return [filled(W.shownHead, { ...b, state: b.outcome.state, plan }), tried || W.shownUntried,
    ...b.evidence.map((one) => filled(W.shownFile, { ...one, file: `${folder}/${one.file}`, step: one.step ? `, step ${one.step}` : '' })
      + inert(one)),
    ...(problems.length ? [W.shownProblems, ...problems.map((one) => `  ${one}`)] : [W.shownHolds]), ...refused.map((one) => one.why)].join('\n');
}

const bugListText = ({ found, refused }) => [filled(W.listHead, { count: found.length }),
  ...found.map(({ plan, bug }) => filled(W.listLine, { ...bug, state: bug.outcome.state, plan })),
  ...refused.map((one) => one.why)].join('\n');

const evidenceKeptText = ({ file, bug, row }) => filled(W.kept, { file, bug, kind: row.kind, bytes: row.bytes,
  sha: shortDigest(row.sha256) });

const bugTriedText = (o) => filled(W.tried[o.result], o);

const issueBuiltText = (o) => [filled(W.issue.built, o), '', `# ${o.title}`, '', o.body.trimEnd(), '', W.issue.commands, ...o.commands,
  ...(o.skill ? [] : [W.issue.skillUnloaded])].join('\n');

function issueCheckedText(o) {
  if (o.waived) return filled(W.check.waived, { ...o, words: o.waived });
  if (!o.problems.length) return filled(W.check.holds, o);
  return [filled(W.check.unfit, o), ...o.problems.map((one) => `  ${one}`), `  ${o.why}`].join('\n');
}

const bugsPageText = ({ file, count, refused }) => [filled(W.page, { file, count }), ...refused.map((one) => one.why)].join('\n');

const hudText = (o) => [...(o.set ? [filled(W.hudSet, { word: o.on ? 'on' : 'off' })] : []), o.on ? filled(W.hudOn, o) : W.hudOff].join('\n');

module.exports = { bugAddedText, bugShownText, bugListText, evidenceKeptText, bugTriedText, issueBuiltText, issueCheckedText, bugsPageText,
  hudText };
