// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The HUD script as a browser tool's evaluate runs it, here in a vm over a small page: each page element has a fixed box, each node the
// HUD adds is measured from the px it set. What lint says is measured on the page; plain words hold no file name, path or code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SCRIPT = fs.readFileSync(path.join(__dirname, '../../hud/hud.js'), 'utf8');
const ATTR = 'data-decisionbook-hud';
const VIEW = { innerWidth: 1280, innerHeight: 800 };

/** One element of the small page: a fixed box for a page element, else the box its style's px say (a HUD node). */
function hudElement(tag, rect = null) {
  const attrs = new Map();
  const el = {
    tagName: tag.toUpperCase(), style: {}, children: [], parentNode: null, textContent: '',
    setAttribute: (name, value) => attrs.set(name, String(value)),
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    appendChild: (child) => Object.assign(child, { parentNode: el }) && el.children.push(child) && child,
    remove: () => {
      if (el.parentNode) el.parentNode.children.splice(el.parentNode.children.indexOf(el), 1);
      el.parentNode = null;
    },
    getBoundingClientRect: () => {
      const [left, top, width, height] = rect || ['left', 'top', 'width', 'height'].map((k) => parseFloat(el.style[k] ?? el.style.minHeight));
      return { left, top, width, height, right: left + width, bottom: top + height };
    },
  };
  return el;
}

