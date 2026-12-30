# @atlasbound/telemetry

The one package allowed on the network. It reads the product's own trace, folds each closed day into one report per module of counts,
ranges and closed words, and sends it only for a module a person turned on. Nothing a repository wrote (code, a path, a name, a value)
has a field to ride in. The address is data (`contracts/wire.json`): one service; with the row empty nothing is dialled. Its port also
carries the update notice's one GET (kit run/update says where: the npm registry's latest release of a package), which sends nothing.

## Flows the tests prove

```
trace files (.atlasbound/trace/*.ndjson)              ~/.atlasbound/telemetry-consent.json, telemetry-period.json
        │  a torn line costs itself                          │ the choice per module, the random period id
        ▼                                                    ▼
   steps/collect (under send.lock) ── closed days only ── core/consent: who reports, by the one order
        │  core/registry: a handle { increment, observe } per registered namespace
        │  core/fold: steps, times, codes, failures, decisions, named metrics, hook calls never answered
        ▼
   core/redact (the wall) ── contracts/wire.cjs: the validator the server runs too
        │
        ▼
   .atlasbound/telemetry/reports/<day>-<ns>.json   (the bytes, written once; then prepared | attempted | received | rejected)
        │
        ├── telemetry next / history / debug telemetry: the exact bytes, nothing dialled
        └── steps/send: drops what may no longer leave; no address: no-endpoint; else one POST of the stored bytes joined,
            the choice read again first; 429 waits, 5xx backs off, another 4xx is never retried
```

The cli asks `due` after a verb's answer is written, never in a hook, never in a process its starter bounded, never under an
environment switch. A module registers by its own `contracts/telemetry.json`; telemetry has no hook handler and adds no writer.

## Expected behaviour

- `atlasbound telemetry status`: on or off per module and why, the stored choice too where an environment switch overrides it, where the
  reports go, what waits here; with `--json --catalogue` every count a module may send as well.
- The data home: a clone connected to a Team server hands its reports and deletion requests to that server (the Team module's answers
  `dataHome`, `dataHomePost`); a repository's committed `.team/home.json` or a machine's `ATLASBOUND_DATA_HOME` (kit `home`) holds them
  here while the clone is not connected (`telemetry-held`), and so does a connection file that a commit or a copy brought (it connects
  nobody: nothing goes to the server it names), a connection while it or the Team module is off or its file does not read, in a linked
  worktree of a connected clone (it has no connection of its own) and where the connection's file is gone (kit `connectedAs`), which status
  and doctor say with the command that turns it on; only a clone with none of these dials the address below.
- `atlasbound telemetry on [module]` (a person, with the phrase) / `off [module]` (anyone): the choice; off deletes what waits.
- `atlasbound telemetry next`: closes finished days into reports here and prints the exact request the next attempt would post.
- `atlasbound telemetry history`: every report made here, its state and exact bytes.
- `atlasbound telemetry reset [--forget]`: a new random id; with `--forget`, off first, then the server is asked to delete what the
  old ids sent (pending while it cannot be reached; after 14 tries it is given up and counted). Each deletion names the data home that
  holds its reports and goes there alone: until a clone of that home sends, it waits, untried, with no end. What a release before 0.33.0 sent
  names no home: it is AtlasBound's to delete, and also the Team organisation's that release had bound the clone to; it waits until a reset or a
  send in the clone that sent it names them, and is never said deleted before AtlasBound's service said so.
- With an address set and nobody's choice, setup asks a person at a plain terminal once per module (Enter = yes); an AI session, a
  pipe, `--json` or an environment switch is asked nothing.
- Under the beta's default (`unchosen: on`) nothing is asked: the notice is said once, by setup at a person's plain terminal or as the
  host's own line at a session start, and the default holds from then on. An AI session's setup gets one line to pass on, which turns
  nothing on.

Works the same on any repository and language: it reads only the product's own trace files, never the repository's source.
