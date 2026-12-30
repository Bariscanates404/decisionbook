# Security

Written for the people who review software before their company uses it. This page covers release 0.33.4 of the npm package
`atlasbound` (DecisionBook and Handoff) and of DecisionBook Team, a separate npm package, and the services
AtlasBound runs: the hosted Team, telemetry and licences. The Team we host can run an earlier release: https://team.atlasbound.dev/healthz names it. This page names the commands that let you inspect telemetry and check a Team installation. The same facts, in English
and Japanese: https://atlasbound.dev/en/security/

## At a glance

- **No third-party npm dependencies and no install scripts.** Neither published package declares an npm dependency or an
  install script. Each carries only its own modules, as JavaScript, with no native binary. They need Node.js 22 or later and use
  your system's `git`; DecisionBook uses `gh` for GitHub reads.
- **DecisionBook runs on your machine, with no AtlasBound account or server.** `atlasbound telemetry off` stops usage reports. A clone
  connected to a Team server sends them to that server instead, never to AtlasBound; a repository's committed `.team/home.json` or a
  machine's `ATLASBOUND_DATA_HOME` keeps a clone not connected yet from sending them anywhere. The machine's variable is a lock: a repository
  or connection naming another server sends nothing at all. A repository's mark can only hold data back, never draw it to the server it
  names, and a queue made for one organisation is never sent to another. With a data home set, the update check asks no registry outside.
  With `ATLASBOUND_TELEMETRY=0` in its environment, a process also makes no deletion request, and so opens no connection to
  AtlasBound at all. The daily update check asks the npm registry, not AtlasBound; `ATLASBOUND_NO_UPDATE_NOTICE=1` or `NO_UPDATE_NOTIFIER=1` stops it.
- **Team: hosted by us, or on machines you run.** On the Team we host (`team.atlasbound.dev`, on Cloudflare), each organisation
  has a database of its own, and no repository is cloned. On your own server, Team makes no automatic usage report or update
  request. In a clone connected to Team, neither `team-client` nor `atlasbound` asks an npm registry for the latest release, unless
  `npm_config_registry` names one. Both verify a licence file offline.
- **No source file is sent to AtlasBound.** Neither package sends a source file to us. A push to Team sends plan files, which may
  quote code, the `CODEOWNERS` file and repository metadata: to us if we host your Team, otherwise to your own server. Only a Team
  you run yourself clones a repository, source included, and only one you set to mirrored. "Data flow" lists every transfer.
- **A usage report you can inspect and stop.** On by default during the beta, after the product has shown its notice.
  `atlasbound telemetry next` prints the next report before it is sent, `atlasbound telemetry history` prints the reports still
  kept in the repository with their state, and `atlasbound telemetry off` stops reports for your user.

## Supported versions

| Version | Supported |
|---|---|
| 0.33.x | yes |
| older | no: please update to the latest release |

## Report a vulnerability

Report a security or privacy vulnerability privately, through GitHub's private vulnerability reporting: "Report a
vulnerability" on this repository's Security tab, or directly at
https://github.com/Bariscanates404/decisionbook/security/advisories/new

What is relevant: unintended access to the local stores (`.decisionbook/`, `.atlasbound/`, `~/.atlasbound/`), unsafe shell
execution, bypasses of documented controls, and unexpected data disclosure.

Please include the version (`atlasbound --version`), your operating system and Node version, the steps that show the
problem, what you expected and what happened. Please keep the details out of public issues.

Reports are reviewed as maintainer capacity permits. There is no response deadline and no bounty. Fixes go to the latest
release.

## Data flow

What the command line, the Team client and the Team server send, and what a licence purchase shares.

