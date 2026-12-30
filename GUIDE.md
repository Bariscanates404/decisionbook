# Guide: DecisionBook

The README is the short version. This guide is the long one: [getting started](#getting-started),
[where your team's rules live](#where-your-teams-rules-live), [teams and git](#teams-and-git),
[contracts between modules](#contracts-between-modules), [privacy](#privacy),
[settings](#settings), [troubleshooting](#troubleshooting), [FAQ](#faq), [why](#why),
[what was run for each release](#what-was-run-for-each-release), and the [record format](#record-format).

Every command below prints its own help: `atlasbound <command> --help`, and `atlasbound help --all` lists them all.

## Getting started

The steps, with what you should see at each, are in the README's [Install](README.md#install). This section says more about some of
them and goes on with the daily work.

**What it needs.** An older Node than 22 is named at the first command, with what to do. git carries more than the plans: what you
decide is recorded under your name, which setup takes from `git config user.name` where you keep it, and holds on your machine.
`atlasbound whoami` shows it; only you change it, in your own terminal: `atlasbound whoami --name "<name>"`. A git name changed later
changes no record. A plan that came from a teammate is named by the author of the commit that brought it.

**What setup writes.** At the top of the repository or in any folder inside it, setup wires ten hooks, six slash commands
(`/decisionbook`, `/decide`, `/sources`, `/handoff`, `/resume-handoff`, `/analytics`), five skills you can also load by typing a slash
and their name (`decisionbook-hunt`, `decisionbook-browser-proof`, `decisionbook-e2e`, `decisionbook-issue`,
`decisionbook-contracts`) and four agents (review, bug hunt, its lens worker, screenshot capture) into this repository's local Claude Code
settings. It adds a block to `.gitignore` and the team notice row to `.claude/settings.json` ([teams and git](#teams-and-git)). A file of
your own at one of those command paths (your own `.claude/commands/decisionbook.md`, say) stops setup before it writes anything:
it names the file, and you move or rename yours and run setup again. Run by your AI session or a script, setup asks nothing: it takes
git's name, prints the choices of what to protect and the command of each, and leaves them to you. It then says which questions it did not
ask, and why. If you see that line in a terminal of yours, setup did not take it for one: a shell you type into is needed, not a terminal
opened for one command (`docker run -it <image> atlasbound setup`), and no AI tool above it. `atlasbound debug who` says who a terminal is
taken for, and why.

**What to protect.** A protected file needs a READY plan before an AI session edits it; every other file is edited as before.

    atlasbound protect --source
    atlasbound protect "src/**,app.js"   # your own folders and files

`--source` takes the source folders and entry files setup found. What runs your checks and releases (`.github/workflows/`, a
`Dockerfile`, a `Makefile`), the scripts in a tool's own folder (`.github/scripts/`, `.husky/`) and a loose script at the root are not
among them: setup names those as "not in the automatic list", with the command that adds them. The second form takes the paths and
globs you name. A pattern that covers no tracked file is refused and nothing is protected: fix the pattern. Run it again whenever you
want to protect more.

**Work as usual.** Give your session a task. While this branch has no plan, the session is told which paths are
protected, that every other file needs no plan, and is handed the plan pack for the area of your task (not where your
message names only files that need no plan); an AI edit of a protected file without a READY plan is
stopped. You can also start a plan yourself: `/decisionbook <task>`.
The agent researches the code, sends its plan, and shows you its open questions in one message, each with the answer it
proposes. Answer them in any words you like; it then shows you the plan with your answers in it, and your yes to that
plan is a message of its own (an answer, or a rule you state, is not one). Once it is READY, the edits it names go through.
You are not asked twice for a small fix you approve as you ask for it, in the first message of a session: one line, one
sentence that says what to change, then your approval ("I approve it"). A small fix changes nothing anyone sees, pays or loses, as a
rename does; any other change is researched, asked and shown to you first. It opens one plan, of the source files you name
with their own tests and docs (where you name none: one source file with these), with no question open, and the plan keeps your
whole message as the yes. Always asked as before: a second sentence, a question, a quoted or struck-out text, "if",
"when", "before", "only" or "show me" in the request, a second plan, a source file you did not name, and a doc that steers an AI
or binds your company (`AGENTS.md`, terms, a licence).
Where your approval does not count, your AI is told the reason, to pass on to you with the plan it asks your yes for.

The product reads the request by its verb, from a short list in each language, so a plain request can be missed. An English
one counts only where it opens with the verb ("Rename lineFor to lineOf in src/catalog.js", not "In src/catalog.js rename
...") or states the rule with "must", "should", "gives" or "returns"; a Turkish one where it ends in the verb. A doc that
only names what is renamed, such as a README, is not covered either: a plan that holds one is shown to you first.

Which files it covers the product judges by the file's name and place, never by what is in it. It always asks for anything
but code in a source folder (`src`, `lib`, `app` and their like) and the code's own test: a doc, a config or workflow
file, a manifest, a lock file, a secret's file, a shell, SQL or Gradle script, anything in a folder that starts with a
dot. It also asks where a source file's path holds one of these as a word, most of them in longer forms too (`deployer`,
`settings`): config, setting, environment, build, install, deploy, release, publish, migration, seed, login, authorize,
password, token, secret, admin, payment, wallet, refund, delete, remove, destroy (all of them: `SEEN_FIRST` and
`RISK_AREAS` in `contracts/rubric.cjs`). A file whose name does not show its kind is not recognised (`src/ship.js`,
`src/access.js`, a name in another language), so read the diff.

Write no condition into the request itself: the product does not know every way to say one ("Fix it with Emma's agreement.
I approve it." may count as approved). Your AI is told to show you the plan and ask where it reads a condition, a time or
another person's word there, and the plan's record shows the message that approved it. "Go ahead" or "you start" is no
approval; it starts work only beside a question the same message puts off. Where the product recognises that the message
puts off the work itself ("change the file later"), it asks.

**Record a decision on the way.** When you settle something in the middle of the work, `/decide <area.topic> "<what
was decided>"` asks your session to add it to the branch's plan, with your words beside it.

**Hand off.** `/handoff` writes the branch's note: where you are, the next steps, and up to seven lines quoted from your
own messages. Then `/clear` and `/resume-handoff`: the new context starts from the note and from the plan's settled
decisions.

**Close the plan.** When the work is done, commit it as you always do; then `atlasbound decisionbook close <id>`
records the plan's own commits, files and tests, and prints one `git add`, `git commit` command for the plan record
alone. Run before the work is committed, close records nothing and prints the work's own commit first: its subject is the
plan's title, or the line given with `--subject "<what shipped>"` where less or other than the title shipped; a plan with
a question still unanswered asks for that line (`plan-close-subject`), since its title may name a part that was left out.
You do not have to ask for it: a turn of your AI that ends on work no close records is held once (for the work tree as
it is) until it tells you to commit and closes, or tells you what is left, and each message you send is told what waits,
so "what do I commit?" gets that command. Until the record's commit is made the plan stays open: commit one more change
and close again, the new record takes the earlier one's place. Close never rewrites a commit and never asks for
`git commit --amend`. The product never commits for you. The record says who closed it: you,
by name, in your terminal or in a session you prompted; a teammate's plan is closed by a person in a terminal, never by
an AI session.

**Read what was decided** (none of these change anything):

    atlasbound decisionbook show <id>
    atlasbound decisionbook show file:src/store.js
    atlasbound decisionbook related src/store.js
    atlasbound decisionbook find poll limit

`show` prints one plan, or a file, decision, issue, test or commit with its links both ways; `related` lists earlier plans
that touched the same files or area; `find` lists the plans that hold some words.

**Updates.** The steps are in the README, under [updating](README.md#updating-from-an-earlier-version). `atlasbound update` wires the
repository for the installed version and keeps your modules. `atlasbound doctor` says when the two differ: its `on PATH` row names an
`atlasbound` on PATH of another version than this install, and a hook the installed version wires but the repository lacks is listed
with the `fix:` line.

**Stop it.**

- One project, one module: `atlasbound modules off <module>`, typed by you; its data stays, and `modules on`, typed by you too, wires it back.
- One project, all of it: `atlasbound uninstall`, typed by you at your own terminal with the phrase it shows, once it has said
  what it removes and what it keeps. Your plans in `.decisionbook/` stay unless you add `--purge`. Your `.claude/settings.local.json` comes back with every setting of yours and its
  own indent and line ends, not its exact layout: a list on one line comes back over several, `1.0` as `1`, and a file that held
  only `{}` or empty lists goes. AtlasBound keeps no copy of it, since it may hold a token.
- The program: `npm uninstall -g atlasbound` after uninstalling in each repository.

The line with full paths, for a terminal that does not find `atlasbound`
([what to do there](README.md#when-the-terminal-does-not-find-atlasbound)), is shown wherever `setup`, `doctor`, an uninstall, a refusal, a
plan's gate, a contract's check, telemetry or Team sends you to a command only you may run.

There is no switch for one session. A switch your AI session could set in its own environment would switch the gate off,
so turning anything off is your act at your own terminal.

## Where your team's rules live

A source is a place outside the code where your team's answers live: a space in Confluence or Notion, a project in Jira, Asana or
Linear, a Figma file, a knowledge base, an internal site. You name them once, in Claude Code, with `/sources`. It is a conversation:

1. it looks first at what is written down in the repository (its instruction files, its README, its documentation) and in its own memory of
   the project, for the names and addresses of your team's tools;
2. it runs `atlasbound sources scan`, which lists the MCP servers in the configuration files of Claude Code, Cursor, Gemini CLI, Codex and
   Grok, a few command line tools, the git host and the documentation folders. Names only: no token, header or argument is shown, and
   nothing is started. Your AI adds the connectors of your account it sees among its own tools;
3. it shows you what it found and asks which of them to use, what answers live in each, and what else your team uses, with examples by
   kind. It always asks whether there is a company knowledge base, since a search may not find one;
4. it tries each one once and shows you what came back, so a wrong workspace or a login that ran out is found while you are there. For one
   that is not connected yet it says the one next step;
5. it keeps what you named: `.decisionbook/sources.json`, one card for each source. Commit it, so your team shares it.

**Setup asks too.** At your own terminal, once files are protected and while nobody has answered, `setup` and `update` show what is
connected on your computer, by name alone, and ask whether your team keeps rules outside the code. What they find never becomes a source by
itself. "Yes" and "later" record nothing: your AI session asks you at its next start. "No" is kept in `.decisionbook/config.json` with your
name, and nobody is asked again. `atlasbound sources none` says the same at any time, and so do your own words to your AI. The first source
someone names ends it.

**While nobody has answered**, research reads the code only, and that is said to you: your AI is told to say it at a session's start, with
its questions, and again where it shows you the plan and asks for your yes. Nothing checks that it does. `atlasbound doctor` always says
which it is: the sources by name, `none` and who said so, or `not answered yet`. None of the three is a problem to doctor.

**A card** says what a source is called, where it is (the workspace and the space or project), what answers live there, how to search it
and what in it to trust. It can name files (`src/payments/**`) or the start of your ids (`PAY-`): a plan that changes such a file, or a task
or branch that names such an id, must look there. A card can also be for every plan of normal and critical work. Any other card is said in
one line, and your AI looks there when the task touches it. No card may hold a password or a token; one that looks as if it does is
refused.

**One person names them, everyone else connects.** The file travels with git, so a colleague who pulls it has every source, and anyone can
add one later with `/sources` or take one out with `atlasbound sources remove`. On each other computer only the connection is left: at a
session's start the AI is told to say which sources that computer does not reach yet, with the one step for each.

**Each computer reaches a source its own way**: an MCP server, a command, a folder of the repository, its address, or only your own
browser (then your AI asks you to paste the passage). That stays on the computer and is never in the file. In a colleague's clone,
`/sources` or `atlasbound sources bind <id> <via>` says how. `atlasbound sources list` and `atlasbound doctor` show each source and whether
it is set up there.

**When a source cannot be used**, your AI records that and tells you, with the questions. The plan is not READY until a later look
answers, or until you say of that source that the work goes on without it. Your yes to the plan does not say that.

**What it does not do.** DecisionBook calls none of these services, stores no login and refreshes no token: your AI session looks, with the
tools you connected. A look that says it found something is refused until Claude Code reported that a tool of that server, that command or
a fetch answered in the plan's sessions; the tool's name is kept, on your computer, and nothing it said. This shows that a call was made.
It does not show that it was the right page, or that your AI understood it: the plan cites the page, so open it where it matters. What
your AI writes down of a page goes into the plan, which you commit: it is told to copy no secret and no personal data.

To take a source out: `atlasbound sources remove <id>` in your own terminal, or tell your AI in your own words.

## Development methods, the bug hunt and the browser proof

A development method says how a plan is built: which model plans and which builds, how done is proven, which reviews run.

- **Methods.** A plan's level picks its method. A small fix runs none: close waits for no checks and no review. Normal work runs
  `standard`, which also closes with no checks and no review. Critical work runs `critical`, which waits at close for the plan's
  checks green on the work it ships and for a review agent's pass. `e2e` writes the end-to-end tests of a feature that exists.
  You pick another one in your own words for a plan, or in the policy in `.decisionbook/config.json`:
  `{ "method": { "default": "critical" } }` makes every plan wait for its checks and a review.
  `atlasbound decisionbook method` says what each level runs here and lists the methods, `method show <id>` prints one, and
  `method check <file>` checks a method file of your own before `method add` (its first line is
  `"schema": "decisionbook-method/1"`).
- **Models.** The built-in methods run on Sonnet. `{ "method": { "model": "opus" } }` in the policy runs them on Opus.
- **The bug hunt.** It looks for bugs by running the code, and it is part of the `e2e` method: it runs once the tests are
  written. Development methods do not run it.
- **The browser proof.** Where the work touches a file a person sees, close waits for a screenshot a browser tool took on that
  work. A session with no browser tool says so and the close goes on.
- **Bugs with their proof.** `atlasbound decisionbook bug add`, `bug shot`, `bug evidence`, `bug verify`, `bug issue`,
  `bug check` and `atlasbound decisionbook bugs` keep a bug, prove it, build its issue and show every one on a page.

The README's "Development methods" says each in a few more lines, and the CHANGELOG says what each release added.

## Teams and git

**Set up a team in three steps.**

1. One person runs `atlasbound setup` and `atlasbound protect`, then commits `.gitignore`, `.claude/settings.json` and
   `.decisionbook/` and pushes.
2. Everyone else installs once (`npm install -g atlasbound`) and runs `atlasbound setup` once in their clone. Setup sees
   that the team set the repository up, says so, and wires only their machine: it adds nothing git would show, and leaves
   every file that came with git as it came.
3. Plans and decisions arrive with `git pull`, like code.

**The team notice.** The person who sets up first gets one hook row in `.claude/settings.json`; setup says so. Committed,
it reaches every teammate. When a teammate whose machine is not set up starts Claude Code in the repository, their first
message is stopped once per session with what DecisionBook is and the two commands to set it up. Sending the message again
goes on without it. Only a run a person types in (the terminal, the VS Code extension) is stopped; `claude -p`, the SDK, a
GitHub action, a remote run and CI never are. Where the repository is set up on that
machine, the row runs, finds this machine's setup record and stays silent. The row is a `node -e` one-liner with no
dependency, so it works in every shell Claude Code uses. Where `node` is missing, the row fails and the message goes
through. `atlasbound doctor` has a `team notice` row: committed, not committed yet, or off.

**Switching the notice off.** Delete that row from `.claude/settings.json` and commit. A teammate's later setup or update
does not put it back, because a repository your team set up keeps the file git brought. Setup and update never rewrite a
committed row on their own, even one an older version wrote, which still works. `atlasbound setup --team-notice` runs
setup as usual and also writes or refreshes that row; commit `.claude/settings.json` afterwards. A repository set up by a version before the team notice has the `.gitignore`
block but no row: setup and doctor say so, and `atlasbound setup --team-notice`, then a commit of `.claude/settings.json`, adds it.

| | Travels through git | Stays on each machine |
|---|---|---|
| `.decisionbook/` (plans, decisions, `config.json` with what you protect) | yes: commit it | |
| `.gitignore` block | yes: commit it, so every clone ignores the same files | |
| `.claude/settings.json` team notice row | yes: commit it, so teammates are told | |
| `.claude/settings.local.json` (the ten hooks, the allowed commands) | | yes: it names this machine's node and install |
| `.atlasbound/` (traces, setup's record, drafts) and the slash command files | | yes: ignored (the command files in the checkout's own `info/exclude`, where git keeps it; a linked worktree's too) |
| Handoff notes and the excerpts of your messages | | yes: in your home folder, never in the repository |

A plan file is append-only and reviewable in a pull request like any other file. The plans carry each decision in the words
it was given, and `config.json` carries what you protect, so a teammate who pulls is guarded by the same paths. A teammate
gets your plans, not your handoff.

**Taking it out on one machine.** `atlasbound uninstall` removes that machine's wiring only. A file that came with git as
it is (the `.gitignore` block, the team notice) stays as it came, and uninstall names each one it kept.

**Plans follow branches.** A plan records the branch it was started on, and the gate looks for a plan on the branch you
are on. Merging a branch brings its plan files with it.

**Plans out of git (with Team).** Where the plan files must not reach git, add one line `.decisionbook/` to `.gitignore`,
outside setup's marked block, and commit `.gitignore` (where plans were committed before, `git rm -r --cached .decisionbook`
first). There is no setting for it: the line is the switch. The hooks, the gate and every verb work as before on each
clone's own files. Git then carries no plan to a teammate, so DecisionBook Team does: in a clone connected to Team,
`team-client sync` sends the plans and appends to each plan file the records Team holds of the checked-out branch's plans
that the file lacks, a fresh clone included. It only appends, record by record, so nothing written on this machine is
lost. A clone not connected to Team keeps its plans on this machine alone. `close` then prints no commit for the plan
record ("needs no commit: git ignores ..."). A colleague's answer brought by `receive` stays committed under
`.team/answers/`: a decision counts as their words only from a committed file, so do not ignore that folder.
`atlasbound uninstall --purge` deletes the plan folder, and nothing of it is in the history.

**Someone else's decision.** A colleague is credited only for words that are theirs; everything else you say is your own
decision, and what nobody stated is marked as assumed. *You relay it*: paste their words in a form that names them, and
they are recorded as theirs, relayed by you ("said in session"), with the whole sentence beside it. The forms are a chat
line `Emma: …`, the first line under a chat header with a name and a time (`Emma  [2:07 PM]`, `[11/23 2:07 PM] Emma (BA)`),
a bare `Emma:` line with the line or list under it, and the `>` lines under `Emma wrote:` or `On …, Emma wrote:`. A line
you type right under a paste is yours. A relay in your own words ("I asked our designer: keep 100", "Emma says …") is
asked about once, in the chat, before it is recorded: your AI asks "are these Emma's words: …?". Your yes credits them to her, and each
record keeps what was asked and when you said so (`show` says it). Any other answer records them as your own words and the plan goes on;
the same words are asked about again only once you have written to your AI since. Your AI keeps the whole sentence your words stand in,
never a part of it: a teammate's sentence is asked about only when your AI quotes all of it, and a quote of part of a sentence is
recorded as your own words. When a teammate's words are mixed into your own sentence, or you say no, they are recorded as your words. Separate them on an `Emma:` line to credit Emma. *They wrote it down*: point at it ("Olivia answered on the issue, see her comment") or let your
session find it in the issue. It is recorded as theirs, in your session, with the comment's address; the product
reads that address itself (through your own `gh`) and refuses the record when the quoted words are not there. It asks
`gh` only about the host your clone's `origin` names: an address on any other host is not read, whatever `GH_HOST` says, and
a clone with no remote reads none; such a record is refused like one whose words could not be read. An enterprise token of
your environment (`GH_ENTERPRISE_TOKEN`, `GITHUB_ENTERPRISE_TOKEN`) is handed to that `gh` only when your own `GH_HOST` names
that host; otherwise `gh` reads with the login it holds for the host (`gh auth login`; on Windows it is handed `APPDATA`, where
that login lives, and `LOCALAPPDATA`, `USERPROFILE`, `SystemRoot`). It is also handed your company's certificate authority and
proxy where your shell names them (`SSL_CERT_FILE`, `SSL_CERT_DIR`, `NODE_EXTRA_CA_CERTS`, `HTTPS_PROXY`, `HTTP_PROXY`,
`NO_PROXY`), and nothing else. Where your `gh` holds no login for that host, the refusal says so and names
`gh auth login --hostname <host>`. A
sentence you said for yourself ("the rest is fine as you suggested") is yours, never a colleague's. It settles the
open questions only: a decision a colleague made is replaced by words of yours that name it, or by your answer when your
AI asks you about that decision by name (`replace-blanket` otherwise). The same holds wherever you pass their words on:
in the task message, before any question, or later. A question you put off ("as a todo", "not sure yet")
is recorded as put off, in your words: it decides nothing and stays open until you answer it; "not now" or a question of yours is no answer.
A small fix and normal work go on without the answer: the plan holds what stands in for it for now, in your words where you said it ("we
talk about that later, for now start with half up"), else as your AI's assumption. Your AI tells you both before it asks for your yes
to the plan, and that yes starts the work; where the message that puts the question off also says to start ("we talk about it later,
you start"), it may be the yes itself. The plan cannot be closed before you answered. Critical work waits for your answer: a critical plan that an earlier version made READY
beside such a question covers no edit until you answer it, and then goes on with no new yes.

When the plan is READY the reply lists who decided what in plain words ("Emma (BA) said: … · you decided: … · assumed:
…"), and your session shows it to you: correct a wrong name there, before anything is built.

When the issue, a comment or a document names someone else as the one who answers a question, your session addresses it
to them: such a question waits without blocking the plan. Until it is answered, by them or by you, every session start and
`atlasbound decisionbook inbox` name it, in every clone that holds the plan: with the plan, the one it waits for and the
teammate who asked. A teammate who pulls your branch sees it too, marked where it waits for them, so whoever talks to that
person brings the answer.

**Work that starts from an issue.** Name the issue as the work in your task message ("Get issue #12", "fix #12", `GH-12`,
or the address of an issue of this repository), or work on a branch that says `issue` or `gh` before the number (`issue-12`,
`fix/gh-12-export`): the new plan is linked to it (`for issue:#12`) without anyone having to remember. The link is written
only where one issue is named so. A number named any other way links nothing: a pull request, "step #3", a colour, a
version or a date in a branch (`release/2026-11`, `fix/404-page`, `feat/12-export`), another repository's issue, several
issues at once. The issue is the one your task message names: a later message that mentions another issue changes
nothing. A second plan in the same session takes the issue you named after the first. If a link is wrong, say so: the removal is recorded as yours (an `unlink` record with `rel` `for`), the
plan and the issue no longer show it, and the right issue is linked after it.

**Changing a decision.** A later decision replaces an earlier one by naming it. A person's decision is replaced only by a
decision of a person; the AI's own decision never replaces it. The earlier records stay in the file. Inside one plan, a
decision changes by its key written again, naming its own `<plan id>/<key>` in `supersedes`.

**Two answers after a merge.** When two people answer the same question of one plan on two copies of a branch and the merge
keeps both lines, neither answer replaces the other, whatever their order. Where their values differ, every reader (`show`,
`pr`, the plan pack, `related`, `inbox`) names a conflict instead of a decision: each line with its number in the file, who gave
it and their words, and that none holds until the person says which; `git blame` on those lines names who committed each. The
plan is not READY until the person's answer is recorded as that change: in a session, the answer to a question whose
`supersedes` names every line, typed after that question was on record (the AI records the question first, then asks; an
answer typed before it is refused as `conflict-unasked`). That answer ends the conflict at once, also while the plan that
holds it is still a draft; it ends only the lines the question named, and anything else the answer replaces waits for
READY like any draft's. The same value is no conflict; the same words with another value
are. Two plans that replace one old decision under two key names are a conflict the same way, and so are one person's keep of a
decision and another person's replacement of it, in two plans or under two keys: the person's answer names both lines, under
any key, as the answer to a question naming both. In one copy, a replacement of a decision a person keeps names their keep too.
Two shapes of keep against change are not yet seen as a conflict; CHANGELOG (0.25.3, known limits) names them.

**A plan whose decision lost a conflict.** A plan that was READY and already edited its files, whose own decision then stood
in a conflict with another plan's and lost it (the person's answer took another value), may have left code that no longer
matches what holds. That is one open item, said in the same line by every reader of the plan (`show`, `ready`, `close`, `pr`,
`why`, `find`, `related`, the plan pack, the session start, `debug decisionbook`) and counted by `inbox`: the plan, the line
that lost, the line that holds now, the files. Under that plan the gate denies `plan-lost`. Nothing changes your code by
itself: a new plan of those files restores or adapts it. The AI tells you what the code holds and asks you; on your answer it
writes the item's own `{"t":"link","rel":"compared",…}` record on the plan, with a short `why` (what it saw in the code) and
your words (`said`, from a message you typed after the line that holds now was written), and that clears it; a record without
your answer is refused, and nothing else clears it. The plan whose value the person took is
not flagged, and two answers that met inside one plan file are that plan's own change (no item).

**Two people, one task.** A plan id ends in four hex characters of the moment it was started, so two people who start the
same task on the same day write two plan files and the merge is clean; where they disagree, the rules above show it. A
teammate's plan stays theirs: your session plans your task beside it, and your decision never overwrites a line they wrote
(`decision-teammates`); it goes in your own plan and names theirs, so both stand in the records. Whose a line is, git says
(the mail your clone commits as against the commit's author, both through `.mailmap`); set it on every machine, and join
your own mails in `.mailmap`. When you say a decision stays ("keep it at 100"),
your AI records a keep even though no code changes; if a teammate replaced it meanwhile, the merge shows one conflict. The
conflict names whose each line is (a teammate by their git name) and where your answer goes; your answer replaces the other
lines and may keep the one it takes, whose plan then lost nothing. Each person clears the open item of their own plan.

**A merge git could not finish.** Two people who add records to one plan on two copies of a branch append to the same file,
and a plain merge stops with git's conflict markers in it. While a plan file holds `<<<<<<<`, `=======` or `>>>>>>>`, every
reader, `doctor` and the session start say that file has unresolved git conflict markers at its lines, and the plan covers no edit.
Until you commit the file, it may be your work's plan: no new plan is asked for and the gate denies every protected edit
(`plan-unmerged`), until you resolve the merge in git (keep each record line of both sides once). A file someone committed with the
markers in it stops nobody. We recommend one line in the repository's `.gitattributes`, committed: `.decisionbook/*.jsonl merge=union`. Each record is one
line, so git then keeps both sides' lines with no markers, and the rules above show any disagreement they carry.

**Mixed versions.** A teammate on an older version may read newer records differently; CHANGELOG.md says where (a 0.27.1
reader refuses a contract record that holds a kind new in 0.28).
Upgrade together where you can, and run `atlasbound update` in each repository after an upgrade.

## Contracts between modules

**What a contract is.** A contract is a structure at a module's edge that someone outside the module relies on, or that the module
relies on from someone outside: an API, a webhook, an event, a table or file another party reads, an exported function. Your AI
breaks things there most, because the other side is in another folder, another repository or another company. A contract writes
the structure down once, so a change to it is seen before it ships.

**What it is not.** A function inside one module, a private table, log text, styles and a UI component only one user sees are
not contracts. A module has about 3 to 15 contracts, never one per route.

**Three levels.**

1. A promise to the outside (customers, partners): a public API, an outgoing webhook, a CLI, a stored file format.
2. A dependence on a service another company runs: your calls to a payment provider, its incoming webhook, an e-mail provider.
3. An inside boundary between modules or teams of your company: an internal event, a call to a sibling service (through its client
   library or plain HTTP), a table another service reads, an exported function another package imports.

**The card.** One contract is one file, `contracts/<module>/<contract>.card.json`, 20 to 40 lines. Your AI writes it as a draft;
you sign it. `level` is 1, 2 or 3; `side` is `provides` (others expect it of you) or `expects` (you expect it of an outside party);
`scope` lists the globs of the module's code, so work that changes a file there owes the contract's bound tests; `with` names the
other side in words.

    { "card": "contract-card/1", "module": "payments", "contract": "payment-completed",
      "level": 3, "side": "provides", "with": "warehouse, notifications",
      "scope": ["src/payments/**"],
      "terms": [
        { "id": "event.payment-completed", "kind": "event",
          "says": { "name": "payment.completed", "publisher": "payments",
            "fields": [ { "name": "orderId", "type": "string", "required": true },
                        { "name": "amount", "type": "integer", "required": true } ] },
          "text": "Warehouse reserves stock and notifications sends the receipt from this event." },
        { "id": "repeats", "kind": "decision", "says": { "key": "payments.event.repeats" },
          "text": "Delivered at least once; a consumer must accept a repeat." } ] }

A term describes what crosses the wire and never where the code is, so a card stays true through a refactor and does not name the
language the code is written in. Each term is one of seven typed kinds, each with exactly its own keys: `http-route` (method, path,
request, response, errors), `http-call` (service, operation, version, request, response, headers, idempotency), `webhook`
(direction, path, events, signature, idempotency, fields), `event` (name, publisher, fields), `data` (store, name, fields), `export`
(module, name, signature) and `cli` (command, args, format, output, exits: a command-line tool's arguments as typed, its output and
its exit codes). A `decision` term holds a
statement no typed kind can, such as a delivery guarantee; nothing compares it with the code. A field is a name (a dot path), a
type (`string`, `integer`, `number`, `boolean`, `timestamp`, `object` or `array`) and `required`. A schema file you already have
(OpenAPI, JSON Schema, protobuf, Prisma) is referenced by its path and never copied; the card keeps its digest, and `contract check`
says `schema moved` when the file changes.

**Find and add contracts with your AI.** Say "Create the contracts for the payments module." or "Add the contracts of payments.", or
type `/decisionbook contracts payments`. Below Opus at effort xhigh contract finding performs poorly, so finding is for Fable or Opus
only: typed as the skill's own slash command (a `/` before `decisionbook-contracts payments`) the turn asks for Opus at effort
xhigh (in plan mode, in auto mode or under your company's model restrictions the session keeps its model, and
`CLAUDE_CODE_EFFORT_LEVEL` keeps its effort); on a smaller model the AI tells
you so, finds nothing and stops; on Fable or Opus it reminds you of the effort once. The AI takes the module's scope from the one folder that carries its name and says it; it
asks one question only when it takes more than one glob to say the module (several folders, a module spread over layers). It
reads the edges in both directions (what comes in, what goes out, and what the module leans on in another module of your
repository) and says in its answer who takes what from the module and what the module takes from others; a module with more
than 15 other sides is carded whole, never as a sample. It finds each edge's other side, in another repository too when that one is on your machine (it asks you once where it is when it cannot find
it), leaves out what is no contract and says so, and lists the contracts by level with the file and line each rests on and a short
list of what it is not sure of, a disagreement between the two sides among them. It shows every card whole, checks each with
`atlasbound decisionbook contract draft <card file>` and asks "I will add them in this form, OK?". Nothing is written into your
repository before your yes. Your own notes for finding, in `contracts/finding.md` (what an edge looks like in your code, paths to
leave out, who the other sides are, rules you want kept), are read first and never changed by the AI. When the module has cards
already, the AI compares them with the code as it is now and says what is unchanged, changed, new and gone; it deletes or
rewrites no card without your yes. To add one contract, say "Add a contract: shipping posts
/webhooks/shipping with orderId, status and a time", or type `/decisionbook add contract` and your words: the AI turns them into one
card, asks only what the words lack, shows it and asks again before it writes.

**Tests, and `contract check`.** A card on paper catches nothing; a test that runs does. The AI offers one test for every typed term,
written in your repository's own test runner and language and named by the term id. It proves each test once: it breaks the term in
the code, sees the test fail, restores the code and sees it pass. Then it proposes the test for the term with
`atlasbound decisionbook contract test <card file | pin> <term id> --command "<one line>" --file <test file>[,<file>...]`. The command
is the runner's own, one line, for that one test, run from the repository's root; one of its words is the test file's path, and
nothing in AtlasBound knows your framework. `--file` names the test file first, then, comma-separated, every other file its run reads
(a shared helper, a fixture, the runner's config). No rule over a command's words can tell a test runner from `echo`, so the binding
counts only once you read it and confirm it in your own terminal: `atlasbound decisionbook contract confirm <card file | pin> [<term id>]`.
It shows each binding (its command, every file it covers, a plain warning where the command cannot fail, such as `true ...` or
`... || true`) and asks you for each, or once for all with `--all`. Your yes is SIGNED with your contract key (the one `contract
key` made for `publish`; make it first, and trust it once with `contract trust --seat <you> --key <key>`), over the exact command,
the card or pin file and every covered file with its digest: the test file, the files `--file` named, and the runner's own files
the table in DecisionBook's `contracts/runners.json` lists for the command's runner (the first word after any `NAME=value` and
`env`), each by its exact name in its folder's listing and signed as absent where it is not there (one that appears later reads
`test changed`): `package.json`, `.npmrc` and the lockfiles for node, npm, npx, yarn, pnpm and bun; `GNUmakefile`,
`makefile` and `Makefile` for make; `pyproject.toml`, `setup.cfg`, `pytest.ini`, `tox.ini` and every `conftest.py` from the test's
folder up for pytest and python3; the Go, Cargo, Ruby (bundle, rake), Maven and Gradle equivalents. A runner the table does not list
covers none of its own files: name them with `--file`. A one-line `node -e` or `python3 -c` gets the same warning as `true`. A confirmation counts only where its signature verifies against a
person's seat in `.treaty/trust.json` and covers the row's own command: a row someone rewrote by hand, by script or in a commit
reads `bound, not confirmed`. A later change of any covered file reads `test changed` (the card or pin: `contract changed`) until
you confirm again; line ends are not content, so a Windows checkout reads the same. A file the run reads that you did not name and
that is no manifest of the list (an imported module, a fixture under another name, a `node_modules` package) is not covered. AtlasBound runs nothing itself: when the AI session runs a bound
command, its green or red is kept with the files it ran on, from the AI host's own report of the command's end (a report piped into
the hook from the AI's shell is not heard, and the shell gate denies that command; on macOS the host's call is told apart, on other
systems this is a named limit). `atlasbound decisionbook contract check` then shows each term as `verified` (you confirmed it and
its test ran green on the contract's files as they are), `broken` (red), `not run` (no run on these files), `bound, not confirmed`,
`test changed`, `contract changed`, `no test` (a `decision` term, or one with no test yet), `schema moved`, `bound twice` (a merge
joined two bindings) or `stale` (a pin moved since its test was bound). It ends non-zero on `broken`, `schema moved`, `test changed`
and `contract changed`. `verified` does not say that the test can fail: only a term broken once and seen red shows that. Until you
sign, a bound test protects nothing, red or green: the check's last line counts the bound terms not confirmed and names
`contract confirm <card|pin> --all`.

**In CI.** Runs are kept on the machine that ran them, so on a CI runner or a fresh clone a plain `contract check` says `not run`
for every bound term. Add `atlasbound decisionbook contract check --run --base origin/main` to CI, with the branch it merges into,
fetched there first (where it is missing no key is trusted, and every term fails): without `--base`, a key added in a commit of the same
work counts. It runs each bound command whose signed confirmation verifies, once,
from the repository's root through `sh -c` (on Windows a `sh` must be on PATH), hands it PATH, HOME and a few locale variables
(`--env <name,...>` names more), stops it after 600 seconds by killing its process group, and judges on those runs. It exits 1 on
a broken term, a bound term not verified (not confirmed, not run, stale, bound twice), a typed term of a level-1 card with no test,
and everything the plain check fails on. It runs no command without a signature of a trusted seat over that very command. It is
refused where an AI session marks its processes (or an AI host stands above the terminal): there the session runs the bound command
and the AI host reports its end; a session that strips its marks gets the commands' real exits and keeps nothing. Its PATH holds no
folder of the repository, so write a runner from `node_modules/.bin` as `npx jest ...` or `npm test -- ...`. CI trusts the seats
.treaty/trust.json names: a change to that file is a change of who is trusted. So the check names, for each confirmed term, the seat
and the head of the key that signed it, and says `TRUST CHANGED` where .treaty/trust.json differs from its base (`--base <commit>`,
else the plan's start with `--plan`, else HEAD); a term signed with a key added since that base reads `unconfirmed (key added in this
work)` and fails. A key you added yourself with `contract trust` on this machine is the exception there: your home folder keeps that
you did, so your own confirmations count at once, the first plan's close included. That holds without `--base`; a base named on the command
line decides alone. In CI, give the branch it merges into: `contract check --run --base origin/main`. So the order is: `contract
trust`, commit .treaty/trust.json and merge it to main, and only then do confirmations signed with that key count in CI.

A plan's work that changes a file in a card's scope or under a pin's paths, the card or pin itself, or a bound test file (what
differs from the plan's start, a merge included) cannot close until every bound test of that contract ran green on what it ships
and you confirmed each binding over its files as they are, whatever its method; `contract check --plan <id>` lists what a plan
owes. A term with no bound test owes nothing: `no test` is said, not held. The end of a turn tells the session once for each state of
its work, and a work with no plan is held by nothing: run `contract check` to see it. In CI the tests are ordinary tests of your
repository, and `contract check --run --base origin/main` (above) runs the bound ones and fails on a break.

A term is bound once by the AI, and the binding is its proposal. Confirming, changing or removing a binding is yours:
`contract confirm` above and `atlasbound decisionbook contract unbind <card file | pin> <term id>`, typed in your own terminal. A
row rewritten by hand, by a script or in a commit reads `bound, not confirmed` unless it carries a signature of a person's seat
`.treaty/trust.json` trusts; the check shows the seat and key of every signature and every key added since the base, and a key added in
the work signs nothing.

**What these checks are for.** They stop an AI session from passing a broken contract by mistake or by a shortcut: rebinding a
term, editing the bound test or a runner file, rewriting or forging a row, adding a key to `.treaty/trust.json`. Each is refused at the
gate, or shown by `contract check` and caught in CI by `contract check --run --base origin/main`. They are not a wall against a
session that deliberately runs code to read your key file: a program run as you can read what you can read. The gate refuses a
shell line or a write's target path that holds your key folder's path (`~/.atlasbound/treaty`, in the spellings a person types: `~`, `$HOME`, quotes, `//`,
case), a recursive read in a shell command (`find`, `grep -r`, `rg`, `tar`, a copy's sources) from it or a folder above it, and a
write of `.treaty/trust.json` by a write tool or by any command of a shell line that names it and is not a reader
(`cat`, `head`, `tail`, `grep`, `wc`, `jq`, `diff`, `ls`, `git diff`, `git log`, `git show`, `git blame`; not `less` or `rg`, which can run another program); a write tool, only where its target is the trust list. What a write puts into a file is never
read: a document may name both paths. Your AI's own read
tools (Read, Grep, Glob) meet a deny rule setup writes into `.claude/settings.local.json`: Claude Code refuses them there itself, in
every spelling of the path and through a link, and leaves the key out of a search from a folder above. A shell command is not seen
through a path built in code, a link to the folder made first, or a `cd` into it followed by a relative read. Your key
itself is locked with a passphrase you type at your own terminal, when it is made and again at each signing (confirm, publish); it
is kept nowhere, so a program that reads the key file holds only its ciphertext: the key is sealed with AES-256-GCM under a key scrypt
stretches from your passphrase (N 2^15, r 8, p 1, 32 MiB a guess), and a passphrase under 12 characters is refused. AtlasBound refuses to
sign with a key made before 0.28.1 (it has no passphrase), but while the trust list holds its public key any program that reads its
file still signs as you: `contract key` moves it aside and makes a locked one, then trust the new public key, take the old one out
with `contract trust --remove --seat <s> --key <old key>` (what it signed then reads unconfirmed), commit, delete the old file and
confirm again; every refused signing prints these steps. Review a change to `.decisionbook/contract-tests.ndjson` and to `.treaty/trust.json` like code.

**Signing is yours.** Five steps, each under `atlasbound decisionbook contract`; `key`, `trust`, `publish` and `accept` (and
`confirm` and `unbind` above) are typed by a person in their own terminal and are refused in an AI session. The AI prints the lines for you and never runs them. A card
with `side` `expects` (a level 2 contract with an outside service) is committed and tested, not published: nobody on the other side
reads your signature.

1. **Key** (the provider, once per device): `contract key --seat <id>` makes this device's signing key in your home folder,
   locked with a passphrase it asks you twice (typed unseen; every signing asks it again), and prints its public half.
2. **Trust**: `contract trust --seat <id> --key <public key>` and `contract trust --policy <address>` say whose signature and
   which policy a repository trusts, in `.treaty/trust.json`; commit it with `.gitattributes`. The provider runs both in its
   own repository before the first publish: a publish that lacks the policy is refused and prints the line to run. The owner
   of the consumer's repository runs both there, with the seat, key and policy the provider gives.
3. **Publish** (the provider): `contract publish <module> <contract> --terms <card file>` signs a revision and appends it to the
   contract file, and prints its digest and revision. Commit the file and push.
4. **Offer** (the provider): give the consumer the link of the contract file at that commit, with the digest and the
   revision. `contract show --source <link>` reads and verifies it and shows its terms; anyone may run it.
5. **Accept** (the consumer): `contract accept <pin> --source <link> --digest <d> --revision <r>` writes the pin
   `.treaty/pins/<pin>.json` for exactly that version, after it was read and verified here. A first pin also names
   `--consumer <module> --paths <glob,...> --provider-module <module> --contract <id>`. Commit the pin.

`--source` is a link to a host such as GitHub. Where the remote is a local folder or has no web link, fetch the provider's clone
into the consumer's, then give `--local <commit> --path <file>` in place of `--source` to `contract show`, `contract diff` and
`contract accept`: the file is read from your own git objects.

**What the provider hands the consumer.** Three values for trust: the seat, its public key and the policy address. Three for accept:
the link (or the commit and the path), the digest and the revision. `contract publish` prints all of them at the provider's
terminal; an AI session may not read `.treaty/`, so the provider copies them from there.

**Where the files live.** The cards are yours and committed: `contracts/<module>/<contract>.card.json`. The bindings of tests to
terms are committed too: `.decisionbook/contract-tests.ndjson`, one row a line (with your signed confirmation once you confirmed
it: your seat, the signature, and the files it covers with their digests), and a line in `.gitattributes` that lets two branches
merge it; an AI session's own write there is asked of you, or refused
where no one is asked. `publish` writes the signed
revisions to `.treaty/provided/<module>/<contract>.jsonl`, `accept` writes the pin to `.treaty/pins/<pin>.json`, and `trust` writes
`.treaty/trust.json`; commit all of them. An AI session's tools and shell commands that name a file under `.treaty/` to write it are
asked of you or refused, and a write of .treaty/trust.json is always refused; a program that builds the path is not seen.

**A pin never moves.** When the provider publishes a new revision, the consumer's pin still holds the old one and `contract check`
still says it holds. Run `contract diff <pin> --source <link>` (or `--local <commit> --path <file>`) to see what changed, then run
`contract accept` again with the new digest and revision.

**Who uses my contract.** `atlasbound decisionbook contract show <module>/<contract>` shows a card with the pins in this same
repository that rely on it. A consumer in another repository is not visible from the provider's: the provider hears of it from
that repository's owner.

**The list.** `atlasbound decisionbook contract` lists the cards and the pins by level. A card is a draft, published, or changed
since it was published (its terms or its level are no longer what the accepted revision says: publish it again). A pin whose
provider is in another repository is listed apart, and `contract show <pin>` says its level from the signed record.

## Privacy

PRIVACY.md is the full statement; this is its outline, and where the two differ, PRIVACY.md holds.

- **Where it runs:** on your machine, when your Claude Code session calls its hooks or you type a command. Your code and
  your records stay there; the one thing that leaves is the daily usage report under Telemetry below.
- **In the repository:** setup's wiring, `.decisionbook/` (plans, decisions, assumptions, checks and its config; a
  decision, a confirmation and a plan set aside hold your answer in your own words, by design), and under `.atlasbound/`
  the trace, setup's record, telemetry's local files and `drafts/` (a record your AI session wrote for a command, removed
  once the command took it, kept when it was refused: it may hold your sentence; out of git like the rest of `.atlasbound/`).
- **In your home folder,** under `~/.atlasbound/`: per repository, the name your decisions are recorded under, the statements
  DecisionBook took from your prompts and Handoff's notes, journal and edited files; and whether you turned telemetry on. On macOS and Linux the product makes it
  your user's only (folders 0700, files 0600, tightened again at each write); Windows has no such modes, so there the
  folder has the permissions it inherits from your user profile, which on a default profile are your user's, the system's
  and the administrators'.
- **What it sends:** the daily usage report under Telemetry, and nothing else. Your code, records, prompts and paths are
  never sent. What the hooks add to your session goes where that session already goes. No command starts a model or your
  `claude` command line.
- **Telemetry:** on by default during the beta, from the moment its notice has been shown to you (by setup at a plain
  terminal, or by Claude Code at a session start): one report per module and finished day of step counts, time ranges and
  outcome codes goes to api.atlasbound.dev, at most once per UTC day for each repository. `atlasbound telemetry next` prints
  every byte before it leaves and `history` what left; `atlasbound telemetry off`, typed in any folder, stops it for every
  repository;
  `atlasbound telemetry reset --forget` has the server's copy deleted. In a clone connected to your company's DecisionBook Team,
  the reports go to that Team server and no other place; a committed `.team/home.json` or `ATLASBOUND_DATA_HOME` holds
  them on the machine until the clone is connected. A report goes only to the place that held when it was made: one made while a
  data home held it never goes to AtlasBound, whatever is set later. A notice, or your yes or no, holds for the one place it names:
  where a repository's reports go elsewhere, you are told first, and nothing leaves before. Every field: PRIVACY.md.
- **Analytics:** off until you turn it on in a repository. On, `atlasbound analytics` shows what DecisionBook measured from
  the plans opened since then, read from their own records; only the switch is stored, and nothing of it is sent.
- **Team analytics:** in a clone connected to your company's DecisionBook Team with its module on, `team-client sync` sends that
  Team server the counts and sums of ten measures of each finished day and of the day under way (plans to READY and their times, questions,
  gate stops, tokens, prompts and waits), only where the repository's Analytics is on: on a company's own server it is, until
  an administrator turns it off; where we host Team, an administrator turns it on. They go to your own
  Team server, never to AtlasBound, and the telemetry switch above neither stops nor starts them; a person's own numbers show only
  to an administrator who turned per-person on.
- **Removing it:** `atlasbound uninstall`, and `--purge` for the data it kept.

## Settings

| Where | What | Who changes it |
|---|---|---|
| `.decisionbook/config.json` `protect` | the paths and globs an AI edit needs a READY plan for | `atlasbound protect`; `--none` is yours only |
| `.decisionbook/config.json` `danger` | paths that make any plan naming them critical work | you, by hand; an AI edit there asks you first |
| `.decisionbook/config.json` `risk` | this repository's own risk areas: the folder or file names that make work critical unless you waive it, in place of the built-in ones, or beside them where the list holds the word `built-in` (`[]`: none) | you, by hand, or by your answer that an area is risky from now on; an AI edit that takes an area out asks you first |
| `.decisionbook/config.json` `answer` | your answer to setup's protect question, with how it was given; under `sources`, that this repository has no outside source, with who said it and how | `atlasbound protect` and `atlasbound sources none` write it |
| `.atlasbound/cli/config.json` `hookTraceDays` | how many days of hook trace files are kept (default 14, at least 1) | you, by hand |
| `atlasbound modules`, `modules on` / `off <module>` | which modules are wired in this repository; turning one off keeps its data | `on` and `off` are yours only |
| `atlasbound analytics on` / `off` | local analytics in this clone: on, each plan opened from then on is measured from its own records (time to first READY, grounding gaps, time to close) and `atlasbound analytics` shows it; the switch is `analytics` in `.atlasbound/cli/config.json`; nothing is sent | `on` is yours only, at your own terminal; `off` anyone's, your AI session too |
| `atlasbound pin <x.y.z>` / `pin off` | the one AtlasBound release this repository stays on, in `.atlasbound-version` at its top, which you commit; the update notice then names that release instead of the latest (and asks no registry), and `doctor` says when this machine has another; it warns, never blocks; where an add-on holds the version for the repository, its setting stands and `pin` says so; `atlasbound pin` says what holds it | yours only, at your own terminal; an AI edit of the file asks you first |
| `atlasbound telemetry on` / `off` | telemetry for your user on this machine, typed in any folder: `on` in the repositories whose reports go to the place it names above the phrase (another place is told to you first), `off` in every repository; a report already waiting in a repository never leaves while it is off, and `atlasbound telemetry off` typed in that repository deletes it | `on` is yours only, at a plain terminal |

**Levels.** A plan runs at one of three levels: `micro` (a small fix), `normal` or `critical`. The agent proposes the level
and code only raises it, from what the plan touches: its planned paths and the shared consumers it names, never the words of
its title or reason. One rule, by what the plan touches and never by
its size: a path under `danger` or a database schema or migration path makes the work critical and is never waived; a risk
area or 3 shared consumers make it critical unless you waive it. A small fix is work that changes nothing anyone sees, pays
or loses: its kind is `refactor` (a rename), or it writes only tests, fixtures or docs. Any other change runs as normal work,
one line in one file too, whatever the file is named, so its open rules are asked. So does a refactor of more than 2 source
files (their tests and docs do not count), of a glob or of a shared or entry path. Nothing checks the word `refactor`: the level
line says it, and the diff shows it. No level proposed is critical; a proposal is never lowered
(`core/level.cjs`).

A risk area is where a mistake costs money or lets the wrong person in. A planned path is in one when a folder of it, or
its file before the first `.`, is named so, whole: `src/auth/token.ts`, `lib/billing.py` and `app/payments/**` are;
`src/orders/authToken.ts`, `src/ui/SessionList.tsx` and `src/orders/price-label.ts` are not, and a test, fixture or doc
path never is. The built-in names are `auth`, `login`, `password`, `permissions`, `billing`, `payment`, `payout`,
`refund`, `invoice`, `subscription`, `checkout`, `kyc`, their close forms and a few more (`RISK_AREAS` in
`contracts/rubric.cjs`). Those for payments, payouts, refunds, invoices, settlements and authorisation count inside a name
too, as a word of it: `src/orders/payment-handlers.ts` is in a risk area.

Your repository can name its own: `"risk": ["auth", "pricing"]` in `.decisionbook/config.json` stands in place of the
built-in list, each name read whole, and `"risk": []` switches risk areas off. With the word `built-in` in the list, the
built-in areas stay in force beside your own. You can edit the list by hand. When you say a piece of work is risky and
answer that its area is risky from now on, that area is written into the list for you, to go with your next commit; where
the built-in areas are in force, their names are written out beside the word `built-in`, because release 0.33.3 reads the
names alone. An AI edit that takes an area out asks you first.

The level line always says why: the signal and the path that holds it, or what keeps the level as proposed; an area your
repository names is said as "named in this repository's `risk` list", and a built-in area your list leaves out is named
on the line too. What READY needs at each level, from the rubric (`contracts/rubric.cjs`):
- small fix (`micro`): 1 research record on a file read; the files it plans; every blocking question answered; nothing placed nowhere that a person decided; a
  decision for each danger path; your yes, after your last answer.
- normal: those, and 3 research records on files read, a success signal with the kind of work, one check, a command that runs it, the standards asked where a
  new file goes, 3 forks settled (or a stated reason none is left), a repro for a bug, a precedent for a user-interface file.
- critical: those, and 5 research records on files read, the feature it changes, 2 checks, a task per check, actors, 3 edges,
  the impact on shared consumers, 5 forks, a risk and a rollback.
- at every level, each [source](#where-your-teams-rules-live) the work must look in: a look that answered, or your own word to go on
  without it.

**Switches the product reads.** `DO_NOT_TRACK` set to any value but empty or `0`, `ATLASBOUND_TELEMETRY=0` and `CI` turn
telemetry off for the process they are set in, whatever else says; no variable turns it on. `ATLASBOUND_NO_UPDATE_NOTICE`,
`NO_UPDATE_NOTIFIER` and `CI`, set to a value that is not empty, keep the update notice away; the telemetry switches do not. `NO_COLOR` turns `doctor`'s colours off and
`FORCE_COLOR` turns them on where no terminal is (`0` or `false` off). Handoff's
one context notice comes when a session passes 55 % of its model's context window; it reads Claude Code's own
`CLAUDE_CODE_MAX_CONTEXT_TOKENS` and `CLAUDE_CODE_DISABLE_1M_CONTEXT` to know that window.

## Troubleshooting

**Start with `atlasbound doctor`.** It checks what is installed and wired, asks the hooks one test question, and ends
`doctor: ok` (exit 0); otherwise it names each problem with what to do (exit 1). `atlasbound status` is the quick look
without the checks.

| You see | What to do |
|---|---|
| `not-a-repo: ... not inside a git repository` | run `git init` there first, or name the repository with `--target` (every relative path of the command is then read from that folder); only `telemetry`, `whoami`, `leftovers` and `debug who` run in any folder |
| `hooks firing: not measured` in doctor | restart Claude Code in the repository, so it loads the hooks |
| `gates off: the node or program its hooks name is gone` | run `atlasbound setup` (or reinstall `atlasbound`), then restart the session |
| doctor shows the hooks as not wired after an upgrade | run `atlasbound update` in that repository |
| `AtlasBound needs Node 22 or newer` | install AtlasBound with Node 22 or newer; your project can keep its Node |
| a decision refused as not yours | answer in a typed message: the words recorded as yours must be in a message you typed in that session; a choice picked in a question dialog is no typed message |
| `config-invalid` | AtlasBound's own settings file (`.atlasbound/cli/config.json`) does not read; doctor names it, and every command but a hook, help, `doctor`, `debug doctor` and `debug trace` refuses until it is fixed |
| `policy-unreadable` | `.decisionbook/config.json` does not read: until you repair its JSON every AI write asks you, and doctor names the file and ends `problem` (exit 1); reading the plans goes on |
| `sources-unreadable` | `.decisionbook/sources.json` does not read, after a merge for example: no plan becomes READY until you repair its JSON; the refusal and doctor say what is wrong |
| `source-not-looked` | your AI recorded a look no tool call stands behind: it looks now, or records that the source could not be used; where the source is reached another way here, `atlasbound sources bind <id> <via>` says how |
| your first message stopped with "this repository uses DecisionBook ... not set up on this machine" | your team committed the team notice: install and run `atlasbound setup`, or send the message again to go on without it for this session |
| an AI edit goes through with no plan, and doctor's `gate answering` row says `not wired` | this clone is not set up on this machine: run `atlasbound setup`, then restart Claude Code |
| `on PATH ... is <version>, this install is <version>` in doctor | two installs on one machine (another Node's, another prefix's): install `atlasbound` again with the Node you use |
| hooks stopped after you switched Node with nvm | the hooks run the Node setup found, and fall back to a `node` on PATH outside the project; if both are gone they say `gates off`: run `atlasbound setup` with Node 22 or newer. nvm-windows switches Node for the whole machine: keep it on 22 or newer |
| a command refused with `atlasbound: <code>: <why>` | nothing was done; the line says why, and `--json` gives it as one object |

**What went wrong, step by step:** `atlasbound debug trace --last` shows the steps of the newest work and how each one
ended.

**Leftovers of a version before 0.25.** That earlier, closed product left hook rows, a server and logs in your home
folder. Close every Claude Code session that was open before you upgraded and start it again, then run
`atlasbound leftovers`: it lists what is left, and `atlasbound leftovers remove` (yours only) takes it out after keeping
a copy of each file in `~/.atlasbound/leftovers-backup`. CHANGELOG.md says what that version sent.

**Windows.** The hooks need Git Bash (it comes with Git for Windows). The README's Windows section has the rest.

## FAQ

**How does DecisionBook differ from keeping notes, or from a long chat history?**
It works before the code, not after it: an AI edit of a protected file waits for a plan you said yes to. What it keeps is
narrow and checked: a decision recorded as yours must quote words you typed in that session, so an answer the AI guessed
cannot be recorded as yours. And it keeps it where code review already happens: plain JSON lines in the
repository, one file per plan, linked to the files, checks and commits of that work. It makes no model calls of its own.

**Does it need an API key, or call a model?** No. The only AI involved is your own Claude Code session.

**What does it cost?** Nothing: no account, no server, no model calls of its own. What its hooks add to your session's
context is the only cost, and it is counted in your session's own usage.

**What does it add to git?** `.decisionbook/` (one file per plan, and `config.json`), setup's `.gitignore` block and the
team notice row in `.claude/settings.json`. It never commits, rewrites history or changes a commit: you commit these files
yourself.

**Does my team need it too?** Each person who wants the gate and their decisions recorded installs it and runs setup once.
A teammate without it still gets the plans with `git pull`, and the team notice tells their Claude Code session once that
the repository uses it. Their AI edits are not gated until they set it up.

**What is it not?** Not a sandbox: it guards the AI's edits of the files you protect, and a person or a program outside
the session is not stopped. Not a chat log, a code map or an agent memory: it keeps plans and the decisions a person made,
tied to files, not the conversation or a model of your code.

**Does it commit or push for me?** No. You commit your work; `close` then prints the one `git commit` command for the plan's record, and you run it.

**Does every edit need a plan?** Only an AI edit of a file you protect. A plan covers its files: an edit inside a READY
plan goes through, and a protected file the plan does not name is asked first.

**Can my AI record an answer I did not give?** A record whose words are not in a message you typed in that session is
refused. The product does not check that the AI understood you: `atlasbound decisionbook show <id> decisions` prints
your words beside the value it recorded.

**Does it work with other coding agents?** Not yet: it is built and tested for Claude Code.

**Is Bound needed?** No. Bound is a separate, closed add-on; nothing in this package needs it.

## Why

A decision made in a chat lives as long as the chat. After `/clear`, a new session or a new teammate, the agent either
asks again or picks for you, and nobody can see later why the code is the way it is.

So DecisionBook moves the questions to before the edit, when an answer is cheapest, and asks only what the code, git or
an earlier plan cannot answer. It keeps the answer in your words, because the AI's reading of what you meant is not the
same thing as what you said. It keeps it in plain files beside the code, because that is where a reviewer, a teammate and
the next session already look. Handoff exists because a context window ends long before the work does.

It adds no model and no server, so it costs no tokens of its own beyond what it adds to your session, and your code goes
nowhere it does not already go. The README's experiment shows what it did, and did not, change on one long task.

## What was run for each release

What was run on Windows is in the README's Windows section. On macOS:

- 0.25.4 with real Claude Code sessions. 0.25.5, which is 0.25.4 with one security change, from its packed package with no model.
- From 0.25.6 on, each release from its packed package with no model. 0.25.6: a clean install, an upgrade from 0.25.5, `doctor`, the
  modules on and off, and a plan and a handoff through the hooks `setup` wrote. 0.26.0: a clean install, an upgrade from 0.25.6,
  `doctor`, a plan with a question and its answer, a handoff, and a plan that rests on a pinned contract, through the same hooks.
- 0.26.1 to 0.31.0 the same way as 0.26.0, each with an upgrade from the release before it. 0.28.3 was upgraded from 0.28.1, and 0.29.0
  from both 0.28.3 and 0.28.1.
- 0.32.0 in the in-company flow without Docker. 0.32.1 as the ones before, with company sign-in against a local OpenID Connect provider.
- 0.33.0: setup, a company's own Team server, a connected clone, and its turns shown on the Analytics page of a browser.
- 0.33.1: a company's server and its connected clones, updated from 0.30.2.
- 0.33.2: a clean install, setup with each of its answers, `doctor`, a plan to READY through the hooks, a teammate's clone, uninstall, an update from 0.33.1, and a company's server with a connected clone, a question and its answer.
- 0.33.3, on macOS with real Claude Code sessions (one model, one effort level): requests that leave a rule open, with the file protected, not protected and with nothing protected; a plan to READY over three messages; a knowledge base behind an MCP server that answers, and one that refuses the login; and an update from 0.33.2. Not run on Linux or Windows.
- 0.33.4, on macOS with real Claude Code sessions: the same requests again, a rule put off with "later, start with …", a small fix approved in the request in Turkish, and an update from 0.33.3; Team's pages in a browser at desktop and phone width, with two seats. Not run on Linux or Windows.

## Record format

A plan is one file, `.decisionbook/<id>.jsonl`: one JSON object per line, appended, never rewritten. The id is the date
where you are, the title's words in ASCII (a title with none, such as a Japanese one, gives the branch's) and four hex characters of the moment it was
started (`2026-11-04-login-times-out-3f9a`; `-2` when taken); an id written by an earlier version stays as it is. Each line is stamped with `at`, the time it
was stored. The first line is the `plan` record and carries `"schema": "decisionbook-record/1"`. Readers ignore unknown
keys; a changed field takes a new major version, and a file of another schema is refused, not guessed at.

The same contract ships as data any language can read: `contracts/record.json` of the `decisionbook` package
(`packages/decisionbook/contracts/record.json` in the public repository).

**Field types:** `str` non-empty text; `word` one token, no spaces or quotes; `id` letters, digits, `_`, `.` and `-`;
`ref` a `path:line`; `int`, `bool`; `[]` a list of them; `?` an optional field.

| `t` | Fields | What it is |
|---|---|---|
| `plan` | `schema`, `id`, `title`, `why?`, `success?`, `goal?`, `kind?`, `level?`, `tags[]?`, `branch?`, `head?`, `by?` | the first line; `kind`: bug, feature, chore, refactor; `level`: the AI's proposal |
| `amend` | `title?`, `why?`, `success?`, `goal?`, `kind?`, `level?`, `tags[]?` | a later change to the plan's own fields |
| `research` | `tool`, `asked`, `answer`, `source?`, `settles?` | what was asked of the code and what it answered; `settles` (with `source` a `ref`) names the decision a code fact closed |
| `research` (tool `run`) | `tool`, `command`, `observed`, `source?`, `settles?` | a command that was run and what it showed |
| `research` (tool `source`) | `tool`, `source`, `state`, `asked?`, `answer?`, `ref?`, `observed?`, `settles?`, `said?` | a look in a source your team named: `source`, its card; `state`: found, empty, stale or conflict (with `asked`, `answer` and `ref`, the page or item), or login-needed, denied, unreachable or not-set-up (with `observed`, the error in short); `said`: the passage you pasted |
| `pointer` | `tool`, `asked`, `answer`, `source?` | another tool's answer, kept beside the research, never counted as research |
| `question` | `q`, `text`, `decides`, `whyNotCode`, `blocking?`, `proposal?`, `to?`, `source?`, `supersedes[]?` | a question for the person: the decision it unlocks, why the code cannot answer it, the proposed answer; `to` addresses someone else |
| `decision` | `key`, `value`, `why`, `by`, `said?`, `saidBy?`, `answers?`, `effect[]`, `supersedes[]?`, `keeps[]?`, `scope?`, `proposed?`, `files[]?`, `source?`, `head?`, `revises?` | `value`: what the AI understood was decided; `revises`: written by the product alone on a change of the plan's own decision, the `at` of the line it replaced; `said`: the words it holds, as typed in the session or read at `source`; `by`: who recorded it, set by the product: the person's name as kept on their machine (`atlasbound whoami`), or `ai`; `saidBy`: the teammate whose answer it is, with `source`: where it was said ("said in session", or the address the product read it at); the AI sends `whose` and `said`, never `by` or `saidBy`; `effect`: what it changed in the plan, as `kind:value`, required when the decision answers a question (`decision-no-effect`) |
| `assumption` | `text`, `why`, `changes`, `q?` | what the AI took as given; never an answer, never a person's; `changes`: `nothing-seen`, or `outcome` (someone would see, pay, lose or get something different: refused, it is a question, but where `q` names one you put off) |
| `confirm` | `by`, `said`, `amended[]?`, `request?`, `open[]?` | the person's yes to the plan, in their own words; `request`: the time of the message, where the yes came with the request of a small fix; `open`: the questions that message put off |
| `check` | `id`, `text`, `how?`, `command?` | how the work is checked; `how`: unit, component, e2e, manual |
| `item` | `kind`, `text`, `covers[]?`, `file?` | one lens of the plan; `kind`: actor, feature, edge, impact, consumer, precedent, repro, risk, rollback, task, non-goal, no-fork |
| `item` (kind `step`) | `kind`, `order`, `file`, `change`, `verify`, `after?` | one ordered implementation step |
| `item` (kind `gap`) | `kind`, `gap`, `status`, `text`, `source?`, `run?`, `q?` | one gap closed; `status`: evidence, asked, na |
| `link` | `rel`, `to`, `why?`, `source?`, `by?` | a relation to a file, test, issue, commit, plan or handoff (table below) |
| `waiver` | `reason`, `by`, `said?` | a lower level than a soft signal asks for, and who approved it |
| `note` | `text`, `by?` | a free note |
| `aside` | `by`, `said` | the person set this open plan aside, in their own words |
| `later` | `answers`, `by`, `said`, `start?` | the person put a question of the plan off ("as a todo", "not sure yet"), in their own typed words (`start`: the time of the message, where it also said to begin): it decides nothing, the question stays open, and every reader says who put it off; with an `assumption` for its `q`, a small fix or normal work waits for your yes alone, critical work for your answer |
| `skip` | `source`, `by`, `said` | the person said that this work goes on without a source that could not be used, in their own typed words |
| `unlink` | `rel`, `to`, `why`, `by` | the person removed a link the product wrote: `built-on`, or the issue link (`for`) |
| `ready` | `scope[]`, `level?`, `head?` | the plan became READY and froze: its planned paths |
| `closed` | `own[]` (`sha`, `subject?`), `files[]`, `tests[]`, `other`, `unplanned?`, `rides[]?`, `head?`, `by?`, `subject?` | what shipped: the plan's commits, files and tests; `subject`: the closer's one line of what shipped, the commit's subject in place of the plan's title; `head`: HEAD when it closed; `rides`: only in a record an earlier release wrote, the files that went into one commit with it (close writes none now: it records committed work only), read with the commits that carry them; `by`: who closed it, set by the product |
| `resume` | `why` | an older plan's note that a later session went on with it; read only |

`plan`, `ready` and `closed` are written only by their own commands; every other type goes through
`atlasbound decisionbook add`, which refuses a record that does not fit its shape, and a whole batch when one record
matches a secret pattern. A gap is one of `existing-data`, `invalid-input`, `config-docs`, `compat-rollout`,
`failure-visibility`, `scope-surfaces`, `tests-proof`.

**Links.** A `link`'s `to` is `<type>:<value>`, one of `plan`, `decision`, `file`, `test`, `issue`, `commit`,
`handoff`. Read from the other end, each relation has its own word.

| `rel` | points at | read back as | |
|---|---|---|---|
| `plans` | file | `planned-in` | |
| `tested-by` | test | `tests` | |
| `for` | issue | `has-plan` | |
| `grows-from` | plan | `grew-into` | |
| `supersedes` | plan | `superseded-by` | |
| `relates` | plan | `relates` | |
| `depends-on` | plan | `needed-by` | |
| `handoff` | handoff | `handoff-of` | |
| `caused-by` | commit | `caused` | a bug's origin |
| `decides` | decision | `decided-in` | written by the product only |
| `changed` | file | `changed-in` | written by the product only |
| `shipped-in` | commit | `ships` | written by the product only |
| `built-on` | plan | `used-by` | written by the product only, when a record uses an earlier plan the session read |
| `promise` | file | `promise-of` | written by the product only |

**`.decisionbook/config.json`:** `protect` (globs), `danger` (globs), `risk` (names) and `answer` (`answer`, `door`, `at`,
and `sources`: `answer`, `by`, `door`, `said`), each optional.
