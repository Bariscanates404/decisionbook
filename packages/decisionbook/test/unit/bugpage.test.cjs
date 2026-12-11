// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The bug report page, made from the records alone: a card per finding still in play, its shots at full size on a click, its pills and the
// words to say; the precision of the product findings tried live; the blocked and dropped tables; the evidence's size and pace; every text
// escaped, no outside file, light and dark.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bugsPage } = require('../../core/bugpage.cjs');

const NOW = '2026-11-12T09:00:00.000Z';
const pageDay = (day) => `2026-11-${day < 10 ? '0' : ''}${day}T09:00:00.000Z`;
const pageTried = (result, reason) => ({ how: 'browser', result, at: pageDay(5), ...(reason && { reason }) });
// a kept file as its line holds it; a screenshot as the screen runner's own run took it (the only kind the page shows)
const pageItem = (file, kind) => ({ file, sha256: 'a'.repeat(64), kind, bytes: 2048, at: pageDay(1), ...(kind === 'screen' && { runner: true }) });
/** One record of contracts/bug.json, open and not tried yet unless `over` says otherwise. */
const pageBug = (id, over = {}) => ({ schema: 'decisionbook-bug/1', id, title: `The cart total is wrong in case ${id}`, class: 'product-bug',
  found_by: 'live-run', surface: 'screen', steps: [{ text: 'Open the cart' }], expected: 'the total is 12', actual: `case ${id}: the total is 10`,
  evidence: [], outcome: { state: 'open' }, at: pageDay(2), ...over });

const SHOWN = pageBug('bug-a1', { verified: pageTried('reproduced'), summary: 'The cart adds the shipping twice.', at: pageDay(1),
  evidence: [pageItem('cart-total.png', 'screen'), pageItem('console.log', 'in-app')] });
const ISSUED = pageBug('bug-b2', { verified: pageTried('reproduced'), outcome: { state: 'issued', issue: '#12' }, at: pageDay(11) });
const UNTRIED = pageBug('bug-c3');
const DROPPED = pageBug('bug-d4', { verified: pageTried('not-reproduced', 'the total was right on the final head'),
  outcome: { state: 'dropped' } });
const BLOCKED = pageBug('bug-e5', { verified: pageTried('not-run'),
  outcome: { state: 'blocked', blocked_on: 'no test user holds the refund permission' } });
const NOTE = pageBug('bug-f6', { class: 'test-note', found_by: 'mutant', verified: pageTried('reproduced') });
const ALL = [SHOWN, ISSUED, UNTRIED, DROPPED, BLOCKED, NOTE].map((bug) => ({ bug, dir: `../../e2e/evidence/${bug.id}`,
  bytes: bug === SHOWN ? { 'cart-total.png': 524288, 'console.log': 524288 } : {} }));
const PAGE = bugsPage({ bugs: ALL, now: NOW });
/** The card of record `id` on the page, as its HTML text. */
const pageCardText = (html, id) => html.split('<article').find((part) => part.startsWith(` class="card" id="${id}"`)) ?? '';

