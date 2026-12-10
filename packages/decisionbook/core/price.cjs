// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a session's turn costs at the list prices this release ships (contracts/prices.json, with the date they were read): an
// estimate, never a bill; turns summed into a spend, and a spend as a row's numbers. A turn of a model the file does not price, or a
// fast turn of a model with no fast rates, is not measured: null, never a zero.
const PRICES = require('../contracts/prices.json');

// the rates of `model` for a turn at `speed` whose prompt is `prompt` tokens long (the long-prompt rates past their threshold), else null
function ratesOf(model, speed, prompt) {
  const entry = PRICES.models[model];
  const rates = speed === 'fast' ? entry?.fast : entry;
  return rates?.over && prompt > rates.over.prompt ? rates.over : rates ?? null;
}

/** The cost of one transcript turn (kit's reading: model, usage, speed, geo) in millionths of a dollar, or null where it is not priced. */
function turnCost({ model, usage, speed, geo }) {
  const prompt = usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens;
  const rates = Object.hasOwn(PRICES.models, model) ? ratesOf(model, speed, prompt) : null;
  if (!rates) return null;
  const hour = Math.min(usage.cache_creation_1h_input_tokens, usage.cache_creation_input_tokens);
  const cost = usage.input_tokens * rates.in + usage.output_tokens * rates.out + usage.cache_read_input_tokens * rates.cache_read
    + (usage.cache_creation_input_tokens - hour) * rates.cache_write_5m + hour * rates.cache_write_1h;
  return cost * (Object.hasOwn(PRICES.geo, geo ?? '') ? PRICES.geo[geo] : 1);
}

// the counts a spend sums, each from its transcript usage field
const COUNTS = { in: 'input_tokens', out: 'output_tokens', cache_read: 'cache_read_input_tokens', cache_write: 'cache_creation_input_tokens' };
/** A spend of no turn: the four counts, the cost of its priced turns in millionths of a dollar, and how many turns had no price. */
const NO_SPEND = Object.freeze({ ...Object.fromEntries(Object.keys(COUNTS).map((key) => [key, 0])), cost: 0, unpriced: 0 });

/** `sum` (a spend) with one more turn counted: its counts, and its cost where it has a price. */
const withTurn = (sum, turn) => {
  const cost = turnCost(turn);
  return { ...Object.fromEntries(Object.entries(COUNTS).map(([key, field]) => [key, sum[key] + turn.usage[field]])),
    cost: sum.cost + (cost ?? 0), unpriced: sum.unpriced + (cost === null ? 1 : 0) };
};

/** A spend summed over turns ({ in, out, cache_read, cache_write, cost, unpriced }) as a row's numbers with `prefix`: its counts and,
 * where every turn had a price, its cost in cents; one not measured is no number, never a zero. */
const spendNumbers = ({ cost, unpriced, ...counts }, prefix = '') => Object.fromEntries(Object.entries({ ...counts,
  ...(unpriced === 0 && { cents: Math.round(cost / 10000) }) }).map(([key, n]) => [`${prefix}${key}`, n]));

module.exports = { NO_SPEND, withTurn, spendNumbers };
