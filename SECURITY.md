# Security

## Supported versions

| Version | Supported |
|---|---|
| 0.29.x | yes |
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

**Result: no critical and no high finding.** Seven low notes, with no change asked for this version:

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

## What this tool is and is not

The DecisionBook gate is a process guard: it keeps an honest AI agent on its plan. It is not a sandbox and not a security
boundary. It reads an AI's write tools and the text of a shell command, never what a program does once it runs, so it does
not stop deliberately hostile code or a compromised agent. Examples from the review:

- A program that builds its target path at run time (`node tool.js`, the path decoded inside the script) was allowed; the
  same path written in the command was asked.
- Git commands that write the working tree, such as `git checkout -- .`, were allowed.
- A crashed gate or malformed input gives "ask", never a silent allow. Under Claude Code's `bypassPermissions` mode an "ask"
  is not shown, so the tool runs. If you rely on the gate, do not use that mode.

## Supply chain (the 0.26.0 tarball)

- No install scripts (no `preinstall` or `postinstall`) in the package or in any of the six packages inside it.
- No third-party runtime dependency: the six `@atlasbound/*` packages ship inside the tarball.
- No native or binary files (no `.node`, `.so`, `.dylib`, `.wasm`, no shell scripts); nothing group- or other-writable, no setuid.
- Exactly one executable file: the bin shim `atlasbound.cjs` (0755).
- The tarball (268 files, 1.66 MB unpacked) carries the npm registry's signature.
- The home store `~/.atlasbound/` is created private on macOS and Linux (folders 0700, files 0600, a wider existing one is
  tightened); the signing key and the consent and person records are 0600.

## What leaves the machine

- Only telemetry: at most once per UTC day for each repository, one report per module and finished day to
  api.atlasbound.dev, holding counts, time ranges and outcome codes; never code, prompts, answers, names or paths.
  `atlasbound telemetry next` prints it before it leaves. Every field: [PRIVACY.md](PRIVACY.md).
- It goes after a command has answered (`setup` too), never from a hook. Every hook, `doctor`, and every `debug` and `report`
  command run with no network; a failed send is tried again on a later day.
- Off for everyone, with no step per person: set `DO_NOT_TRACK` (any value but empty or `0`), `ATLASBOUND_TELEMETRY=0` or
  `CI` in the environment; the process it is set in makes and sends nothing, so set it for the whole session. For one person:
  `atlasbound telemetry off`. An organisation can also block api.atlasbound.dev.
- No update check. The only other host the package reaches is your clone's own `origin`, through your own `gh`, to read an
  issue comment a record quotes or a pinned contract; nothing of the repository is sent with it. Its own `git` calls allow
  no network protocol.
- What the hooks add to your Claude Code session goes to the model provider that session already uses, like the rest of it.

## Not tested yet

- Windows and Linux: this review ran on macOS only.
- A worst-case slow input or a very large plan built to push the gate past its deadline.
- Contract trust, accept and publish end to end with a real provider key and a real `gh` call (read from the code).
- A protected source file written past the gate: setting protection is for the person only, so the git and program cases
  were shown against the product's own store and reasoned for protected source.
- Versions after 0.26.0.
