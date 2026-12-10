// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE one reading of a host's transcript (Claude Code's JSON lines; the host documents only its path, so a row this reader does not
// know is no row): one thread's assistant rows (no synthetic model), each with its model, its token usage (the part of its cache writes
// kept for an hour too) and the speed and inference place its usage names, the effort level the row was made at, its time, its text blocks
// and the tools it called, in file order. The main thread is the rows of no side chain; a subagent's own transcript (the path its stop
// hands) holds its rows alone, each marked as a side chain. A torn line or another kind of row is skipped, never guessed at.
const { jsonOrNull } = require('./validate.cjs');

const USAGE = ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'];
// a torn line (a cut first line of a tail read, a write in progress) is no row
const transcriptRow = (line) => (line.startsWith('{') ? jsonOrNull(line) : null);
const isAssistant = (row) => row?.type === 'assistant' && Boolean(row.message) && row.message.model !== '<synthetic>';
/** A usage as numbers only, each field of USAGE and the cache writes kept for an hour (absent: 0). */
const usageNumbers = (usage) => ({ ...Object.fromEntries(USAGE.map((key) => [key, Number(usage?.[key]) || 0])),
  cache_creation_1h_input_tokens: Number(usage?.cache_creation?.ephemeral_1h_input_tokens) || 0 });
const usageWord = (value) => (typeof value === 'string' ? value : null);
const blocks = (row, type) => [].concat(row.message.content ?? []).filter((block) => block?.type === type);

// the assistant rows of `text` on the thread `onThread` names: [{ model, usage, speed, geo, effort, at, texts, tools }]; `model` null
// where the row names none, `usage` null where it holds none (and its `speed` and `geo` with it), `effort` null where the row names none
// (a model without effort levels), `tools` each call's { name, input }
const turnsOf = (text, onThread) => String(text ?? '').split('\n').map(transcriptRow)
  .filter((row) => isAssistant(row) && onThread(row)).map((row) => ({
    model: typeof row.message.model === 'string' ? row.message.model : null,
    usage: row.message.usage ? usageNumbers(row.message.usage) : null,
    speed: usageWord(row.message.usage?.speed), geo: usageWord(row.message.usage?.inference_geo), effort: usageWord(row.effort),
    at: typeof row.timestamp === 'string' ? row.timestamp : null,
    texts: blocks(row, 'text').map((block) => String(block.text ?? '')),
    tools: blocks(row, 'tool_use').map((block) => ({ name: String(block.name ?? ''), input: block.input ?? {} })),
  }));

/** The main thread's assistant rows of a session's transcript text (its whole or a tail), in file order. */
const mainTurns = (text) => turnsOf(text, (row) => !row.isSidechain);
/** A subagent's assistant rows of its own transcript text, in file order: the side chain alone. */
const agentTurns = (text) => turnsOf(text, (row) => row.isSidechain === true);

module.exports = { mainTurns, agentTurns };
