// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// the plan pack of a work's area, by the cards' walk (steps/area) and core/pack's text; said at a task prompt told to plan, and by hand
// (`decisionbook plan`).
const { awaitedOrRefused } = require('../base/refusal.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { says: { related: { cards: RELATED_CARDS } } } = require('../contracts/bounds.json');
const { absentLines } = require('../core/text/recall.cjs');
const { openLines, planUnread } = require('../core/text/open.cjs');
const { packOf } = require('../core/pack.cjs');
const { untouchedOf } = require('../core/recall.cjs');
const { openPlan } = require('../core/web.cjs');
const { workFiles, namedFiles, areaOf } = require('./area.cjs');
const { sessionRead, sessionAdd, ruleOwed } = require('./here.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { researchWhere } = require('./host.cjs');
const { groundingFor, gapFor } = require('./grounding.cjs');
const { withAuthors } = require('./teammate.cjs');
const store = require('./store.cjs');
const { branchWork } = require('./closing.cjs');
const { openItems } = require('./touch.cjs');
const { pinStanding } = require('../core/pins.cjs');
const { pinnedLines } = require('../core/text/contract.cjs');
const { pinsHere, receiptsHere } = require('./relied.cjs');

/** The earlier plans of the work `text` names (its files and its words) and the files the session touched and the branch changed, the best
 * RELATED_CARDS as the walk ranks them, each with what it built and why it was picked; `named`: its files; `absent`: what was not found. */
async function areaFor(io, { text, session, unreadSaid }) {
  const { branch, web } = await branchWork(io);
  const files = await workFiles(io, web, { text, session, branch });
  const { cards, n } = await areaOf(io, web, { files, text, branch }, RELATED_CARDS);
  const viewOf = (card) => ({ ...web.views.find((v) => v.id === card.id), built: card.built ? card.built.files : [], picked: card.picked });
  const packed = cards.slice(0, RELATED_CARDS).map(viewOf);
  const lines = Map.groupBy(await withAuthors(io, packed.flatMap((v) => v.decisions)), (d) => d.plan); // the pack says whose each is
  const views = packed.map((v) => ({ ...v, decisions: lines.get(v.id) ?? [] }));
  const plan = openPlan(web, branch)?.id ?? null;
  return { files, named: namedFiles(io, text), n, views,
    pinned: pinnedLines(pinStanding(pinsHere(io), files, receiptsHere(io).of(plan)), plan), // the pins on these files; nothing is read
    open: openLines({ ...await openItems(io, web), ...(unreadSaid && { unread: [] }) }),
    absent: absentLines({ found: cards.length, untouched: untouchedOf(web, files) }) }; // a plan not read is an open item
}

/** The pack; a record that later uses one of its plans is linked to it as read through `door`; `unreadSaid`: the plans not read were named
 * already. A coded failure of the walk packs no earlier plan, counted in n (recallUnread), and says the plans could not be read, with its
 * code. -> { pack, grounding: what the sources the team named say to this work (null: none), gap: that nobody named one (null: answered),
 * n } */
async function packFor(io, { text, session, door, unreadSaid = false }) {
  // never "no record here": none was read
  const unread = ({ code }) => ({ files: [], named: [], views: [], pinned: [], n: { recallUnread: 1 },
    absent: absentLines({ unread: [{ why: planUnread('walk', { file: planFile('*'), code }).detail }] }) });
  const area = await awaitedOrRefused(() => areaFor(io, { text, session, unreadSaid }), unread);
  const first = await researchWhere(io, text);
  const { views, files: seeds, named, absent, open } = area;
  const policy = store.readPolicy(io);
  const packed = packOf({ views, seeds, named, policy, first, absent, open, session });
  const pack = { ...packed, text: [packed.text, ...area.pinned].join('\n') };
  sessionRead(io, session, pack.ids, door);
  if (pack.refs.length) sessionAdd(io, session, { t: ROW.packed, refs: pack.refs }); // a file card of this session does not say them again
  const grounding = await groundingFor(io, { text, files: named, level: packed.level });
  return { pack, grounding, gap: gapFor(io, policy.config, session), n: { ...area.n, packed: 1, packChars: pack.text.length } };
}

// `decisionbook plan <path|words>`: read-only; none named, what the branch changed
async function planPack({ rest }, io) {
  const { pack, grounding, gap, n } = await packFor(io, { text: rest.join(' '), session: io.session ?? null, door: 'related' });
  return { out: { text: [pack.text, ...[grounding, gap].filter(Boolean), ...ruleOwed(io)].join('\n'), ids: pack.ids }, code: 'plan-shown', n };
}

module.exports = { packFor, planPack };