| Where | What |
|---|---|
| **Stays on the developer's machine** | Source code, step traces and drafts stay in the clone; the sentences a person typed and the handoff notes stay in the home folder `~/.atlasbound/`, and so do `team-client`'s update-check codes (`~/.atlasbound/trace/`, codes only, 14 days). Plan records and drafts can quote what a person typed. Where a repository names grounding sources, the home folder also keeps how this machine reaches each one, and for each session the names of the MCP tools, of WebFetch and of those sources' commands it called, with whether they answered: nothing they were asked or said. |
| **In the repository** | `.decisionbook/` holds plan records as JSON lines: questions, answers, decisions and the AI's assumptions, each marked as whose. Once committed, they travel with git, like your code. `.decisionbook/sources.json`, where your team names grounding sources, says what each holds and where it is; a card in which the product recognises a credential is refused. What an AI session writes down of a source is in the plan record. |
| **To your Team server** | Every call carries the machine token, a connection id with its sequence number, random keys made with its last 16 numbers, fingerprints of the clone's root commits and of its origin's address, and the release of its `team-client`. A push sends the changed plan files as they are, the branch name and plan ids, the `CODEOWNERS` file if there is one, and the top-level folder names. A question sends its id, text, options, the answer its plan proposes and the reason it is asked, the paths its plan names, who it is for and a deadline; receiving answers sends receipts. Opening a plan sends its id and the paths it plans. The product's usage reports and deletion requests of a connected clone go here, in place of AtlasBound's service. A contract offer sends the signed contract file itself (its terms' words included) with its address, digest and revision, and the public keys and policy addresses of its signers, never a private key; Team keeps that file and those keys, and hands them to the seats of the repositories it is offered to. An acceptance sends the module and the pinned version. Where a repository's Analytics is on (on a company's own server from the moment the repository is added, until an administrator turns it off; where we host, only after an administrator turned it on), a sync sends, for each closed day and for the day under way, the count and sum of ten metrics folded from the clone's own trace (plans that reached READY and their times, questions, unmet items, gate stops, tokens, prompts, first-prompt time and waits): no trace row, path, name, prompt or code. Team keeps a git mirror, source included, only of a repository set to mirrored. |
| **To AtlasBound** | Usage reports, and a deletion request when you ask for one, only from a clone with no Team data home (no Team connection, no committed `.team/home.json`, no `ATLASBOUND_DATA_HOME`). If we host your Team, also everything the Team row above lists. For a licence purchase, Paddle sends us the transaction, and the buyer's browser sends the organisation's id and name to claim the licence file. |
| **To the npm registry** | At most once in 24 hours, after a command a person runs at a terminal, `atlasbound` and `team-client` ask `https://registry.npmjs.org/<package>/latest` which release is the latest: a GET with Node's own headers and nothing of yours (the registry sees the machine's address, as with any npm install); a registry `npm_config_registry` names is asked instead, by https only (plain http only on the machine itself); from a clone with a Team data home, no other is asked. The answer is kept in `~/.atlasbound/update-notice/`. Never in an AI session, a hook or CI, or with `NO_UPDATE_NOTIFIER` or `ATLASBOUND_NO_UPDATE_NOTICE` set. |
| **To your own git host** | DecisionBook uses your own `gh` and its login to read an issue or comment that a record cites, or a pinned contract file, only on the host your clone's `origin` names. The request names the repository and what it reads, and carries no content of your files. |
| **To your AI provider** | The product calls no model. What its hooks add to a Claude Code session becomes part of that session's context, which Claude Code handles by your organisation's settings and your model provider's terms. |
| **In no field of any request** | The usage report has no field for code, prompts, answers, names or paths. Team calls have no field for the clone's path, the origin's address as written or the git e-mail; they do carry the origin's fingerprint, plan text as written, and the signed contract files a person offers with their signers' public keys. |

Every field of the usage report, and every file the package keeps: [PRIVACY.md](PRIVACY.md).

## Storage and retention

| Where | What, and for how long |
|---|---|
| **Plan records** | Appended to `.decisionbook/` and kept for as long as your repository keeps them. Closing a plan again can replace a close record that is not committed yet. |
| **The developer's machine** | Hook traces: the latest 14 days that have one, by default. Command traces: until you remove them. Usage reports: bodies older than 14 days are pruned, within 1 MiB unsent and 2 MiB sent. In `~/.atlasbound/`, the record of a session's sentences is pruned 30 days after its last use. |
| **The home folder** | `~/.atlasbound/` is created for your user only on macOS and Linux (folders 0700, files 0600); on Windows it has the permissions of your user profile. `atlasbound uninstall --purge` removes a repository's local stores and keeps plan records that git tracks. |
| **The Team we host** | One database for each organisation, run by Cloudflare, with a history of 30 days from which we can restore it. Every day we also take an encrypted copy, kept outside Cloudflare on a machine of ours for at most 30 days. Request logging and log export are off. One operator's key, held by AtlasBound, opens, lists, copies, restores and deletes organisations. We delete an organisation when its administrator asks. |
| **A Team server you run** | Team keeps its data, mirrors included, as files in one store folder, with no database. Back it up while Team is stopped or idle, together with any mail outbox and deployment settings you keep elsewhere. Disk encryption, backups and access to the machine are yours to run. |
| **AtlasBound's telemetry service** | A daily job deletes each report 30 days after the UTC day it arrived. Monthly totals per module, release and OS are kept for about 13 months, leaving out groups of fewer than 10 period ids. The service stores no IP address, request header or time of day; Cloudflare processes the IP address to deliver the request, and the deployment has request logging and log export off. Totals hold no period id. |

## Protection

- **HTTPS with a verified certificate between machines.** `team-client` verifies the server's certificate over `https://`; your
  company's own certificate authority is added through `NODE_EXTRA_CA_CERTS`. A certificate Team shows itself comes with the line that
  connects the computer, and the clone trusts that one alone for that server. Plain `http://` is accepted only for this
  machine's own names (`localhost`, `127.0.0.1`, `[::1]`); any other http address is refused before a connection is made.
- **On your own server, TLS ends at Team or at your proxy.** Team listens on `127.0.0.1` by default, by plain http; any other address
  needs a certificate of its own (`--tls-cert`, `--tls-key`: TLS 1.2 or later, the key file closed to other users, or `serve` refuses to
  start) or proxy mode. In proxy mode Team marks its session cookie `Secure` and requires the header that carries each client's address.
  Let only the proxy reach Team's port, have the proxy set that header, and add `Strict-Transport-Security` at the proxy.
- **Signed contracts.** A contract revision carries an Ed25519 signature over canonical JSON (RFC 8785) and its record type.
  DecisionBook verifies the pinned version on the developer's machine before a plan that relies on it is READY, the same way whether
  its bytes came from the clone, from Team or from the git host: Team only carries a contract file. The first trust of a provider's
  key is never taken from Team: the person types the key as the provider's own `contract key` line says it, compared outside Team, and
  the product refuses a relayed file signed with any other key.
- **Signed licences, checked offline.** A licence file names one organisation id and carries an Ed25519 signature. Team verifies
  it on your server, offline, against the public keys built into the package, and refuses a file signed by any other key. Expiry
  is judged by the latest of the server clock, the latest time the store has recorded and the file's signed issue time, so a
  clock set back does not revive an ended licence.
- **Keys and passwords.** A new contract signing key is made on the developer's own device and kept in the home folder,
  encrypted with a passphrase. Team stores passwords as scrypt hashes with a salt per seat. A machine token's value is shown only
  when it is made.
- **The Team client sends only what it names, with a token from a file only you can read.** `team-client push` refuses a plan
  file or `CODEOWNERS` that is a symbolic or hard link, or lies in a linked folder, and then sends nothing; every file it sends is
  read before its first request, and the file it opened must be the very file it checked. A machine token is read only from a
  file that only its user may read (its mode and owner, judged on the file it reads the token from) and that holds one machine
  token, never from a command's words. On Windows, which keeps no mode bits, the file's access list is yours to set; on Linux and
  macOS an access-list grant to others is not read. A connection file (`.team/connection.json`) that git tracks, in the index or
  the last commit and in any case of its letters, and a `.team` that is a link, are refused before the token file is read.
- **A contract finding reads code and does not change it.** From the moment an AI session loads the contracts skill until it opens
  a plan (`atlasbound decisionbook new`), the pre-edit gate refuses every write it can read (Edit, Write, NotebookEdit, or a shell
  command's named targets) to a file of the repository outside `contracts/` and `.atlasbound/drafts/`, whether or not any path is
  protected. Nothing is put back afterwards, so your own work in the clone is never touched. One limit: a shell command whose
  writes the gate cannot read from its words, such as a script, a build, `git stash` or a path in a variable, is not caught.
- **A scan for grounding sources shows names alone.** `atlasbound sources scan` reads the MCP configuration files of Claude Code, Cursor,
  Gemini CLI, Codex and Grok, and shows of them each server's name, its transport and its address's host, never an environment value, a
  header, an argument or a token; it starts no server. DecisionBook itself calls no source and keeps or refreshes no login for one: the AI
  session looks there, with the tools you connected.
- **Tools started directly, never through a shell.** `git` and `gh` are started with argument lists, never through a shell. The
  command line's own local `git` calls allow no network protocol; Team's mirrors use git's transport, as mirroring needs.

## Access

- **Seats and teams in Team.** Administrators invite, suspend, resume and revoke seats. A seat reads a repository's plans only
  when one of its teams holds the repository, and, for a restricted one, when one of its teams is allowed. Administrators see
  every repository's settings. After a seat is revoked, its browser sessions and machine tokens are refused.
- **Machine tokens bound to one clone.** A developer makes a token on the Team page. Its first accepted call binds it to that
  repository and that clone's connection; a call for another repository or connection is refused.
- **Limits on password tries.** Team counts wrong passwords in fixed windows. After 5 for one login from one address in a
  15-minute window, that pair is refused until the window ends; after 10 from one address in a 1-minute window, that address is
  refused until the window ends. A separate per-login limit slows browsers that never signed in. Put a per-address request limit
  in your proxy as well.
- **Commands an AI session is refused.** When the command line recognises its caller as an AI session, it refuses
  `atlasbound whoami --name`, `atlasbound protect --none`, `atlasbound pin`, turning telemetry on, uninstalling, and the contract `key`, `trust`,
  `publish` and `accept` steps. A record says whose words it holds: a person's answer, or an assumption of the AI.

## Telemetry

- **When.** During the beta, until 2027-03-31 UTC, it is on by default for the command line, DecisionBook and Handoff, after the
  product has shown its notice. After a command, an automatic attempt is made at most once per UTC day for each repository; an
  attempt can carry the reports of several finished days, and `atlasbound telemetry send` makes one more attempt when you run it. Hooks
  and the Team server send no usage report.
- **What it holds.** Counts, time ranges, outcome codes, module and policy ids, the release when known, Node's major version, the
  OS family, the UTC day, whether you chose or the default applied, and a flag when the clock went back. Each report has its own
  id, a period id that changes every 30 days or on reset, and a hash of the deletion token. Never code, prompts, answers, names or
  paths. [PRIVACY.md](PRIVACY.md) lists every field.
- **See it.** `atlasbound telemetry next` prints the body the next attempt would post and sends nothing. `atlasbound telemetry
  history` prints each report still kept in that repository, with its state and its exact bytes.
- **Stop it.** `atlasbound telemetry off` stops reports for your user, in every repository. For managed machines, set
  `ATLASBOUND_TELEMETRY=0` in the environment of every process that runs the product (`DO_NOT_TRACK` and `CI` work too): such a
  process makes no report and no deletion request. It still makes the daily update check: add `ATLASBOUND_NO_UPDATE_NOTICE=1` or `NO_UPDATE_NOTIFIER=1` to stop that too. Local traces are still written. You can also block `api.atlasbound.dev` at
  your firewall.
- **Delete it.** `atlasbound telemetry reset --forget` turns telemetry off for your user and asks the server to delete the reports
  of the period ids that sent them. A request can stay pending until the server answers; `atlasbound telemetry status` shows its
  state.

## Switching each part off

| Part | How |
|---|---|
| Telemetry | `atlasbound telemetry off` for your user; `ATLASBOUND_TELEMETRY=0` for every process on managed machines. Neither stops the update check (next row). |
| The update notice | `ATLASBOUND_NO_UPDATE_NOTICE=1` (or `NO_UPDATE_NOTIFIER=1`) in the environment: no registry is asked and nothing is said. |
| A repository's link to Team | `team-client off <repository folder>` stops new calls through the clone's saved connection. Revoke its machine token on the Team page to end the credential itself. |
| DecisionBook and Handoff in a repository | `atlasbound uninstall`, typed at a terminal of your own with the phrase it asks for, removes what setup wrote and says what it kept. `atlasbound uninstall --purge` also removes the repository's local stores, its folder in the home folder, the clone's connection to Team with its token, and plan records git does not track. |
| The Team server | If we host it, ask us to delete your organisation. If you run it, stop its process. While it runs, Team answers your clients and fetches the repositories set to mirrored. Only if you set them up, it sends invite and reset mail through your SMTP server and sends bodyless https requests, with VAPID authorisation, to the browsers' push services. |

## Team: network setups

From another machine, Team is reached by https with a verified certificate, over a VPN or a tunnel too.

| Setup | State |
|---|---|
| On the server's own machine | `http://127.0.0.1:8787` on the default port, with no proxy and no certificate: for one person, or for a trial. |
| Office network or VPN, by a certificate of Team's own | Team's own test suite serves a machine's network address by a self-made certificate: a browser, two connected clones, the doctor and a backup put back work through it, and no process calls an address outside the machine. |
| Office network or VPN, behind your TLS proxy | Team's own test suite covers a TLS proxy with a company certificate authority. In our separate lab run of release 0.29.0, the office path through a TLS proxy passed 36 of 36 checks, and remote developers through a WireGuard VPN passed 26 of 26. |
| Cloudflare Tunnel | In our separate lab run of release 0.29.0, developers reached Team through a Cloudflare Tunnel with a publicly trusted certificate: 19 of 19 checks passed. Validate other tunnel services in your environment. |
| GitHub on your own host name | Team mirrors any repository its git and credentials can read. On a developer's machine, DecisionBook reads through `gh` on your clone's origin host, whatever its name, once `gh` is logged in for that host; it hands `gh` your certificate authority and proxy variables. |
| Validate in your environment | A forward proxy between developers' machines and Team or `api.atlasbound.dev` is outside what we have tested. |

## Supported platforms

- `atlasbound` works with Claude Code on macOS, Linux, and Windows with Git Bash; release 0.33.4 was run on macOS from
  its packed package with real AI sessions, and updated from 0.33.3 there. It was not run on Windows: on Windows 11, 0.33.2 was run from its packed packages with no
  model, before its last small fixes. It has not been run on Linux: the last release we ran there is 0.25.1. The README's Windows section
  says what was run on Windows.
- DecisionBook Team needs Node.js 22 or later and git. Its install guide for your engineers ships inside the package
  (`INSTALL-FOR-AI.md`): it covers the machine, the address, who ends TLS, where the store lives, the repositories, the teams and
  the first administrator, and asks for ok on every row of `team doctor` against the deployed address.

## Supply chain (the 0.33.4 tarballs)

- No install scripts (no `preinstall`, `install` or `postinstall`) in either package or in any package inside them.
- No third-party runtime dependency: `atlasbound` holds six `@atlasbound/*` packages and the Team package four, each inside its
  tarball; no `require` of anything but Node.js built-ins and these packages.
- No native or binary files (no `.node`, `.so`, `.dylib`, `.wasm`, no shell scripts). Every file in both tarballs is mode 0644:
  no setuid, nothing writable by group or others.
- `atlasbound` 0.33.4: 486 files, 3.23 MB unpacked. The Team package 0.33.4: 570 files, 2.71 MB unpacked. Both carry the npm
  registry's signature (`npm audit signatures`).

## What this tool is and is not

The DecisionBook gate is a process guard: it keeps an honest AI agent on its plan. It is not a sandbox and not a security
boundary. It reads an AI's write tools and the text of a shell command, never what a program does once it runs, so it does
not stop deliberately hostile code or a compromised agent. Examples from the review below:

- A program that builds its target path at run time (`node tool.js`, the path decoded inside the script) was allowed; the
  same path written in the command was asked.
- Git commands that write the working tree, such as `git checkout -- .`, were allowed.
- A crashed gate or malformed input gives "ask", never a silent allow. Under Claude Code's `bypassPermissions` mode an "ask"
  is not shown, so the tool runs. If you rely on the gate, do not use that mode.

## Latest security review

- **Date:** 2026-12-08. **Version:** 0.26.0, installed from the npm registry.
- **Who and how:** an AI-led review by Claude Fable 5.2 at high effort. It installed the package in an isolated sandbox (a
  throwaway home folder, install prefix and git repository) and drove the installed hooks with the JSON Claude Code sends.
  Each finding comes with the command that shows it and its real output; points read from the code instead are named below.
  It is not a third-party audit.
- **Attackers considered:** a malicious repository or pull request, a malicious contract provider, the AI agent itself
  (misbehaving or prompt-injected), and another local user where that was cheap to check.
- **Severity:** critical meant one of these, proven: code you did not choose runs on your machine; the AI forges your act (a
  decision, a READY, a contract step, `protect`, `whoami`); the AI edits a protected path with no READY plan; repository
  content, secrets or keys leave the machine. High meant the same with a strong precondition. Everything else is low.

The nine questions:

1. Can repository content make the product run code (a config, a plugin, a `node_modules/.bin` on PATH, a git hook)?
2. Can the AI forge the person's records (a decision, a READY) by writing the product's stores?
3. Can the AI run a command only the person may run (`whoami --name`, `protect --none`, contract key, trust, publish, accept)?
4. What happens when the gate crashes, times out or gets malformed input, and can repository content make it slow?
5. Can a protected path be written past the gate (links, case, `..`, other write tools, git, shell)?
6. Can a contract revision be forged, rolled back or left unsigned and still read as verified?
7. Can values from pin files inject arguments into the `gh` and `git` commands the product starts?
8. What leaves the machine, and can an organisation turn it off for everyone?
9. Is the npm tarball clean (install scripts, dependencies, binaries, file modes)?

**Result: no critical and no high finding.** Seven low notes, with no change asked for that version:

1. Claude Code's `bypassPermissions` mode shows no "ask", so a gate verdict of "ask" (also the one a crashed, slow or unsure
   gate falls back to) lets the tool run there.
2. Git commands that write the working tree (`checkout`, `restore`, `stash pop`, `apply`, `am`) are not read by the gate. The
   product's store and `.claude/settings.local.json` are out of git; a protected source file could be written this way.
3. A malicious repository can ship its own `.claude/settings.json` hooks: that is Claude Code's trust model. The one hook this
   package commits there (the team notice) only writes an empty marker file to the temp folder and prints a message.
4. Decision and READY records carry no cryptographic signature (contracts do); their integrity rests on the gate's seal.
5. The telemetry address and the switches that turn it off are built into the package; an organisation that wants a hard
   guarantee can also block api.atlasbound.dev at its firewall.
6. Whether an AI could reach a terminal server the person started earlier outside the AI session (a detached `tmux`, for
   example) and be heard as the person was not tested: it needs a real terminal outside the sandbox.
7. A worst-case slow input (regular-expression backtracking) against the gate was not built. Reads are capped in bytes and
   the matchers are anchored plain lists, so it is judged unlikely, but it is unmeasured.

What held, with proof: the hooks start Node and the product by absolute path and refuse a `node` inside the repository, so a
repository's own `node` or `node_modules/.bin/atlasbound` is never run; the product loads no code from the repository. An AI
write into `.atlasbound/` was denied in every mode, and a write into `.decisionbook/` was asked first, also when hidden in
`node -e`, `python3 -c`, `tee`, `cp`, `dd`, a variable or a nested `sh -c`. `whoami --name` and `protect --none` run by the
AI were refused. Contracts use Ed25519 signatures over canonical JSON (RFC 8785), each bound to its record type (read from
the code, not run end to end). `gh` and `git` are started with no shell, with argument lists, checked values, a fixed list of
environment variables and git hooks switched off; `gh` reads only from the host of the clone's own `origin`.

Not tested in that review:

- Windows and Linux: it ran on macOS only.
- A worst-case slow input or a very large plan built to push the gate past its deadline.
- Contract trust, accept and publish end to end with a real provider key and a real `gh` call (read from the code).
- A protected source file written past the gate: setting protection is for the person only, so the git and program cases
  were shown against the product's own store and reasoned for protected source.
- Versions after 0.26.0.
