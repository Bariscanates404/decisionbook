// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
// The HUD a bug's screenshot is taken with: plain browser script, no build, no import. A browser tool's evaluate runs this text (or the
// text wrapped in `() => { ... }`); it installs one `decisionbookHud` on the page (run again, the old one is cleared first):
//   mark(selector, tone)  a fixed outline box with its number over the element (tone wrong: red, right: green, note: blue); the
//                         element itself is never changed; -> the mark's number, or { missing: selector }
//   show({ title, look, legend, corner, wording })  a corner card: the claim in plain words, the "look at" lines (expected vs
//                         actual), a legend row per mark; corner auto (the default) or an asked corner: the first corner whose card
//                         covers no mark; wording plain (for an issue: no file name, path, code, selector or identifier) or dev
//                         -> lint()
//   lint()                measured on the page, never assumed: { overlaps (marks the card covers), wording (problems), missing
//                         (selectors that marked nothing), legend (not one { tone, text } row per mark), corner, ok }
//   clear()               every node the HUD added taken away; the page is as it was; -> how many
(function install(root) {
  'use strict';
  if (root.decisionbookHud) root.decisionbookHud.clear();
  const ATTR = 'data-decisionbook-hud';
  const TONES = { wrong: '#d0021b', right: '#1a7f37', note: '#0b5cad' };
  const CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];
  const MARGIN = 12;
  const WIDTH = 340;
  const LINE = 18;
  const FONT = '13px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const FILE = /\b[\w-]+\.[a-z][a-z0-9]{1,4}\b/i; // a name with an ending, whatever the language: plain words name no file
  // what plain words never hold, each with what it is
  const PLAIN = [
    [FILE, 'a file name'],
    [/(?:^|[\s(])\.{0,2}\/[\w.-]+|\b[\w.-]+\/[\w.-]+\/[\w.-]+/, 'a path'],
    [/`|\(\)|=>|[{};]|<\/?[a-z]/i, 'code'],
    [/(?:^|\s)[#.][a-z][\w-]*/i, 'a selector'],
    [/\b[a-z]+[A-Z]\w*\b/, 'an identifier'],
    [/\b[a-z0-9]+_[a-z0-9_]+\b/i, 'an identifier'],
  ];
  const state = { marks: [], card: null, corner: null, texts: [], wording: 'plain', missing: [], legend: [] };

  const node = (tag, style, text) => {
    const el = root.document.createElement(tag);
    el.setAttribute(ATTR, '');
    Object.assign(el.style, { pointerEvents: 'none', boxSizing: 'border-box', font: FONT }, style);
    if (text !== undefined) el.textContent = String(text);
    return el;
  };
  const px = (n) => `${Math.round(n)}px`;
  const covers = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  function mark(selector, tone) {
    if (!TONES[tone]) throw new Error(`decisionbookHud.mark: tone is one of ${Object.keys(TONES).join(', ')}`);
    let target = null;
    try { target = root.document.querySelector(selector); } catch (err) { target = null; } // a selector the page cannot read: none
    if (!target) { state.missing.push(selector); return { missing: selector }; } // a mark that missed fails the lint
    const r = target.getBoundingClientRect();
    const n = state.marks.length + 1;
    const box = node('div', { position: 'fixed', left: px(r.left - 3), top: px(r.top - 3), width: px(r.width + 6),
      height: px(r.height + 6), border: `3px solid ${TONES[tone]}`, zIndex: '2147483646' });
    box.appendChild(node('div', { position: 'absolute', left: '-3px', top: '-21px', minWidth: '18px', height: '18px', padding: '0 4px',
      background: TONES[tone], color: '#fff', fontWeight: '700', textAlign: 'center' }, n));
    root.document.body.appendChild(box);
    state.marks.push({ n, tone, box });
    return n;
  }

  function wordingProblems() {
    if (state.wording !== 'plain') return [];
    return state.texts.flatMap(([field, text]) => PLAIN.filter(([re]) => re.test(text))
      .map(([re, what]) => `${field}: ${what} "${re.exec(text)[0].trim()}"`));
  }
  function lint() {
    const card = state.card ? state.card.getBoundingClientRect() : null;
    const overlaps = card ? state.marks.filter((m) => covers(card, m.box.getBoundingClientRect())).length : 0;
    const wording = wordingProblems();
    // a legend row per mark, each with its words; a selector that marked nothing; no mark at all: none of it shows the bug
    const legend = state.legend.length === state.marks.length && state.legend.every((row) => row && typeof row.text === 'string'
      && row.text.trim()) ? [] : [`${state.marks.length} marks and ${state.legend.length} legend rows of { tone, text }`];
    const ok = Boolean(card) && state.marks.length > 0 && !overlaps && !wording.length && !state.missing.length && !legend.length;
    return { overlaps, wording, missing: state.missing.slice(), legend, corner: state.corner, ok };
  }

  function place(card, corner) {
    const r = card.getBoundingClientRect();
    const left = corner.endsWith('left') ? MARGIN : root.innerWidth - MARGIN - r.width;
    const top = corner.startsWith('top') ? MARGIN : root.innerHeight - MARGIN - r.height;
    Object.assign(card.style, { left: px(Math.max(0, left)), top: px(Math.max(0, top)) });
    state.corner = corner;
    return lint().overlaps;
  }

  function show({ title, look = [], legend = [], corner = 'auto', wording = 'plain' } = {}) {
    if (!title) throw new Error('decisionbookHud.show: a title, the claim in plain words');
    if (state.card) state.card.remove();
    state.wording = wording === 'dev' ? 'dev' : 'plain';
    state.legend = legend;
    state.texts = [['title', title], ...look.map((line, i) => [`look ${i + 1}`, line]),
      ...legend.map((row, i) => [`legend ${i + 1}`, row.text])];
    const width = Math.min(WIDTH, root.innerWidth - 2 * MARGIN);
    const card = node('div', { position: 'fixed', left: px(MARGIN), top: px(MARGIN), width: px(width),
      minHeight: px(16 + LINE * (2 + look.length + legend.length)), padding: '8px 10px', background: '#fffdf5', color: '#111',
      border: '2px solid #111', borderRadius: '6px', boxShadow: '0 2px 8px rgba(0,0,0,.35)', zIndex: '2147483647' });
    card.appendChild(node('div', { fontWeight: '700' }, title));
    if (look.length) card.appendChild(node('div', { marginTop: '4px', fontWeight: '600' }, 'Look at:'));
    look.forEach((line) => card.appendChild(node('div', {}, `- ${line}`)));
    legend.forEach((row) => {
      const line = node('div', { marginTop: '2px' });
      line.appendChild(node('span', { display: 'inline-block', width: '12px', height: '12px', marginRight: '6px',
        border: `3px solid ${TONES[row.tone] || TONES.note}` }));
      line.appendChild(node('span', {}, row.text));
      card.appendChild(line);
    });
    root.document.body.appendChild(card);
    state.card = card;
    const order = CORNERS.includes(corner) ? [corner, ...CORNERS.filter((c) => c !== corner)] : CORNERS;
    const tried = order.map((c) => [c, place(card, c)]);
    const free = tried.find(([, n]) => n === 0) || tried.reduce((best, one) => (one[1] < best[1] ? one : best));
    place(card, free[0]);
    return lint();
  }

  function clear() {
    const added = Array.from(root.document.querySelectorAll(`[${ATTR}]`));
    const own = (el) => el.parentNode && el.parentNode.getAttribute && el.parentNode.getAttribute(ATTR) !== null;
    const drawn = added.filter((el) => !own(el)); // a box or the card; their badges and lines go with them
    drawn.forEach((el) => el.remove());
    Object.assign(state, { marks: [], card: null, corner: null, texts: [], missing: [], legend: [] });
    return drawn.length;
  }

  root.decisionbookHud = Object.freeze({ mark, show, lint, clear });
  return true;
}(globalThis));