test('a card stands for each finding in play with its pills and its screen shots, each a link to the full-size file', () => {
  for (const id of ['bug-a1', 'bug-b2', 'bug-c3', 'bug-f6']) assert.ok(pageCardText(PAGE, id), id);
  for (const id of ['bug-d4', 'bug-e5']) assert.equal(pageCardText(PAGE, id), '', `${id} is in its table, not a card`);
  const card = pageCardText(PAGE, 'bug-a1');
  assert.match(card, /<h3>The cart total is wrong in case bug-a1<\/h3>/);
  assert.match(card, /The cart adds the shipping twice\./, 'the summary is its plain text');
  assert.match(pageCardText(PAGE, 'bug-c3'), /case bug-c3: the total is 10/, 'no summary: what happened is');
  const link = '../../e2e/evidence/bug-a1/cart-total.png';
  assert.ok(card.includes(`<a href="${link}"><img src="${link}" alt="cart-total.png" loading="lazy"></a>`));
  assert.ok(!card.includes('console.log"'), 'an in-app item is no picture');
  const pills = [...card.matchAll(/<span class="pill">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(pills, ['open', 'reproduced', 'product-bug', 'live-run']);
  assert.match(pageCardText(PAGE, 'bug-c3'), /<span class="pill">not tried<\/span>/);
});

test('the words to say stand on a reproduced product finding not yet issued; an issued one names its issue instead', () => {
  assert.match(pageCardText(PAGE, 'bug-a1'), /To open its issue, say <code>open the issue of bug-a1<\/code>/);
  assert.match(pageCardText(PAGE, 'bug-b2'), /Issue: #12/);
  for (const id of ['bug-b2', 'bug-c3', 'bug-f6']) assert.doesNotMatch(pageCardText(PAGE, id), /open the issue of/, id);
});

test('precision is the product findings reproduced of those reproduced or dropped, with the blocked ones beside it', () => {
  assert.ok(PAGE.includes('Precision: 2 of 3 product findings tried live were reproduced (67%); 1 blocked.'));
  const none = bugsPage({ bugs: [{ bug: UNTRIED, dir: 'x', bytes: {} }, { bug: BLOCKED, dir: 'y', bytes: {} }], now: NOW });
  assert.ok(none.includes('Precision: no product finding has been tried live yet; 1 blocked.'));
});

test('the blocked and the dropped findings stand in tables of their own, each with why', () => {
  const [, blocked, dropped] = PAGE.split('<h2>');
  assert.match(blocked, /^Blocked<\/h2>.*<td>bug-e5<\/td><td>The cart total is wrong in case bug-e5<\/td><td>no test user holds the refund/s);
  assert.match(dropped, /^Dropped<\/h2>.*<td>bug-d4<\/td>.*<td>the total was right on the final head<\/td>/s);
  assert.doesNotMatch(blocked, /bug-d4|bug-a1/);
});

test('the size line sums the evidence and says its pace a year once the records span a day or more', () => {
  assert.ok(PAGE.includes('Evidence: 1.0 MB in 2 files. At this pace, about 36.5 MB a year.'), 'ten days, one megabyte');
  const sameDay = bugsPage({ bugs: [{ bug: UNTRIED, dir: 'x', bytes: { 'a.png': 153600 } }], now: NOW });
  assert.ok(sameDay.includes('Evidence: 150 KB in 1 files.</p>'), 'one record spans no day: no pace');
});

test('a hostile title and file name are escaped in text and in attributes, and the page links no file from outside', () => {
  const hostile = pageBug('bug-x9', { title: '<script>alert(1)</script> & "quoted"', verified: pageTried('reproduced'),
    evidence: [pageItem('a"b <c>.png', 'screen')] });
  const html = bugsPage({ bugs: [{ bug: hostile, dir: 'evidence/bug-x9', bytes: {} }], now: NOW });
  assert.ok(!html.includes('<script'), 'no script element');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quoted&quot;'));
  assert.ok(html.includes('href="evidence/bug-x9/a%22b%20%3Cc%3E.png"'), 'the file name percent-encoded in the link');
  assert.ok(html.includes('alt="a&quot;b &lt;c&gt;.png"'));
  for (const page of [html, PAGE]) assert.doesNotMatch(page, /(src|href)=["']?(https?:)?\/\/|@import|url\(/i);
});

test('the page reads in light and dark, and a store with no record says so with empty tables', () => {
  assert.match(PAGE, /^<!doctype html>\n<html lang="en"><head><meta charset="utf-8">/);
  assert.match(PAGE, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(PAGE, /@media \(prefers-color-scheme:dark\)\{:root\{--bg:/);
  const empty = bugsPage({ bugs: [], now: NOW });
  assert.ok(empty.includes('<p class="empty">No bug is recorded here yet.</p>'));
  assert.ok(empty.includes('Made 2026-11-12T09:00:00.000Z from 0 records of this repository.'));
  assert.equal((empty.match(/<td colspan="3">None\.<\/td>/g) || []).length, 2);
  assert.ok(empty.includes('Evidence: 0 KB in 0 files.</p>'));
});