/** A page of `boxes` (selector -> [left, top, width, height]) in a fresh vm, the HUD script run once. -> { page, run } */
function hudPage(boxes = {}) {
  const body = hudElement('body', [0, 0, VIEW.innerWidth, VIEW.innerHeight]);
  const named = Object.fromEntries(Object.entries(boxes).map(([sel, rect]) => [sel, body.appendChild(hudElement('div', rect))]));
  const walk = (el) => el.children.flatMap((child) => [child, ...walk(child)]);
  const document = { body, createElement: (tag) => hudElement(tag),
    querySelector: (sel) => {
      if (!/^[#.]?[a-z][\w-]*$/i.test(sel)) throw new SyntaxError(`not a selector: ${sel}`);
      return named[sel] ?? null;
    },
    querySelectorAll: (sel) => (sel === `[${ATTR}]` ? walk(body).filter((el) => el.getAttribute(ATTR) !== null) : []) };
  const context = vm.createContext({ document, ...VIEW });
  const run = (wrapped = false) => vm.runInContext(wrapped ? `(() => {${SCRIPT}\n})()` : SCRIPT, context);
  run();
  // each answer copied out of the vm's realm, so it compares as a value of this one
  const hud = () => Object.fromEntries(['mark', 'show', 'lint', 'clear']
    .map((name) => [name, (...args) => structuredClone(context.decisionbookHud[name](...args))]));
  return { page: { body, named, hud, added: () => document.querySelectorAll(`[${ATTR}]`) }, run };
}
const hudLegend = [{ tone: 'wrong', text: 'the total' }, { tone: 'right', text: 'the item prices' }];

test('the HUD draws a numbered outline box per mark and a card with the claim, its look-at lines and a legend row per mark', () => {
  const { page } = hudPage({ '#total': [600, 300, 120, 30], '#items': [600, 360, 300, 90] });
  assert.equal(page.hud().mark('#total', 'wrong'), 1);
  assert.equal(page.hud().mark('#items', 'right'), 2);
  const said = page.hud().show({ title: 'The total shows 0 for a cart with two items', look: ['expected: 25', 'actual: 0'],
    legend: hudLegend });
  assert.deepEqual(said, { overlaps: 0, wording: [], missing: [], legend: [], corner: 'top-right', ok: true });
  const [wrong, right, card] = page.body.children.slice(2);
  assert.match(wrong.style.border, /#d0021b/);
  assert.match(right.style.border, /#1a7f37/);
  assert.deepEqual([wrong.style.left, wrong.style.top, wrong.style.width], ['597px', '297px', '126px']);
  assert.equal(wrong.children[0].textContent, '1');
  assert.deepEqual(card.children.map((line) => line.textContent).slice(0, 4),
    ['The total shows 0 for a cart with two items', 'Look at:', '- expected: 25', '- actual: 0']);
  assert.equal(card.children.length, 6, 'title, look-at head, two lines, two legend rows');
  assert.ok(page.added().every((el) => el.style.pointerEvents === 'none'));
});

test('the card takes the first corner that covers no mark, also when the corner asked for would cover one', () => {
  const { page } = hudPage({ '#badge': [1000, 20, 100, 40] }); // under the top-right corner's card
  page.hud().mark('#badge', 'wrong');
  const badge = [{ tone: 'wrong', text: 'the badge' }];
  assert.deepEqual(page.hud().show({ title: 'The badge shows the wrong count', legend: badge }),
    { overlaps: 0, wording: [], missing: [], legend: [], corner: 'top-left', ok: true });
  assert.equal(page.hud().show({ title: 'The badge shows the wrong count', corner: 'top-right' }).corner, 'top-left');
  assert.equal(page.hud().show({ title: 'The badge shows the wrong count', corner: 'bottom-left' }).corner, 'bottom-left');
});

test('with a mark under every corner the lint measures the cover the card cannot avoid and is not ok', () => {
  const { page } = hudPage({ '#a': [20, 20, 50, 50], '#b': [1200, 20, 50, 50], '#c': [20, 700, 50, 50], '#d': [1200, 700, 50, 50] });
  ['#a', '#b', '#c', '#d'].forEach((sel) => page.hud().mark(sel, 'note'));
  const said = page.hud().show({ title: 'Every corner holds a marked part' });
  assert.equal(said.overlaps, 1);
  assert.equal(said.ok, false);
  assert.deepEqual(page.hud().lint(), said, 'lint again measures the same');
});

test('plain wording names a file name, a path, code, a selector and an identifier; dev wording takes the same text', () => {
  const { page } = hudPage();
  const told = { title: 'The total in cart.js shows 0', look: ['getTotal() => 0 under src/cart/total', 'the #total box', 'max_items is 3'] };
  assert.deepEqual(page.hud().show(told).wording, ['title: a file name "cart.js"', 'look 1: a path "src/cart/total"', 'look 1: code "()"',
    'look 1: an identifier "getTotal"', 'look 2: a selector "#total"', 'look 3: an identifier "max_items"']);
  assert.equal(page.hud().show(told).ok, false);
  assert.deepEqual(page.hud().show({ ...told, wording: 'dev' }).wording, []);
  assert.deepEqual(page.hud().show({ title: 'The total and/or the tax shows 0, e.g. on a cart of 2.5 kg' }).wording, []);
});

test('a selector that matches nothing or cannot be read is said as missing, and an unknown tone is refused by name', () => {
  const { page } = hudPage({ '#total': [600, 300, 120, 30] });
  assert.deepEqual(page.hud().mark('#none', 'wrong'), { missing: '#none' });
  assert.deepEqual(page.hud().mark('div > ##', 'wrong'), { missing: 'div > ##' });
  assert.throws(() => page.hud().mark('#total', 'red'), /tone is one of wrong, right, note/);
  assert.throws(() => page.hud().show({}), /a title/);
  assert.equal(page.added().length, 0, 'nothing drawn');
  page.hud().mark('#total', 'wrong');
  const said = page.hud().show({ title: 'The total shows 0', legend: ['the total'] }); // a legend row of words alone draws no words
  assert.deepEqual([said.ok, said.missing, said.legend], [false, ['#none', 'div > ##'], ['1 marks and 1 legend rows of { tone, text }']]);
  page.hud().clear();
  assert.equal(page.hud().show({ title: 'The total shows 0' }).ok, false, 'no mark: the shot shows nothing to look at');
  page.hud().mark('#total', 'wrong');
  page.hud().mark('#gone', 'right');
  assert.equal(page.hud().show({ title: 'The total shows 0', legend: [{ tone: 'wrong', text: 'the total' }] }).ok, false,
    'one mark missed: the shot does not show what the card says');
});

test('clear takes every node the HUD added away and leaves the page elements as they were', () => {
  const { page } = hudPage({ '#total': [600, 300, 120, 30], '#items': [600, 360, 300, 90] });
  const before = page.body.children.slice();
  page.hud().mark('#total', 'wrong');
  page.hud().mark('#items', 'right');
  page.hud().show({ title: 'The total shows 0', legend: hudLegend });
  assert.equal(page.hud().clear(), 3, 'two boxes and the card');
  assert.equal(page.added().length, 0);
  assert.deepEqual(page.body.children, before);
  assert.ok(before.every((el) => Object.keys(el.style).length === 0 && el.getAttribute(ATTR) === null), 'no page element touched');
  assert.equal(page.hud().lint().ok, false, 'no card: nothing to measure');
});

test('the script run again, plain or wrapped in a function, leaves one HUD and clears what the old one drew', () => {
  const { page, run } = hudPage({ '#total': [600, 300, 120, 30] });
  page.hud().mark('#total', 'wrong');
  page.hud().show({ title: 'The total shows 0' });
  run(true);
  assert.equal(page.added().length, 0, 'the old HUD cleared');
  assert.equal(page.hud().mark('#total', 'wrong'), 1, 'its numbers start again');
  run();
  assert.equal(page.added().length, 0);
});
