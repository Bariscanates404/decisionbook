# DecisionBook

**Everything behind your code, kept with your code.**

[Install](#install) · [Example record](#what-a-plan-looks-like) · [Guide](GUIDE.md) · [Privacy](PRIVACY.md) ·
[Security](https://github.com/Bariscanates404/decisionbook/blob/main/SECURITY.md) · [Changelog](CHANGELOG.md)

DecisionBook works with Claude Code: before the AI changes a file you protect, it shows you a plan, asks what the code cannot
answer, and waits for your yes. The plan, the questions, your answers and the reasons stay in your repository, for the next session
and the next colleague.

## Install

| You are | Your steps |
|---|---|
| one developer | the six steps below |
| in a team that shares its plans through git | [In a team, through git](#in-a-team-through-git) |
| invited to DecisionBook Team, the server where a colleague answers a plan's question | [With DecisionBook Team](#with-decisionbook-team) |
| the person who sets up that server for a company | [With DecisionBook Team](#with-decisionbook-team) |

### What you need

- **Node 22 or newer.** `node --version` prints yours.
- **git.** `git --version` prints yours.
- **Claude Code**, installed and signed in. DecisionBook works with no other AI tool today. No minimum version is checked.
- **macOS, Linux or Windows.** Every release is run on macOS before it is published. On Windows 11, 0.33.2 was run from
  its packed packages with no model, before its last small fixes. It has not been run on Linux: the last release we ran there is 0.25.1.
  On Windows you also need Git Bash, which comes with Git for
  Windows.

### Step by step

Type the commands in a terminal of your own, not in the AI session. "…" marks what is left out here.

**1. Install the program.**

    npm install -g atlasbound

You should see:

```text
added 1 package in 2s
```

- If you see `EACCES: permission denied` instead, your user may not write to npm's folder. Install Node with a version manager such as
  nvm, which keeps that folder in your home, then run the line again.
- If PowerShell says that running scripts is disabled, type `npm.cmd` for `npm`, and from here on `atlasbound.cmd` for `atlasbound`.

**2. Set up your repository.** Put your repository's folder in the first line.

    cd your-repository
    atlasbound setup

Setup asks three questions, each as a step that says which of how many it is. After each it says in one line what you chose. The first is
your name, once for each repository on your computer. Press Enter to keep the one git has:

```text
Step 1 of 3: your name
  Your decisions here are recorded under your name. git names you "Emma Brook".
your name (press Enter to keep "Emma Brook", or type another):
  chosen: Emma Brook
```

The second is what to protect. It names your own folders:

```text
Step 2 of 3: what to protect
  protect your source files?
  …
  1  automatic: src/** (2 files), tests/** (1 file)
     an AI needs a plan you approve before every edit in these folders
  2  choose them yourself, for example only src/**
  3  not now: nothing is protected, an AI edits with no plan
  you can change this any time with atlasbound protect
what to protect (type 1, 2 or 3): 1
  chosen: src/**, tests/**. An AI needs a plan you approve to edit them
```

| Type | What follows |
|---|---|
| `1` | The folders on that line are protected. Take this one if you are not sure. |
| `2` | Setup asks for the paths, comma separated: `src/**,app.js`. |
| `3` | Nothing is protected, and the AI edits as before. `atlasbound protect --source` protects the automatic list later. |

The third comes once files are protected; where you chose `3`, setup says that it is left out. It shows what is connected on your computer,
by name alone:

```text
Step 3 of 3: where your team's rules live
  does your team keep rules outside the code (Confluence, Jira, Asana, Figma, a knowledge base, an internal site)?
  …
  found on this computer, by name alone: atlassian, figma
  1  yes: your AI session asks you which at its next start (/sources)
  2  no: this repository has no outside source
  3  later: nothing is recorded, and your AI session goes on saying that it read the code only
where your team's rules live (type 1, 2 or 3): 3
  chosen: later. Nothing is recorded
```

Take `3` if you are not sure. What each answer leads to: [where your team's rules live](#where-your-teams-rules-live).

Then you should see, among other lines:

```text
  wired 10 hooks in 18 files: …; restart your AI session so it picks them up
  commit these, they hold no machine path: .claude/settings.json, .decisionbook/config.json, .gitignore; …
protected paths: src/**, tests/**
…
next: atlasbound doctor  checks what setup wired and ends "doctor: ok"; then restart your AI session
```

One of the other lines says that a daily usage report is on during the beta, where it goes and what is in it. `atlasbound telemetry off` stops it.

- If you see `atlasbound: not-a-repo` instead, that folder is not in a git repository. Go to the right one, or type `git init` there, and
  run setup again.
- If you see `setup asked no question` instead of the questions, setup did not take the terminal for a person's. The line says why, and the
  one under it what to type and where.

**3. Check it.**

    atlasbound doctor

You should see this as the last line. "Not measured" is right here: no AI session has run yet.

```text
doctor: ok (not measured: shared code, handoff, hooks firing)
```

- If you see `doctor: problem` instead, run the command on the line that starts with `fix:`, then `atlasbound doctor` again.

**4. Commit what setup wrote.**

    git add .gitignore .claude/settings.json .decisionbook/config.json
    git commit -m "Set up DecisionBook"

The files that name this computer stay out of git by themselves.

**5. Start Claude Code in the repository.** If a session is open there, end it and start a new one: a session loads the hooks
when it starts.

**6. Give it a small task.** The next section says what to type and what comes back.

### How you know it works

Name a file you protect. Type to Claude Code, for example:

```text
In src/cart.js, make the total never go below zero. Show me the plan before you change anything.
```

You should see a short plan in the AI's own words: what changes, in which file, and any question it has, each with the answer it
proposes. The file has not changed. If the AI tries to edit before the plan is ready, the edit is stopped with:

```text
DecisionBook gate: plan-none: src/cart.js: a protected file, and no READY plan on this branch: …
```

Answer the questions in your own words, then say yes:

```text
Yes, that plan is right. Go ahead.
```

Now the plan is READY and the AI makes the change. In your own terminal, look at what is kept:

    atlasbound decisionbook inbox

You should see your plan:

```text
- 2026-12-27-the-cart-total-never-goes-below-zero-a34a READY, not closed: The cart total never goes below zero
```

- If the AI changed the file with no plan, run `atlasbound doctor`. Its row `hooks firing` says `no hook has fired here yet` where the
  session is older than the setup: start the session again. Its line `protected paths` says whether the file is protected.

[What happens with a task](#what-happens-with-a-task) goes on from here: closing the plan, and carrying the work into a new session.

### When the terminal does not find `atlasbound`

```text
atlasbound: command not found
```

A computer with two Node versions (nvm) keeps the programs of each apart, and a new terminal can open with the other Node. Two ways out:

- **Switch to the Node you installed with**, for example `nvm use 22`, then try again.
- **Paste the long line.** Where AtlasBound asks you to type a command, it prints the same command with its full paths below it. Copy
  everything after the first colon as it is; at a PowerShell prompt that includes the `&` it starts with.

```text
if it is not found there: "…/bin/node" "…/atlasbound.cjs" whoami --name "<name>"
```

Your project can stay on an older Node: install AtlasBound with Node 22 or newer and run its commands with that Node. Setup writes that
Node's path into the hooks, so they run it whatever Node your project uses. With nvm on macOS or Linux that is
`nvm exec 22 npm install -g atlasbound`, then `nvm exec 22 atlasbound setup`. nvm-windows has no `exec`: `nvm use` switches Node for the
whole machine there, so keep it on 22 or newer while you use AtlasBound.

### In a team, through git

1. One person does the six steps and pushes the commit of step 4.
2. Everyone else pulls, then does steps 1, 2, 3 and 5 on their own computer. Setup asks only for their name (and
   where your team's rules live, while nobody has answered that), and you should see:

```text
  nothing to commit; the files that name this machine stay out of git
  set up by your team already (its .gitignore block came with git): this wires this machine only, …
```

A colleague who skips this is told by their Claude Code session, once per session, what to install. Plans arrive with `git pull`, once
their files in `.decisionbook/` are committed. What travels and what does not: [teams and git](GUIDE.md#teams-and-git).

### With DecisionBook Team

Team is a server with a package of its own, beside this one. Which steps are yours:

- **You got an invitation mail**, or you want to open an organisation on the server we host:
  [getting started with Team](https://atlasbound.dev/en/team/getting-started/).
- **You set up Team on your company's own server**: [Team on your own server](https://atlasbound.dev/en/enterprise/#team-server). The
  README of the Team package on npm has the steps, for the server and for each developer's computer.

### Updating from an earlier version

1. Read your releases in [CHANGELOG.md](CHANGELOG.md). Where your company runs its own Team server, that server is updated first.
2. On every computer, `npm install -g atlasbound` again. You should see `changed 1 package`.
3. In each repository you set up:

       atlasbound update

   You should see `wired 10 hooks in 16 files: …; restart your AI session so it picks them up`. What you protect stays as it is.
4. `atlasbound doctor` ends with `doctor: ok`. Before the update it says `NOT wired` and `fix: atlasbound update`.
5. Start your AI session again.

Where one of these is true for you:

- **You chose the automatic list before 0.33.2.** It stays as it was. To take the new one, type `atlasbound protect --none` in your own
  terminal, then `atlasbound protect --source`.
- **`atlasbound decisionbook inbox` says `READY, held: its development method moved`.** That plan was made READY before the update.
  `atlasbound decisionbook ready <id>` ends that, with no new yes.
- **An early version set the repository up, with no team notice.** `atlasbound setup --team-notice` adds it; commit
  `.claude/settings.json` after it.

### Removing it

In the repository, in your own terminal:

    atlasbound uninstall

It says first what goes, what stays, and that the program itself stays on this computer, then waits for a word:

```text
removes: 15 command, agent and skill files; our lines in .claude/settings.local.json; …
keeps:   .decisionbook (your plans); our lines in .claude/settings.json, .gitignore (…); …
program: stays on this computer: only this repository's setup is taken out; to remove the program too, afterwards: npm uninstall -g atlasbound
type: uninstall
```

Type `uninstall`. If you see `phrase-not-typed` instead, nothing was removed: run it again and type the word as it is shown.

Your plans stay. `atlasbound uninstall --purge` also deletes what this repository left in your home folder, and `.decisionbook/` where git
does not track it; it names each thing before you type its phrase.

When every repository is done, remove the program: `npm uninstall -g atlasbound`.

## See it work

[![AtlasBound, end to end: a film of about five minutes. One task goes from the issue to a tested change: ground it, plan it, build it, prove it, test it and keep what was learned. The teams and repositories in it are fictional and its metric charts are examples. Click to watch.](https://raw.githubusercontent.com/Bariscanates404/decisionbook/main/docs/poster-film.jpg)](https://atlasbound.dev/en/#decisionbook-film)

**▶ [Watch AtlasBound end to end](https://atlasbound.dev/en/#decisionbook-film)** (5:16, captions available) · [or open the video file](https://atlasbound.dev/media/atlasbound-film-v4-16x9.mp4)

> The issue was half-written. The agent filled in the rest itself.<br>
> Why is this code like this? Nobody knows.<br>
> The developer left. The reasons left too.

The issue and its documents, the research in the code, the questions, the answers, the decisions and the checks:
DecisionBook keeps them beside your code, for Claude Code, and hands them to the next session, the next teammate and
the next agent. Handoff comes with it. DecisionBook is the first product of [AtlasBound](https://atlasbound.dev).

### You hand over the issue: decisions already made are found, credited and linked

![A real Claude Code session with DecisionBook on a demo repository with a fictional team: the person hands over the issue in one plain line; Claude reads the issue and its comments, records the decisions already made there under Emma's (BA) and Olivia's (PM) names with links to their comments, and asks only what is still missing, each with its proposal; the record is shown; the person answers in one message and the plan is READY and frozen; the build runs from the plan and the tests pass; nothing is committed.](https://raw.githubusercontent.com/Bariscanates404/decisionbook/main/docs/team-question-to-the-ba.gif)

| [![A real Claude Code session with DecisionBook on a demo repository with a fictional team: Mark hands over the issue in one plain line; Claude reads the issue and its comments, looks at what the code does today, and asks only what is still open; one numbered message from Mark carries every answer: Emma's (BA) answers pasted from the team chat, what Olivia (PM) said passed on in his own words, and "go with your proposals"; Claude runs the record command, Claude Code's permission prompt asks to record Olivia's words as hers, and he allows it; the plan is READY and frozen, with who decided what; because it is a big job, /handoff, /clear and /resume-handoff start a fresh context, which asks before building; Claude shows the record, each decision with who made it, the Olivia line saying it was allowed on the prompt; the build runs from the frozen plan and the tests pass; nothing is committed.](https://raw.githubusercontent.com/Bariscanates404/decisionbook/main/docs/poster-long-job.jpg)](https://github.com/Bariscanates404/decisionbook/blob/main/docs/demo.gif) | [![A real Claude Code session with DecisionBook on a demo repository with a fictional team: Lee reports a bug, a coupon larger than the order gives a negative total; Claude reads the code and its tests, finds the commit that dropped the earlier rule, and quotes what was decided before: Emma's rule, from the earlier plan; it writes a fix plan that keeps that rule, fixes the code with a test, closes the plan and prints one commit command, as 0.25.4 did; the record then shows the rule as Emma's, relayed by Mark.](https://raw.githubusercontent.com/Bariscanates404/decisionbook/main/docs/poster-bug-fix-from-history.jpg)](https://github.com/Bariscanates404/decisionbook/blob/main/docs/bug-fix-from-history.gif) | [![An explainer built from short clips of real sessions: the problem (agents read the code but not why it is that way), what DecisionBook keeps and where, how it works in five steps (research, questions with proposals, your answers in your words and a READY plan, building from the plan, /handoff, /clear and /resume-handoff), the three levels, how to install and start, and what it does not do.](https://raw.githubusercontent.com/Bariscanates404/decisionbook/main/docs/poster-explainer.jpg)](https://github.com/Bariscanates404/decisionbook/blob/main/docs/explainer.gif) |
|---|---|---|
| **A long job**: you hand it over, it asks first, a fresh context, then the build | **A bug fixed from its history**: the earlier decision, in her own words, and the commit that broke it | **The whole flow** (about 2 minutes): what DecisionBook keeps and how to use it |

With sound: the four videos are attached to the [v0.25.4 release](https://github.com/Bariscanates404/decisionbook/releases/tag/v0.25.4).
The same videos, with pause and replay, are on [atlasbound.dev](https://atlasbound.dev/en/decisionbook/#videos).

<sub>Real sessions, not mock-ups: Claude Code 2.1.326, Sonnet 5.5, on a demo repository with a fictional team. The three
sessions were recorded with atlasbound 0.25.4; the explainer's clips with 0.25.3, as its own card says. Model waits are cut
and key moments are held with a highlight; nothing is sped up. You can run the commands yourself, but you don't have to:
Claude runs them as it works.</sub>

![An illustrative work record: the agent researches the code and proposes an answer, the person answers in their own words, and the record becomes context for later work.](https://github.com/Bariscanates404/decisionbook/blob/main/.github/assets/work-memory.svg?raw=true)

*An illustration of the example record below, not a screen of the product.*

A coding agent can read the implementation. It cannot recover from the code every product choice, limit or exception
behind it, and the reasons for a change leave with the chat that produced them. The next session asks you again, or picks
an answer for you without asking.

**DecisionBook** changes the order of the work. Before a change, the agent researches the existing code and evidence. It
asks you what the code does not answer, each question with the answer it proposes. The research, its findings, the
questions, your own answers, the reasons and the checks stay together in the work's record, a plain file in your
repository. **Handoff** carries the ongoing work into a new session after `/clear`. Later work on the same files is handed
the related earlier records, each marked as no proof that the code still does it today, so the agent checks them against
the current code.

- **It asks before code.** Before your AI session edits a file you protect, it reads the code, writes a short plan and asks
  you what the code cannot answer, each question with the answer it proposes.
- **Your decision, in your own words.** Your own AI reads your answer and records what it understood you decided, with your
  words beside it. A decision recorded as yours must quote words you typed in that session; a record that does not is
  refused.
- **Protected files need an approved plan.** An AI edit of a protected file needs a READY plan, and a plan is READY only
  after your yes.
- **`/clear` and teammates keep it.** Handoff carries the work across `/clear`; DecisionBook keeps plans and decisions as
  plain files in `.decisionbook/`, so a teammate who pulls gets them too.

What it is not: **not a chat log** (the repository gets the plan, its research, questions, decisions and checks, not the
conversation), **not a code map** (it keeps what the agent read and where, as `file:line`, not a model of your code), and
**not an agent memory** (it keeps the decisions a person made, tied to plans and files, not everything a session saw).

**Built on Node.js built-ins. No third-party runtime packages, no bundled third-party libraries, no install scripts.** It
calls no model of its own and needs no account: your existing Claude Code session does the AI work.

## Find your way

| I want to… | Start here |
|---|---|
| Install, update or remove it | [Install](#install) |
| See the data it keeps | [What a plan looks like](#what-a-plan-looks-like) |
| Understand the two tools | [DecisionBook](#what-decisionbook-does) · [Handoff](#what-handoff-does) |
| Choose how a plan is built, proven and reviewed | [Development methods](#development-methods) |
| See what a task looks like from start to end | [What happens with a task](#what-happens-with-a-task) |
| Have it look in Confluence, Jira, Notion or a knowledge base before it plans | [Where your team's rules live](#where-your-teams-rules-live) |
| Use it with a team | [Teams and git](GUIDE.md#teams-and-git) |
| Keep the questions and answers between colleagues in one place, hosted by us or on your own server | [DecisionBook Team](https://atlasbound.dev/en/enterprise/#team-server) |
| Know what is kept where, and what is sent | [Local by design](#local-by-design) · [Privacy](PRIVACY.md) |
| Fix a setup that does not work | [Troubleshooting](GUIDE.md#troubleshooting) |
| Read the measured results and their caveats | [The long-task experiment](#one-long-task-experiment) |
| Report a bug | [Open an issue](https://github.com/Bariscanates404/decisionbook/issues/new/choose) |
| Report a security problem privately, or read the latest security review | [Security](https://github.com/Bariscanates404/decisionbook/blob/main/SECURITY.md) · [Latest review](https://github.com/Bariscanates404/decisionbook/blob/main/SECURITY.md#latest-security-review) |
| Contribute, or ask about licensing | [Contributing](https://github.com/Bariscanates404/decisionbook/blob/main/CONTRIBUTING.md) · [Licence](#licence) |


## What happens with a task

Give Claude Code a task that touches a protected file:

| Step | What happens |
|---|---|
| **It researches and asks** | The product hands the agent a pre-filled plan skeleton for the area; the agent reads the code itself, sends the plan with one `atlasbound decisionbook new`, and shows you every open question in one message, each with the answer it proposes. No code yet. |
| **You answer in your own words** | Answer any way you like: one by one, "go with your suggestions", "yes, but keep the old limit". Your AI records what it understood you decided, with your words beside it; a record whose words are not in a message you typed in that session is refused, and so is a yes with no message of yours behind it. Every decision carries your name, kept on your machine at setup (`atlasbound whoami`). A colleague is credited only where the format names them: a chat line `Emma: …` you paste (its own line, the first line under a chat header, the `>` lines under `Emma wrote:`) is recorded as hers, relayed by you; for anything else ("I asked Emma: keep 100"), a relay in prose with no format proof, your AI asks you in the chat whether these are her words, and they are credited to her only with your own words of that yes, typed after you were asked; otherwise they are recorded as yours; one your AI copies from an issue comment is recorded as the commenter's only after the product read that comment itself and found the words there. Anything else you said is your own decision, and the READY plan lists who decided what so you can correct it. A blanket answer settles the open questions and never replaces a decision a colleague made (your AI asks you about that one by name), and a question you put off ("as a todo") is recorded as put off: it decides nothing and stays open. After your yes to the plan, a small fix or normal work goes on with what you said, or your AI assumed, for now, and the plan cannot be closed before you answer; critical work waits for the answer. A small fix of a source file that you approve as you ask for it, in a session's first message and with no condition, is not asked twice ([what is always asked](GUIDE.md#getting-started)). |
| **It builds from the plan** | Once the plan is READY it is frozen, and the edits inside it go through in the sessions that work on it; a session that began with another task plans its own. A protected file the plan does not name is asked first: your yes to that edit adds it to the plan. When the work is done you commit it as you always do, and your AI is brought to close the plan: a turn that ends on finished work is held once until it tells you to commit and then runs `atlasbound decisionbook close <id>`, and when you ask what to commit it is handed the answer. Close ties the plan to those commits, with its files and tests, and prints one `git commit` command for the plan's record alone: one more commit. Run before the work is committed, it records nothing and prints the work's own commit first. It never rewrites a commit and never asks for an amend. The product never commits for you. |
| **It continues in a fresh session** | Type `/handoff`: the note keeps up to seven lines quoted from your own messages, what is half-done and the next steps. Then `/clear`, then `/resume-handoff`: the new context starts from that note and from DecisionBook's settled decisions, and does not ask again what you already decided. |

### Where your team's rules live

Many rules a change must respect are not in the code. They are in Confluence, Notion, Jira, Asana, Figma or a knowledge base. Type
`/sources` in Claude Code. Your AI looks at what your repository's files say and at what is connected on your computer, by name alone. It
asks you which places to look in, what answers live there and whether there is a company knowledge base, tries each one once, and keeps
what you named in `.decisionbook/sources.json`, which you commit.

One person does this for the team. A colleague who pulls the file only connects: their AI is told to say, at a session's start, which
sources their computer does not reach yet, with the one step for each.

From then on, a task is told which of them it must look in before its plan, and the plan cites what they said. A source that could not be
used (a login that ran out, no access) is said to you beside the questions. The plan waits until it works, or until you say of that source
that the work goes on without it.

If your team has no such place, say so once: answer `2` when setup asks, type `atlasbound sources none`, or tell your AI in your own words.
Until you name a place or say there is none, your AI is told to say that it read the code only, with its questions and again where it asks
for your yes.

DecisionBook itself calls none of these services and keeps no login: your AI session looks, with the tools you connected. A look counts
only where a tool of that source's MCP server, its command or a fetch was called and answered (for a source reached by its address, any
fetch that answered in the plan's sessions). That shows a call was made. It does not show that the page was the right one, or
that it was understood: read what the plan cites. The guide has [the details](GUIDE.md#where-your-teams-rules-live).

### Who may change what is protected

Your AI session can run `atlasbound setup` too. What to protect stays your answer: it is told to ask you rather than choose, and it may run
the command itself after your answer, since adding protection is something it may do. Only taking protection away is yours:
`atlasbound protect --none` runs only when you type it at your own terminal, and an AI edit of AtlasBound's own files
(`.decisionbook/`, its hook and permission entries in `.claude/settings.local.json`, its `.gitignore` block, its slash
commands) or of a Claude Code settings file that can switch its hooks off (`.claude/settings.json`, yours in `~/.claude/`)
asks you first.

## Local by design

| Surface | What to know |
|---|---|
| **Work records** | Plain JSON lines in `.decisionbook/`, one file per plan, appended and never rewritten; yours to review and commit with the code. |
| **Handoff** | A note per branch and short excerpts of your messages, in your home folder (`~/.atlasbound/`), never in the repository. |
| **Model use** | The product calls no model. What its hooks add to your Claude Code session becomes part of that session, which goes to the model provider your session already uses, under your account, like the rest of the session. |
| **Network** | Your code never leaves your machine. During the beta two things do: a daily usage report of step counts, time ranges and outcome codes, which helps us find the product's faults (it starts once its notice has been shown to you, `atlasbound telemetry next` prints every byte before it leaves, and `atlasbound telemetry off` turns it off), and, at most once in 24 hours after a command you type at a terminal, a GET that asks the npm registry which release is the latest (`ATLASBOUND_NO_UPDATE_NOTICE=1` or `NO_UPDATE_NOTIFIER=1` turns it off). |
| **Analytics** | Off until you turn it on in a repository (`atlasbound analytics on`, yours only). Then DecisionBook measures each plan opened from then on, from the plan's own records: the time to its first READY, the grounding gaps found, the time to its close. `atlasbound analytics` shows it; nothing of it is stored apart from the switch, and nothing is sent. `atlasbound analytics off` stops it. |
| **Package** | Node.js built-ins only: no dependencies, no bundled third-party code, no install scripts. |

[PRIVACY.md](PRIVACY.md) says exactly what is kept where and how to remove it.

## What a plan looks like

One plan is one file in `.decisionbook/`. The tool appends one JSON record per line rather than rewriting earlier records.
Here is an abbreviated example for undo and redo in a small state library, laid out for reading:

> **Plan:** Add undo and redo. *Why:* users want to step back through state changes. *Level:* normal.
>
> **Research** (read `src/store.js:12`): `setState` replaces the state object; no earlier state is kept.
>
> **Question Q1:** How many past states should the store keep? *Proposed:* keep the last 50.
>
> **Decision, by Maya:** "Keep 100, and make it an option." *(answers Q1; the AI's reading: a `historyLimit` option, default 100)*
>
> **Check AC-1:** undo after two changes restores the first. *Command:* `npm test -- store`
>
> **Ready:** frozen; planned file `src/store.js`.

Later sessions can retrieve the recorded decisions for `src/store.js`, with the person's words and who made them.

## What DecisionBook does

- Before an AI session edits a protected file, it needs a READY plan at its level (small fix, normal, critical). The agent
  proposes the level and code only raises it: a small fix changes nothing anyone sees, pays or loses (a rename, or only tests, fixtures or docs), in at most 2 source files; any
  other change, one line too, runs as normal work; a path under `danger` or a database schema path, or a risk area (a folder or file named for money or for who gets in; your repository can name its own) you did not waive, makes it critical; no level
  proposed is critical; a proposal is never lowered. A small fix needs a record of what the agent read, its files, your answers to its blocking questions and, after them, your yes; normal work adds a success signal, a check with its command and the questions the task
  leaves open; critical work the whole form ([levels](GUIDE.md#settings)). While a decision of the plan holds a conflict (two
  answers a merge kept), the plan covers no edit until you say which holds.
- When a new plan starts in an area with earlier work, the agent receives a bounded context pack: selected decisions,
  assumptions no person confirmed, checks, and a plan template. Each earlier decision says where it came from, and that it
  is no proof the code still does it today.
- Plans, research, questions, decisions and links to files, tests and commits are plain JSON lines in `.decisionbook/`.
  Later sessions and teammates can inspect earlier work with `atlasbound decisionbook related <path>`,
  `atlasbound decisionbook show file:<path>` and `atlasbound decisionbook inbox`.
- Contracts at a module's edge (an API, a webhook, an event): ask your AI to "create the contracts for the payments module". It
  lists them by level, writes each as a short card after your yes, and writes a test per term in your own test runner, which
  counts once you sign it with `contract confirm`; a plan whose work changes a contract's files cannot close until its confirmed tests ran green, and
  `atlasbound decisionbook contract check --run --base origin/main` in CI (the branch it merges into) fails on a break.
  Confirming and signing stay yours ([how](GUIDE.md#contracts-between-modules)).
- Records matching the built-in secret patterns are refused before they are written. This is pattern screening, not a
  guarantee that every secret is detected.

## Development methods

A development method says how a plan is built: which model plans and which builds, what crosses `/clear`, how done is proven
and which review steps run. A plan's level picks its method. `atlasbound decisionbook method` says what each level runs in this
repository and lists the methods, and `atlasbound decisionbook method show <id>` prints one whole.

- **The ladder.** A small fix runs no method: its close waits for no checks, no review and no browser proof. Normal work runs
  `standard`: you plan to READY, `/clear`, and the next session builds from the plan; close waits for no checks and no review.
  Critical work runs `critical`: standard with two more waits at close, the plan's checks green on the work it ships and a
  review agent's pass on the change against your decisions. `standard` and `critical` also wait for a browser proof where the
  work touches a file a person sees; a session with no browser tool says so and the close goes on.
- **What picks before the ladder.** Your own words for this plan come first. Then the first `paths` rule of your policy that
  meets a planned path, then the policy's `levels` (a method for a level), then the policy's `default` (one method for every
  plan). The policy is `method` in `.decisionbook/config.json`; you write it, in your own terminal or in a commit. To make
  every plan wait for its checks and a review, write `{ "method": { "default": "critical" } }`.
- **Models.** Every built-in method plans, builds and reviews on Sonnet, the newest your host offers. To use Opus, write
  `{ "method": { "model": "opus" } }` in the policy: it lays over the built-in methods; your team's own method file keeps what
  it writes. No method builds or reviews below Sonnet.
- **Bound at READY.** The READY answer names the method, why the plan runs it (its level, the policy, or your words), the
  model of each phase and the next step. If the method's file, the policy or the plan's level changes afterwards, the plan is
  held and covers no edit: `atlasbound decisionbook inbox` shows it as `READY, held: its development method moved`, and
  `atlasbound decisionbook ready <id>` binds the method it runs now, with no new yes.
- **What close waits for.** Under `critical`, every check green on the work it ships and the review agent's pass there.
  `atlasbound decisionbook review <id>` shows each review step as it stands. A review that asks for a fix is said once at the
  turn's end; after the rounds its step allows, you decide it in your own words.
- **Your team's own method.** One JSON file in `.decisionbook/methods/`, committed. Only a person writes there, with
  `atlasbound decisionbook method add --file <path>` in their own terminal or in a commit; an AI session's write there is
  refused. `atlasbound decisionbook method check <file>` checks a file first and writes nothing. A method may extend a built-in.

### The bug hunt

A bug hunt looks for bugs by running the code. It is part of end-to-end test writing: the `e2e` method runs it, on by default,
once the tests are written. Development methods do not run it, and no setting turns it on for them. An agent reads your
decisions and the changed code, runs the plan's checks and starts several independent readers, each with one question (what
the code really does, its edges, its gates, its neighbours, what a small change breaks). A finding counts only with an input a
person or a caller can really send and a run that shows it. On a plan that runs it, the first edit waits until the session
loaded the skill `decisionbook-hunt`, and close waits for the hunt's pass.

### The browser proof

Where the work touches a file a person sees (a page, a style, a component, a template), close waits for a screenshot of the work it
ships. Every screenshot, for a browser proof and for a bug's evidence, is taken by one small agent, `decisionbook-screen-runner`, on
Haiku, one capture per run, with whichever browser tool the session has (a Playwright MCP, Claude in Chrome, another); a screenshot
the main session takes itself is no proof and no evidence of a bug. Nothing else is installed for it, and nothing runs again on a stronger model by itself:
a runner that could not finish says so and you decide (your own method file may name another model for it, `done.screenModel`). A
session with no browser tool says so, and the close goes on; a method of yours that says `required` then waits for your own words.

### End-to-end tests, and bugs with their proof

The built-in method `e2e` writes the end-to-end tests of a feature that already exists: it reads the feature's own plan and
your repository's own way of writing tests first, asks you which test users exist, and closes when the tests ran green three times
in a row and the bug hunt passed. A bug it finds on the way is kept in the plan's record at once
(`atlasbound decisionbook bug add`), proven in the running app with a marked screenshot and something from inside the app
(`bug shot`, `bug evidence`, `bug verify`), turned into an issue you open (`bug issue`, then `bug check`), and shown on one page
(`atlasbound decisionbook bugs`). A turn may not end while a bug was found and never tried. The CHANGELOG's 0.27.1 section says
each step and its known limits.

## What Handoff does

- Handoff does not gate file edits and does not ask questions by itself. Using Claude Code's reported token usage, it gives
  at most one notice per session when the context passes 55 %.
- `/handoff` refreshes the note from facts such as the branch, HEAD, changed files and plan state, and gives the agent the
  locally kept excerpts of your messages to work from, so the lines it keeps are quoted from you rather than recalled.
- Notes are stored per branch in your home folder, outside the repository; message excerpts are stored per session. They
  are given to your own Claude Code session; the product makes no model calls of its own.
- `atlasbound handoff drop <n>`, typed by you, removes a kept line from the handoff note.

## What to expect

The first recorded task already leaves something you can use: its purpose, what the agent found in the code, the questions
it asked, your answers, and its checks. You can continue from that record after `/clear`.

As more work is recorded, later sessions and teammates can retrieve relevant earlier plans before they change the same
area. A bug fix can consult why the behaviour was chosen; a new feature can reuse earlier research and find the exceptions
you already named. The history covers work recorded through DecisionBook; older, unrecorded work still has to be
researched.

## One long-task experiment

A long task on **Mastodon** (Ruby on Rails): one large feature, Opus 5.5, 22 decisions the task text leaves open, 94 hidden
tests, and the context cleared several times in each run. We compared Claude alone, Claude with one paragraph in
`CLAUDE.md` that tells it to ask before coding, and Claude with DecisionBook. A script supplied the developer's
answers from a prepared list. These are two runs of the same sealed task, not a general benchmark; session costs are
estimates at list prices, not subscription charges. The runs used an earlier build; the way answers are recorded has changed
since.

| Run | | Hidden tests passed (of 94) | Decisions asked (of 22) | Asked again after answered | Kept across a cleared context | Contradicted later | Session cost |
|---|---|---|---|---|---|---|---|
| 1 | Claude alone | 64 | 0 | – | – | – | 13.04 USD |
| 1 | Claude + one paragraph | 84 | 13 | 8 decisions, 15 times | 12 of 13 | 1 | 24.04 USD |
| 1 | with DecisionBook | 83 | 10 | 0 | 10 of 10 | 0 | 26.18 USD |
| 2 | Claude alone | 70 | 0 | – | – | – | 13.27 USD |
| 2 | Claude + one paragraph | 82 | 11 | 8 decisions, 15 times | 10 of 11 | 1 | 22.92 USD |
| 2 | with DecisionBook | 84 | 14 | 0 | 12 of 14 | 2 | 17.79 USD |

In these runs both asking arms passed more hidden tests than Claude alone. Their scores were close; two runs are not
enough to show a quality difference or an equivalence. In each run the paragraph arm asked eight answered decisions again,
15 times; DecisionBook asked none again. Separately, in each product run one answer had to be sent a second time because
the guard did not accept its first wording. "Kept" and "Contradicted" are labels derived from the hidden behaviour tests,
not direct measurements of the model's memory.

What the product adds is the record: research, questions, answers and checks are stored together, and relevant earlier
work is brought into a later session. A separate comparison on nine short tasks was less favourable to the product,
including a higher session cost (18.06 USD against 12.40 USD for the paragraph arm); we show the long task because long,
interrupted work is what the product is built for. The tasks, runs and scripts are available on request: open an issue.

## Limits

- **A workflow guard, not a sandbox.** It checks the agent's write tools before they run, and the shell, PowerShell and
  `cmd` commands it can read, package scripts (`npm run`, `npm test`, yarn, pnpm) included; a command of those kinds it
  cannot read, that may write a protected file, asks you instead of passing. A program run by an interpreter (`node x.js`,
  `python x.py`, `make`, a test runner) is not read before it runs: a protected file it changes is named when the session
  stops, after the fact. Two writes of a shell line are not seen as writes: code handed with a shell variable in it
  (`python3 -c "open('$PWD/src/a.js','w')"`) and the file `find -fprint`, `-fprintf` or `-fls` names. It is not designed to
  stop a deliberate bypass.
- **Claude Code only.** No other coding agent, no editor plugin and no server today. What was run on which system:
  [what you need](#what-you-need) and the next section.
- **Whose words: by format, else by your yes in the chat.** A teammate's words are proven only by their format: a chat line
  `Emma: …`, the first line under a chat header with a name and a time, the `>` lines under `Emma wrote:`, or an issue
  comment the product reads itself through your `gh`. A line you type right under a paste is yours. Anything else your AI
  quotes as a whole sentence of hers is refused until it has asked you about it in the chat, and it is credited to her only
  where your AI sends your own words of the yes, typed after you were asked. The product reads no yes into a message: with any
  other answer, where nobody can be asked, and for a part of a sentence, the words are recorded as yours. Separate a teammate's
  words on an `Emma:` line to credit Emma without a question. A change a PM made that you pass on in your own prose ("Olivia
  dropped the minimum") is often recorded under your name, Olivia's name lost; the READY plan lists who decided what, so
  correct it there.
- **A plan covers files, not intentions.** An existing READY plan can cover later work on the same files. Check that a
  new piece of work has its own plan.
- **Your AI decides what you meant.** The product checks only that the words beside a decision are yours: it refuses a
  record whose words are not in a message you typed in that session. That stops an AI that misreads or invents; it is not
  built to stop one that attacks the product's own files. Whether a hook call comes from Claude Code itself is checked on
  macOS, and on Linux by the program that started it; on Windows a shell command that names the hook is denied, and a
  script that starts it is not seen. A program that stands in for Claude Code, or a second one started on the same session, is heard as you; an answer you pick in a
  question dialog is no typed message, so the AI asks again in plain words. The product does not check that the value is
  what you meant: `atlasbound decisionbook show <id> decisions` prints your words beside it.

## Windows

Windows is newer ground than macOS and Linux. The gate also watches Claude Code's PowerShell tool and reads the common
PowerShell and `cmd` ways of writing a file; a PowerShell or `cmd` command it cannot read that may write a protected file
asks you instead of passing.

What was run on Windows: release 0.25.2 by hand on Windows 11, with real Claude Code sessions (install, `doctor`, the answer
flows, a team's shared history); before it, an automated job installed the packed package on Windows and Linux, ran setup,
protect and doctor, and sent scripted writes through the hooks setup wrote. Release 0.25.3 was run the same way on
Windows 11: an upgrade from 0.25.2, a clean install, the answer flows, Handoff after `/clear`, and two- and three-person team
histories, with real Claude Code sessions. Release 0.25.5, release 0.29.0 and release 0.33.2 (before its last small fixes) were run on Windows 11 from their packed packages
with no model. What was run on macOS for each release: [the guide](GUIDE.md#what-was-run-for-each-release).

- **Git Bash is needed.** The hooks `setup` writes are shell commands. Claude Code on Windows runs them through Git Bash,
  which comes with Git for Windows; without it these commands fail, and nothing is gated.
- **Line ends.** Git for Windows sets `core.autocrlf=true` by default, so after a pull or checkout `.gitignore` may have
  Windows line ends. The product reads its `.gitignore` block either way.
- **A slash command from Git Bash.** Git Bash rewrites an argument that starts with `/` into a Windows path, so
  `claude -p "/handoff"` does not reach Claude Code as `/handoff`. Set `MSYS_NO_PATHCONV=1` for that command.
- **Links.** Making a symbolic link on Windows needs Developer Mode. A directory junction needs nothing, and the gate
  follows it to the folder it points at, as it follows a link.

If something does not work on Windows, please tell us in an issue.

## Privacy

Plans and decisions are in your repository: the plan file under `.decisionbook/` holds your answers in your own words, by
design, and it is yours to commit. The sentences of your messages and the handoff note are only in your home folder: DecisionBook
lets a session's sentences go 30 days after its last use, `atlasbound uninstall --purge` removes them. A draft
your AI session writes for a command (`.atlasbound/drafts/`, out of git) is removed once the command takes it, and kept when
the command refuses it, so a refused one may hold your words. The trace keeps a digest of what a step was given, never the
text of your prompt. What it gives your Claude Code session goes where that session already goes.

Your code never leaves your machine. During the beta telemetry is on by default: once its notice has been shown to you (by
setup at your plain terminal, or by Claude Code at a session start), one report per module and finished day goes to
api.atlasbound.dev, at most once per UTC day for each repository. A report holds step counts, time ranges and outcome codes,
the version, Node's major version, the OS family and a random id that changes every 30 days; never your code, prompts,
answers, names or paths. It helps us find the product's faults and where a plan's flow stops. `atlasbound telemetry next`
prints the exact request before it leaves and `atlasbound telemetry history` what left; `atlasbound telemetry off` turns it off, `atlasbound telemetry reset
--forget` has the server's copy deleted, and `DO_NOT_TRACK`, `ATLASBOUND_TELEMETRY=0` and `CI` close it too. In a clone
connected to your company's DecisionBook Team the reports go to that server instead, and you are told of it first. Every
field: PRIVACY.md.

Versions before 0.25 were an earlier, closed product under the same name, with a telemetry of its own, on by default. If you
used it, CHANGELOG.md says what it sent and how to remove what it left in your home folder. A Claude Code session that was
open before you upgraded keeps that product's server running in memory, still sending: close every such session and start it
again, then run `atlasbound leftovers`, which names what is left and any such server that still runs.

## Security

No third-party npm dependencies and no install scripts; no source file is sent to AtlasBound; DecisionBook Team is
hosted by us, or runs on machines of your own. [SECURITY.md](https://github.com/Bariscanates404/decisionbook/blob/main/SECURITY.md) says, for a security review, what
goes where, what is kept and for how long, how it is protected, who can do what, how to turn each part off, and how to report a
vulnerability privately.

## Free, and for teams

**Free: this package.** Everything above, with no account and no sign-up, for one person or for a team. A team shares it
through git: commit `.decisionbook/` (its `config.json` too, so what you protect travels with it), and a teammate who pulls
gets the plans and the decisions in the words they were given. The handoff note stays in the home folder of the machine
it was written on. GUIDE.md's [teams and git](GUIDE.md#teams-and-git) says what travels and what does not.

**Team: hosted by us, or on your company's own server.** For what git does not carry: one shared place where a team, signed in, reads its
plans and decisions without waiting for a push, and a plan's open question reaches the colleague who decides. It is a
package of its own, under its own licence: use the one we host at https://atlasbound.dev, or run it on your own network, with ten
seats free and more under a licence from AtlasBound. Nothing in this package sends anything to it.

## AtlasBound and Bound

AtlasBound is the name over the products. DecisionBook is its first product, open source: this package, with Handoff inside
it as a helper. Bound is a separate, closed product in a closed beta for enterprise customers only. It is not part of this
package, and nothing here needs it.

## Licence

AGPL-3.0-only. Copyright (C) 2026 AtlasBound; see NOTICE and LICENSE.

The source of this exact release is the public repository at tag `v0.33.4`: https://github.com/Bariscanates404/decisionbook. The npm package is
the six folders of `packages/` there and the six root documents, byte for byte for every file it ships, and three files
written when it is packed: `kit.cjs` (one line that loads the kit folder), the npm `package.json`, and `MANIFEST.json`, which
lists every other file's sha256. The README and the repository's presentation on its default branch may change between
releases; the release tag is what to compare with the package.

A commercial licence is available when the open licence does not fit: write to founder@atlasbound.dev. Any alternative
licence will be provided under a separate written agreement.

Contributions: see CONTRIBUTING.md in the public repository. The names AtlasBound and DecisionBook: see NOTICE.
