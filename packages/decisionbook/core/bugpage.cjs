// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The report page of the bug records, made again from the records each time: a card per finding still in play (its title, its plain
// text, its screen shots, full size on a click, its state pills, the words to say to have its issue opened), the precision of the product
// findings tried live, the blocked and the dropped findings, the evidence's size and its pace per year. Light and dark, no file from
// anywhere else, every text escaped.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const W = require('../contracts/bugpage.json');
const BUG = require('../contracts/bug.json');
const { daysBetween, isTime, byTime } = require('../base/time.cjs');
const { pageEsc: esc, pageHref, pageSize } = require('./bugpage.helpers.cjs');
const { evidenceCounted } = require('./evidence.cjs');

const STYLE = [':root{--bg:#f7f7f5;--fg:#1d1d1f;--muted:#5f6368;--card:#fff;--line:#d9d9de;--pill:#eceef2;--say:#1d5fbf}',
  '@media (prefers-color-scheme:dark){:root{--bg:#141416;--fg:#ececf1;--muted:#a1a1aa;--card:#1f1f23;--line:#34343a;--pill:#2b2b31;',
  '--say:#8ab4f8}}', '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}',
  'main{max-width:960px;margin:0 auto;padding:24px 16px}.meta,.id{color:var(--muted)}.line{font-weight:600}',
  '.cards{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr))}',
  '.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 16px;overflow-wrap:anywhere}',
  '.card h3{margin:0 0 4px}.pill{display:inline-block;background:var(--pill);border-radius:999px;padding:0 10px;margin:0 6px 6px 0}',
  '.shots img{width:120px;height:80px;object-fit:cover;border:1px solid var(--line);border-radius:6px;margin:0 8px 8px 0}',
  '.say{color:var(--say)}table{width:100%;border-collapse:collapse;margin-bottom:24px}',
  'th,td{text-align:left;border-bottom:1px solid var(--line);padding:6px;vertical-align:top;overflow-wrap:anywhere}'].join('');

/** The state pills of a record: its outcome, what trying it live gave (none yet: not tried), its class and the step that found it. */
function pagePills(bug) {
  const words = [bug.outcome.state, bug.verified?.result ?? W.unverified, bug.class, bug.found_by];
  return `<p class="pills">${words.map((word) => `<span class="pill">${esc(word)}</span>`).join('')}</p>`;
}

/** A record's screen shots, each a small picture inside a link to the file itself, so a click opens it at full size; a screenshot
 * that does not count (no screen runner's run took it) is named with why, never shown. */
function pageShots({ bug, dir, unread = [] }) {
  const counted = evidenceCounted(bug);
  const shots = counted.filter((item) => item.kind === 'screen');
  const shot = ({ file }) => `<a href="${pageHref(dir, file)}"><img src="${pageHref(dir, file)}" alt="${esc(file)}" loading="lazy"></a>`;
  const inert = bug.evidence.filter((item) => !counted.includes(item))
    .map(({ file, sha256 }) => `<p class="say">${esc(filled(unread.includes(sha256) ? W.inertUnread : W.inert, { file }))}</p>`);
  return `${shots.length ? `<p class="shots">${shots.map(shot).join('')}</p>` : ''}${inert.join('')}`;
}

/** What to say to have the issue of a reproduced product finding opened; an issued one names its issue; any other, nothing. */
function pageSay(bug) {
  if (bug.outcome.state === 'issued') return `<p class="say">${esc(filled(W.issued, { issue: bug.outcome.issue ?? W.dash }))}</p>`;
  if (bug.verified?.result !== 'reproduced' || !BUG.issued.includes(bug.class)) return '';
  return `<p class="say">${esc(W.sayHead)} <code>${esc(filled(W.say, { id: bug.id }))}</code></p>`;
}

/** A finding's card: its title and id, its plain text (the summary, else what happened), its pills, its shots, what to say. */
function pageCard(entry) {
  const { bug } = entry;
  return [`<article class="card" id="${esc(bug.id)}"><h3>${esc(bug.title)}</h3><p class="id">${esc(bug.id)}</p>`,
    `<p>${esc(bug.summary ?? bug.actual)}</p>`, pagePills(bug), pageShots(entry), pageSay(bug), '</article>'].join('');
}

/** Of the product findings tried live, how many were reproduced of those reproduced or dropped, with the blocked ones beside it. */
function pagePrecision(bugs) {
  const product = bugs.filter((bug) => BUG.issued.includes(bug.class));
  const reproduced = product.filter((bug) => bug.verified?.result === 'reproduced').length;
  const judged = reproduced + product.filter((bug) => bug.verified?.result === 'not-reproduced').length;
  const blocked = product.filter((bug) => bug.outcome.state === 'blocked').length;
  return judged ? filled(W.precision, { reproduced, judged, percent: Math.round((reproduced / judged) * 100), blocked })
    : filled(W.precisionNone, { blocked });
}

/** The evidence's whole size and how many files hold it; where the records span a day or more, the size a year at that pace. */
function pageSizeLine(entries) {
  const sizes = entries.flatMap(({ bytes }) => Object.values(bytes ?? {}));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const times = entries.map(({ bug }) => bug).filter((bug) => isTime(bug.at)).sort(byTime);
  const days = times.length > 1 ? daysBetween(times[0].at, times.at(-1).at) : 0;
  const line = filled(W.size, { size: pageSize(total), files: sizes.length });
  return days >= 1 ? `${line} ${filled(W.pace, { size: pageSize((total / days) * 365) })}` : line;
}

/** The blocked findings with what they wait on, and the dropped ones with why; a table with none says so. */
function pageTables(bugs) {
  const tables = [[W.blocked, 'blocked', (bug) => bug.outcome.blocked_on], [W.dropped, 'dropped', (bug) => bug.verified?.reason]];
  return tables.map(([head, state, why]) => {
    const rows = bugs.filter((bug) => bug.outcome.state === state)
      .map((bug) => `<tr><td>${esc(bug.id)}</td><td>${esc(bug.title)}</td><td>${esc(why(bug) || W.dash)}</td></tr>`);
    const columns = head.columns.map((column) => `<th>${esc(column)}</th>`).join('');
    return `<h2>${esc(head.title)}</h2><table><thead><tr>${columns}</tr></thead><tbody>${
      rows.length ? rows.join('') : `<tr><td colspan="3">${esc(W.noRows)}</td></tr>`}</tbody></table>`;
  }).join('\n');
}

/** The whole page (`bugs`: [{ bug, dir: its folder as the page links it, bytes: evidence file -> size }], `now`: when it is made). */
function bugsPage({ bugs, now }) {
  const records = bugs.map((entry) => entry.bug);
  const shown = bugs.filter(({ bug }) => !['dropped', 'blocked'].includes(bug.outcome.state)).sort((a, b) => byTime(a.bug, b.bug));
  const cards = shown.length ? shown.map(pageCard).join('\n') : `<p class="empty">${esc(W.empty)}</p>`;
  return ['<!doctype html>', '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">', `<title>${esc(W.title)}</title><style>${STYLE}</style></head>`,
    `<body><main><h1>${esc(W.title)}</h1><p class="meta">${esc(filled(W.made, { now, count: bugs.length }))}</p>`,
    `<p class="line">${esc(pagePrecision(records))}</p><p class="line">${esc(pageSizeLine(bugs))}</p>`,
    `<section class="cards">${cards}</section>`, pageTables(records), '</main></body></html>', ''].join('\n');
}

module.exports = { bugsPage };
