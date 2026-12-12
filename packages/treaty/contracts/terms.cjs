// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a term can say, and the card a person writes terms in: a closed set of kinds and, for each, the keys of its `says` (any other is
// refused; one marked `?` may be left out, a list of fields only by a term that names a schema file in its place). Seven kinds describe
// a wire (a route, a call, a webhook, an event, stored data, an export, a command line), never where the code is; the others say
// behaviour. `check` names a check and `schema` a repository file by path and digest: a term never carries a command or a file's text.
const { paths: { isKey } } = require('@atlasbound/kit');

const CARD_SCHEMA = 'contract-card/1';
const WIRE_KINDS = ['http-route', 'http-call', 'webhook', 'event', 'data', 'export', 'cli'];
const TERM_ENUMS = {
  termKind: ['identity', 'writers', 'value', 'update', 'lifecycle', 'decision', ...WIRE_KINDS],
  wireKind: WIRE_KINDS,
  cardSchema: [CARD_SCHEMA],
  cardSide: ['provides', 'expects'],
  side: ['provider', 'consumer'],
  identityOwner: ['provider', 'consumer', 'shared'],
  writer: ['provider', 'consumer', 'both', 'nobody'],
  rounding: ['none', 'half-up', 'half-even', 'down', 'up'],
  omitted: ['keeps', 'clears', 'refused'],
  deletion: ['hard', 'soft', 'never'],
  retention: ['none', 'bounded', 'forever'],
  fieldType: ['string', 'integer', 'number', 'boolean', 'timestamp', 'object', 'array'],
  httpMethod: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'],
  webhookDirection: ['in', 'out'], dataStore: ['table', 'file'], outputFormat: ['json', 'text', 'csv', 'none'],
};

const FIELD_LIST = 'Field[]?';
const TERM_SHAPES = {
  // one contract of one module as a person signs it, exactly these keys (core/card); `with`: the other side, in words for people
  Card: { card: 'cardSchema', module: 'name', contract: 'name', level: 'level', side: 'cardSide', with: 'msg', scope: 'str[]', terms: 'Term[]' },
  // a term: one statement of meaning, with its own stable id
  Term: { id: 'id', kind: 'termKind', says: 'obj', text: 'msg', check: 'Check?', schema: 'SchemaRef?' },
  Check: { name: 'id', runsAt: 'side' },
  SchemaRef: { path: 'str', digest: 'address' },
  // one field on the wire: `name` is a dot path into the message
  Field: { name: 'word', type: 'fieldType', required: 'bool' },
  // what each kind says (`says`), by the name `<kind>-term`
  'identity-term': { owner: 'identityOwner' },
  'writers-term': { writer: 'writer' },
  'value-term': { unit: 'word', scale: 'int', rounding: 'rounding' }, // scale 2: the integer 1234 means 12.34
  'update-term': { omitted: 'omitted' },
  'lifecycle-term': { deletion: 'deletion', retention: 'retention' },
  'decision-term': { key: 'word' },
  'http-route-term': { method: 'httpMethod', path: 'word', request: FIELD_LIST, response: FIELD_LIST, errors: 'int[]' }, // errors: status codes
  // the operation as the SDK or the API names it; what this side sends and reads back, the headers it must send, how a retry is told
  'http-call-term': { service: 'word', operation: 'str', version: 'word?', request: FIELD_LIST, response: FIELD_LIST, headers: 'word[]?', idempotency: 'str?' },
  'webhook-term': { direction: 'webhookDirection', path: 'word?', events: 'word[]', signature: 'str?', idempotency: 'str?', fields: FIELD_LIST },
  'event-term': { name: 'word', publisher: 'word', fields: FIELD_LIST },
  'data-term': { store: 'dataStore', name: 'word', fields: FIELD_LIST },
  'export-term': { module: 'word', name: 'word', signature: 'str' },
  'cli-term': { command: 'str', args: 'str[]', format: 'outputFormat', output: FIELD_LIST, exits: 'int[]' }, // args as typed: `--tracking <number>`
};

const isControl = (char) => char < ' ' || (char >= '\u007f' && char <= '\u009f') || char === '\u2028' || char === '\u2029';
/** Is `path` a file or a glob of a repository as a card names one: written from the repository's root with `/`, no dot step, no
 * backslash, no control character, and nothing under .git or .treaty. */
const isRepositoryPath = (path) => isKey(path) && ![...path].some(isControl) && !path.split('/').some((step) => ['.git', '.treaty'].includes(step));

/** What a term owes beyond the keys of its kind, as the first field that is wrong (null: nothing): a list of fields it leaves out
 * with no schema file named in its place, a field named twice in one list, a schema path that is no file of the repository. */
function termOwes(term) {
  const shape = `${term.kind}-term`;
  const lists = Object.keys(TERM_SHAPES[shape]).filter((key) => TERM_SHAPES[shape][key] === FIELD_LIST);
  const owed = term.schema ? undefined : lists.find((key) => (term.says[key] ?? null) === null);
  const names = (key) => (term.says[key] ?? []).map((field) => field.name);
  if (owed || lists.some((key) => new Set(names(key)).size !== names(key).length)) return owed ? `${shape}.${owed}` : 'Field.name';
  return term.schema && !isRepositoryPath(term.schema.path) ? 'SchemaRef.path' : null;
}

const listKey = (item) => (item !== null && typeof item === 'object' ? item.name : item);
/** What a term says as its meaning: a key left out and a null one are the same, and a list is a set (fields by name, words and codes
 * by themselves), so the order a list was typed in is not content. */
const saysMeaning = (says) => Object.fromEntries(Object.entries(says).filter(([, value]) => value !== null).map(([key, value]) => [key,
  Array.isArray(value) ? [...value].sort((a, b) => Number(listKey(a) > listKey(b)) - Number(listKey(a) < listKey(b))) : value]));

module.exports = { CARD_SCHEMA, TERM_ENUMS, TERM_SHAPES, isRepositoryPath, termOwes, saysMeaning };
