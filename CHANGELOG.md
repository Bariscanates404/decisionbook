# Changelog

What changed in each release of the npm package `atlasbound`, newest first.

## 0.33.4

It goes with DecisionBook Team 0.33.4.

- Fixed: a plan opened on `main` could not be closed when the work was committed on a branch, which is what a coding AI does by itself. The
  close was refused, the turn ended in a false alarm that no plan covers the files, and the plan stayed open. A plan now follows its work: a
  branch made from where the plan was opened carries it, from the first edit to the close, and `main` shows it as open no more once that
  branch holds the work. Nothing asks your AI to move `main` forward. A plan that was squashed into `main` unclosed closes there too.
- Fixed: after a close whose record is in no commit yet, a new session said that there is no plan and nothing of the commit that waits. The
  session's start and each message now name that one commit as the next step, and a new plan of the same files is free. Where the plan's
  development method moved in between, the gate named a command that did nothing; it now names that commit.
- Fixed: on a busy machine the check at the end of a turn could run out of time, and what it holds (work to commit and close, a change no plan
  records) was lost without a word. Every hook now asks git each question once, so a turn's end starts about half as many git processes; and
  where a check still ran out of time, your next message brings what it holds.
- Changed: how small a change is no longer excuses a question. A change that may alter what someone sees, pays or loses runs as normal work, one
  line in one file too: it is researched, its open rules are asked, and you see the plan before your yes. Before, only a file whose English name
  was on a list (`cart`, `price`, `tax`) did, so a new rounding rule in `sepet.js` was a small fix and your AI chose the rule. A small fix is
  now work that changes nothing anyone sees, a rename (kind `refactor`), or only tests and docs; approving a visible change as you ask for it
  no longer skips the plan. A plan that is READY already is not asked again.
- Fixed: your AI could write a rule it chose, `set the payout to 0 on cancel`, as the reason a file is in the plan, and no question asked you
  about it. A number that stands only there is now a gap: it names the line that shows it, or asks you, before your yes.
- Fixed: an edit by your AI that left the policy file unreadable (a word that no reader knows beside your rules) passed with no question, and the
  gate then guarded nothing it could read. Such an edit is now yours to allow, as one that takes a rule out is.
- Changed: which files a person sees is one list. A plan on a template or a component asks how the repository already does it, as one on a page
  does, and a close that looks at the screen in a browser does so for `ui`, `screens` and `styles` folders and ClojureScript files too.
- Fixed: a rename you approve as you ask for it was asked a second time where it also changed the README that names the function. The tests and docs
  that go with a small fix no longer count toward its two files, and your approval covers them; a doc that steers an AI or binds your company
  (`AGENTS.md`, terms, a licence) is still asked.
- Changed: work on payments, payouts, refunds, invoices, settlements and authorisation is critical work by default, also where the word stands inside
  a file's name (`payout-record.ts`, `payment-handlers.ts`): its checks and a review come before it closes. Before, only a file named exactly so
  counted, and such work ran as normal work with neither. The plan says which path raised it; you can still say that it is not that risky. A plan
  that is READY on such a path is held after the update until it has what critical work asks; the held edit says what.
- Added: say of any work that it is risky, and it runs as critical work; your AI then asks you once whether that area is risky from now on. Your yes
  puts it in this repository's own `risk` list (`.decisionbook/config.json`); an AI session cannot give that answer.
- Changed: every plan, a small fix too, says in one line who else the change affects (other teams, systems or contracts), or that none was seen and
  where your AI looked. You see that line with the plan, before your yes. A plan that is READY already is not asked for it.
- Fixed: where a draft holds a choice of the AI that nothing it saw is named for, a denied edit and a session's start told the AI to ask for your
  yes, which could not open the plan. They now name the choice first: the AI shows the line it rests on, or asks you.
- Fixed: a task whose message held a short line that a later answer of yours began with ("Go", then "Go ahead with ...") counted as used up by the
  plan that answer was for. A message is now told apart by when you typed it, not by its words.
- Fixed: a session's start named the commit a closed plan still waits for twice where nothing else frees that plan; it names it once, with why.
- Fixed: a close held by a question you put off in critical work said that an assumption stands in for it meanwhile; in critical work none does.
- Changed: a plan card and `atlasbound pr` credit a plan with the commits its close would, no longer with none, or all, of a line another branch
  holds too. A close's record names the branch its work was on (`branch`).
- Changed: a record sent in a wrong form is told what is wrong with its form alone, before any rule reads what it says.
- Fixed: two tasks in one message: once the first plan was closed, a decision you had stated for the second was refused as words you never typed. A
  close no longer lets your sentences go; they leave your home folder 30 days after the session's last use, as before.
- Fixed: after `/clear` the next session got no task where the plan was made READY in another session than the one that opened it, or an unrelated
  message of yours as the task. It now gets the message that asked for this plan, and where that cannot be told it says so and asks you.
- Fixed: after a rebase, a squash merge, a sync with `main` or a copy of the branch, a plan could not be closed; the way back the refusal printed
  could lose the record of the close. A plan now closes on the branch where it is READY, whatever became of its commits. The record names the
  commits it is sure of and lists apart the ones git cannot tell whose they are (another branch holds them too, or a merge brought them), and
  the close says so. A plan whose branch was deleted after the merge closes on the branch its work went into, a stale copy on the server or not.
- Fixed: `why` found no plan for a line once a rebase or a squash had written its commit again. It now finds it, and says that it was written again.
- Fixed: a new task in a new session, beside a plan of an earlier one, met a dead end: the first edit was refused with "plan this task with one
  `new`", and that `new` was refused too. Your message is now answered with the plan that stands and what can be done: go on with it, plan the
  new task beside it (on the same files too), close it, or set it aside. Each of them works.
- Fixed: in a permission mode that asks you nothing, a refused edit named commands that did not help there. Each refusal now names what works in
  that mode; to use a plan that came with a commit, or to take a file into a plan, you type your yes in the chat.
- Fixed: a danger zone or a risk area added to the policy after a plan was READY split the answers: the gate held the edits and the session's start
  said they pass, or the other way round. All of them now say that the plan is held, what it lacks at its new level, and the call that fills it.
- Fixed: a plan you set aside, or one held by a conflict or by a yes you took back, could be closed as shipped. The close now says what holds it and
  what lifts it. And work committed after a close, before the close's own commit, can be closed again while a newer plan is open.
- Fixed: `show` and `find` said that a plan is parked on `main` when it had followed its work to a branch; they and `doctor` now say what the gate says.
- Fixed: a choice your AI took after you had said yes went into the plan with no word to you: sent with your yes it was taken with it, recorded
  later it stood in the next session's list of what is settled. No yes covers such a choice now, called an assumption or a decision: the plan
  waits until it was shown to you and you said yes again. A small fix you approve in your first message covers none either.
- Changed: where the plan pack, a plan made READY, a card, a refusal or a session's start shows a decision of yours, it shows your words, and what
  your AI read in them beside them, marked as its reading.
- Changed: a choice your AI takes in a plan must name what it saw for it: the line it read, or your answer or decision. One with nothing
  behind it is a gap, at every level: the plan is not READY until your AI shows the line or asks you, with its proposal and what each option
  gives. Before, your AI could call a business rule a detail nobody sees, and it went into the plan with no question.
- Changed: words you pass on from a colleague in your own prose ("I asked Emma: keep 100") are asked about in the chat, not on Claude Code's
  permission prompt. The command that stores the record refuses them until you were asked, and credits your colleague only with your own words
  of that yes; the product reads no yes into anything else you type, and with any other answer they are yours. No way of writing that command
  goes around the question, and where nobody can be asked the refusal names what to send. Before, an AI that sent the record in another form got them stored as your decision, and nobody asked you.
- Fixed: a file you let into a small fix after it was closed, before its record was committed, locked every edit, and the command the
  message named did nothing. Each such message now names what lifts it: the one commit of the record. A second close beside a newer plan no
  longer waits for a test run that could never count.
- Fixed: after `/clear` a plan made again carried your "set that plan aside" as its task, and a second plan of one message carried none. Both
  carry the task as you wrote it.
- Fixed: `atlasbound decisionbook seams` of a closed plan names the contract it rests on again, and says so where the commit the plan began
  at is not in the clone; it said that no work was done yet.
- Changed: a blocking question your AI asks once a plan is READY holds the plan's edits until you answer it, or say to go on for now. Before,
  the gate let the edits pass while other places said that the plan is not READY. The gate, `ready`, a session's start, the inbox, the plans
  view and Handoff's note now read one list of what holds a plan, and each says the way on.
- Changed: the end of a turn on finished work asks your AI for its whole report first and for the commit after it. Its last message was often
  about the commit alone. A plan made READY no longer tells your AI to show you a list and to `/clear` before it builds, which it never did.
- Changed: "Researched: the code only" is said once in a session, not in every other message.
- Fixed: a decision whose `keeps` was a text, not a list, ended in `unexpected-error`; it is refused by the field's name.
- Fixed: a question parked with a colleague is not asked of you by the gate or at a session's start, and it no longer stops work your message
  says to start. A plan whose first commit is not in the clone could never be closed and no text said why; the refusal names the ways on.
- Fixed: "we will talk about that later, for now start with half up" lets the work start after your yes to the plan. Such an answer to an open
  question was recorded, and the plan still waited for the question, after your yes too; only a message that said to start in a sentence of
  its own ("... You start.") let it go on. Now a question you put off in your own words, with what stands in for it for now, holds back
  neither a small fix nor normal work. Your AI tells you before your yes which question is still open, what stands in for it, and that the
  plan cannot be closed before you answer it.
- Changed: critical work waits for your answer to a question you put off, also where your message says to start. Before, that message let it
  start. A critical plan that is READY beside such a question covers no edit after the update: your AI is told which question to ask you, and
  your answer lets the work go on with no new yes.
- Fixed: a small fix approved as you ask for it in Turkish was asked a second time where the request ended in a verb the product did not know,
  such as `yap` ("make it so"). It now also reads `yap`, `yaz` and `ayarla`, and the Turkish for rename, convert and move.
- Fixed: where your approval in the request does not count, your AI is told why, to pass on to you with the plan. It said only that it needs
  your yes. The guide now also says where a plain request is still asked a second time: an English one that does not open with its verb, and
  a plan that holds a doc, such as a README that names the renamed function.
- Fixed: asked "did Bora answer?" in a clone connected to DecisionBook Team, your AI said that the answer had not reached it, or told you to
  send the question yourself. A session's start, `atlasbound decisionbook inbox` and `show` now say of a question that was sent who has it and
  since when, and name the one command that asks the server for an answer now. Of one not sent yet they say that Team sends it by itself when
  a turn ends, as does the reply that records it; where nobody can be asked, they say that, why, and what to do. Update DecisionBook Team's
  client too: an earlier one does not say who has a question, and where Team is on but not connected it is said that one goes, though none does.
- Fixed: told not to commit, your AI stopped to ask for a commit before it used a colleague's answer from DecisionBook Team. It now knows the way
  without one: on your word to go by the answer, it records it as your own decision. And where your yes to a plan also decides something new,
  your AI is told what to ask you to type: "I approve", which may name a decision that is on record already.
- Fixed: a shell line was stopped as if it reached `.claude/`, `.decisionbook/` or `.treaty/` where a longer name in it only held the letters: a
  host (`curl https://code.claude.com/...`) or a function (`env.claudeEnv(...)`). Such a name is no path now, except in a line that takes a
  piece of a variable (`${x%Env}`), which may cut the name short. As before, a name that a `-` goes on, and `~/.claude.json`, count as the
  folder. One new limit: a longer name that another program on the line cuts down to the folder's is not seen.
- Fixed: a shell line that only searched for, printed or committed words such as "AtlasBound telemetry is on" was refused as if it ran the
  command those words spell. A line made only of commands that read or print (`grep`, `echo`, `cat`, `git log`), of `git add` and of a plain
  `git commit -m` runs none of its words now. A line that holds anything else beside them (another program, a `cd`, a variable, a file it
  writes) is refused as before.
- Fixed: a shell line that went to a folder that is not there (`cd nosuch; rm app/x.rb`), to a glob (`cd ap*`) or to a folder with a long
  Japanese name was read as if it wrote elsewhere, and passed. The disk is asked where a `cd` leads now. Behind one that leads to no folder,
  or behind one that may not have run (`false && cd /tmp; ...`, a `cd` in a pipe, a branch or a function), what the line writes is asked
  about, and the answer says why. What runs only where the `cd` did not fail (`mkdir build && cd build && touch x`) is placed there and is
  not asked about for that.
- Fixed: a quote, a comment or a heredoc inside `$( )` could end the text for the product before it ended for the shell, and what stood
  behind it was not seen (`echo $(echo "$(echo '")')"; rm app/x.rb) #'`). Each text inside a text is read as zsh, a new and an old bash
  read it, and what any of them would run is judged.
- Fixed: more ways around the guards of the product's own files, of your signing key and of the verbs only you run: a write through a link
  the same line makes, a script that changes folder by itself, `env a-b=1 <command>`, a program whose name is a variable or built when it
  runs (`$c a b`, PowerShell's `& $c`), and PowerShell's own escape in a name. A search of the key's folder is refused by whatever path or
  wrapper the program is called, and wherever a `cd` before it leads.
- Changed: `atlasbound setup --json` names in `unasked` each question it did not put (your name, what to protect, the sources, telemetry)
  and why, so a script sees what is still open. What is asked at a terminal stays as it was.
- Fixed: code handed to a program in the line itself wrote a protected file unseen in more shapes: a function whose path is set after it, code
  piped or fed to `python3`, `node` and the like, a program the code starts, and the files `awk` and `sed` write themselves. Those lines are
  judged by the file they name, or asked about where none can be told. A script file such a program runs (`python3 x.py`) is still not read.
- Fixed: `atlasbound uninstall` said only after its work that the program itself is still on the computer. It says so before you type the word,
  with the command that removes the program too.
- Fixed: on a very slow moment a line that copies a folder or runs a script passed unread. It asks now, and one check's slowness takes no
  time from another's.
- Fixed: usage reports held on your machine for your company's data home went to AtlasBound once `ATLASBOUND_DATA_HOME` was no longer set,
  in one command without it too. A report goes only to the place that held when it was made; until then it waits, and after 14 days it is
  deleted. When a clone whose reports were held is connected, one line says how many days go to that server, before the first one does.
- Fixed: `atlasbound telemetry on db`, typed where reports go to a new place, turned the other modules on there too without a word. Every
  module that will send there is named above the phrase you type. And a no to setup's question holds for the place it named: it no longer
  turns telemetry off for your other repositories.
- Fixed: `atlasbound telemetry next`, typed while another command was sending, said that no report waits. It says that another process is
  sending. And a report file that does not read is counted once in the product's own numbers, not at every command.
- Fixed: a message of yours that ends in a colon ("The deadline is Friday. Then check this:") was left out of the handoff note, so the next
  session never saw it. Only a line that opens a list your plan already holds is left out now.
- Fixed: `doctor`, `setup` and `modules` called an add-on that stands in another's way, or whose package.json does not read, an invalid manifest
  (`manifest-invalid`). They say `add-on-conflict` now.
- Fixed: a clone whose git folder lies under a folder named `worktrees` was taken for a linked worktree.
- Fixed: files named `<file>.tmp.<number>.<number>` stayed for good in AtlasBound's folder in your home, beside your handoff notes, where a hook
  was stopped in the middle of a write. The next write in that folder takes away each one that is over an hour old, those of earlier releases
  too. In any other folder it takes only what an earlier write of that same file left. A write no longer fails, and no longer takes away
  another write's file, where two containers that share a disk write one file at once.
- Fixed: in a repository whose commits hold another computer's `.team/connection.json`, `atlasbound telemetry status` and setup said that the
  usage reports go to the DecisionBook Team server that file names. In a clone that nobody connected they are now held on your computer, as in
  a repository with a committed `.team/home.json`: nothing goes to that server or to AtlasBound, and status, doctor and setup say so.
- Fixed: the README said that `atlasbound uninstall` removes 14 command, agent and skill files. It removes 15, as the command itself says.
- Fixed: `atlasbound uninstall` said nothing of a clone's connection to DecisionBook Team, which stays with its token. It names both among
  what stays, before you type the word, and `atlasbound uninstall --purge` removes them from the computer, with the lines DecisionBook Team
  wrote into the clone's `.git/info/exclude`.
- Fixed: `atlasbound uninstall`, with or without `--purge`, in one folder of a clone took our lines out of the `.git/info/exclude` that its linked
  worktrees share, so git showed the command files of a worktree that is still set up as new, and `git add -A` took them. The lines stay
  while another folder of the clone is set up, and it says so.
- Fixed: `atlasbound uninstall --purge`, typed without a plain `atlasbound uninstall` before it, named only what it deletes beyond that one. It
  says all that goes before you type the word.
- Fixed: the last line of `atlasbound uninstall` named one npm package where Team's is installed too. It names both.
- Fixed: in the first shell of a Linux container (`docker run -it <image>`, with or without `--init`) your commands were taken for an AI's.
  `setup` asked nothing there, and `atlasbound sources none`, which `atlasbound doctor` proposes, was refused. That shell is a person's
  terminal now, as a second one (`docker exec -it <container> bash`) was before. A container started for one command
  (`docker run -it <image> bash -c '...'`) still has no person at its terminal. What an AI tool left running there when it ended is
  not taken for you either.
- Fixed: in the terminal of VS Code (bash, fish) and of JetBrains, and in a shell started with a mode (`bash -o vi`) or through BusyBox
  (`busybox sh`), you were taken for an AI: the file or the mode the shell was given counted as a script. The rule: a known shell with options
  alone, each with the word it takes, is one you type into; one that is given a command (`-c`) or a script is not. An AI tool above that
  terminal is still seen, now also behind options of Node (`node --max-old-space-size=8192 .../claude`, `node --inspect-port 9230 ...`).
- Fixed: the same in VS Code's PowerShell terminal (`pwsh -noexit -command ...`), in a build prompt (`cmd /k`), and in PowerShell started
  with a policy or a folder (`-ExecutionPolicy Bypass`, `-WorkingDirectory`). And an account or a folder of yours named `claude` no longer
  makes every terminal under it an AI's: an AI tool is known by its own name, or by the folder its install made.
- Fixed: on Linux a script your AI writes and starts could hand the product a prompt as if you had typed it. The product looks at the program
  that started the call there now, as it asks macOS who holds the call's output. On Windows this is still not seen.
- Changed: a person's terminal needs a shell by name (`bash`, `rbash`, `zsh`, `fish`, `yash`, `ksh` and the like, or any login shell). Before, any
  program started with no words of its own counted as one, and so did a login shell that was handed a command (`su - dev -c '...'`).
- Changed: the questions of `setup` and `update` are steps: `Step 2 of 3: what to protect`, a blank line between two, a prompt that names its
  step, and one line that says what you chose before the next. They ran into each other, both menus ended in the same `answer 1, 2 or 3:`,
  and the folders were listed a second time after you chose to name your own paths. A wrong path is said under the step it was typed in, and
  a step that has nothing left to ask says that it is left out. An input that ends chose nothing: the name step says that git's name is kept
  with no answer of yours.
- Changed: where `setup` finds no person at the terminal it says so: which questions it did not ask, why, and what to type in which kind of
  terminal. Before, it showed the choices "for the AI" and said nothing. `atlasbound debug who` says the reason in words too, and the refusal
  of `atlasbound sources none` says why nobody was seen to type it and where it works, as `doctor` does where it proposes the command.
- Fixed: the notice of the daily usage report, at `setup` and at a session's start, always named AtlasBound's address, also where your
  company's Team server is set as the one place for the reports. `atlasbound doctor` named the right one. Nothing was sent to the wrong
  place: only the words were wrong. The notice now says what `atlasbound telemetry status` says of that clone: AtlasBound's address, your Team
  server, or that the reports are held on the computer, and why. `doctor` names AtlasBound's address too where they go there.
- Changed: a notice of the daily usage report, a yes at `setup` and `atlasbound telemetry on` hold for the one place they name. In a repository
  whose reports go to another place, nothing is made or sent before you are told of that place, once, at a session's start or at `setup`.
  Before, one notice or yes counted for every repository on the computer, wherever its reports went. After this update the notice comes once
  more for each place; a no still holds everywhere.
- Fixed: the notice said that your Team server keeps the reports until you delete them. It deletes them after 180 days, or the number its
  administrator set, and the notice says so.
- Fixed: `setup`, `atlasbound whoami` and `atlasbound telemetry status` showed a day in UTC, which in Japan was yesterday until nine in the
  morning. They show your own day.
- Fixed: the bug hunt and `atlasbound decisionbook seams` named a contract your plan rests on by a long hash. They name each of its terms.
- Fixed: after `/clear`, your AI was given the task of every plan made earlier in the session as this plan's task too. It is given the
  messages this plan was made from.
- Fixed: when your AI records what a teammate said, you are asked whether the words are theirs. You were not asked, and the words were
  recorded as yours, where the call was written another way: its path in quotes, through `npx`, or behind a variable.
- Fixed: a plan was closed, its record not committed yet, and more work was done under it. The next close took that work with no check and no
  review of it, where the plan's method asks for them; now it waits for both, and runs made after the first close count. Such a plan also
  held every edit until its record was committed where it rests on a contract.
- Fixed: `atlasbound decisionbook method` said nothing where the disk refuses to list your repository's folder of methods. It names the folder
  and the reason.

## 0.33.3

It goes with DecisionBook Team 0.33.3. After the update run `atlasbound update` in each repository, and start your AI session again. The update
changes which tools two of the hooks listen to, adds the command file of `/sources`, and lets `atlasbound sources` commands run without a
prompt. Until then a look in a source through an MCP server or a fetch cannot be recorded as made, and `atlasbound doctor` says
`fix: atlasbound update`.

- New: your team can name where its rules live outside the code: Confluence, Notion, Jira, Figma, a knowledge base, an internal site. Type
  `/sources` in your AI session. Your AI looks at what your repository's files say and at what is connected on your computer, by name
  alone, asks which places to look in, what answers live there and whether there is a company knowledge base, tries each one once, and
  keeps what you named in `.decisionbook/sources.json`. Commit that file, so your team shares it. The commands behind it are
  `atlasbound sources scan | list | add | remove | none | bind`. How a computer reaches a source stays on that computer; `bind` says it.
  So one person names the sources, and a colleague who pulls the file only connects: at a session's start the AI is told to say which of them that
  computer does not reach yet, with the one step for each.
- New: a source can be named for files, for the start of your ids (`PAY-`), or for every plan of normal and critical work. A plan it is named
  for must look there before it is READY, and keeps what it found with the page or item it cites. Any other source is given to your AI in
  one line, for it to judge.
- New: `setup` and `update` ask at your own terminal whether your team keeps rules outside the code, once files are protected and while
  nobody has answered. They show what is connected on your computer, by name alone, and make no source of it. If there is no such place,
  answer no there, type `atlasbound sources none`, or tell your AI session in your own words: that is kept with your name beside what you
  protect, and nobody is asked again until someone names a source. Until one of the two is said, research reads the code only and your AI is
  told to say so: at a session's start, with its questions, and where it asks for your yes. `atlasbound doctor` always says which it is: the
  sources by name, none and who said so, or not answered yet.
- New: a source that could not be used (the login ran out, access was refused, no answer came, or it is not set up on this computer) is said
  to you beside the questions, with what your team wrote on how to get access. The plan waits until a later look answers, or until you say
  of that source, in your own words, that the work goes on without it. Your yes to the plan does not say that.
- New: a look that says it answered counts only where Claude Code reported that a tool of that MCP server, the source's command or a fetch
  answered, where a file of its folder was read, or where you typed the passage yourself. That shows that a call was made, not that the page
  was the right one or that it was understood, so open what the plan cites. DecisionBook itself calls none of these services, and stores or
  refreshes no login.
- Changed: your AI reads before it plans. A plan sent with no record of what was read is refused, and READY asks for 1 such record for a small
  fix, 3 for normal work and 5 for critical work, each naming a file read in the plan's sessions. Before, a small fix needed none, and
  normal work with fewer than 3 got a note. A plan you write whole at your own terminal waits until a session that works on it has read
  those files.
- Changed: a rule that the code cannot answer and you must decide (which way a number rounds, a limit, a cut-off, a default) is to come to you
  as a question, with what each option gives and the answer your AI proposes. Your AI must say of each choice of its own whether it changes
  what someone sees, pays, loses or gets (`changes` in the `assumption` record). One that does, or that does not say, is refused, unless it
  stands in for a question you put off. The other choices are said back to it before it asks for your yes, so that one that is yours still
  becomes a question. The product cannot see a choice your AI never writes down, or one it calls unseen and is not.
- Changed: your yes to a plan is a message of its own. You answer the questions, your AI shows you the plan as it then stands, and your next
  message is the yes. It must hold words that say yes ("yes", "go ahead"; the product knows such words in nine languages). A sentence that
  answers a question or states a rule is no longer taken as the yes.
- Changed: a small fix on a folder or file named for what someone pays (`cart`, `price`, `tax`, `fee`, `discount` and the like) runs as normal
  work, with a check and the command that runs it. Only a plan of kind `refactor`, a change nobody sees such as a rename, stays a small fix
  there; nothing checks that word, so read the diff. A small fix you approve as you ask for it ("... I approve it.") still needs no second
  message, but on such a path only as a refactor: a new rounding rule in `src/cart.js` is planned, shown to you and waits for your yes. Your
  AI is also told to ask first where your request leaves a rule open.
- Changed: with each task your AI is told, also where nothing is protected, to ask you before any edit when a person must decide a rule, or
  when the work reverses a rule that the code, its comments or an issue name as someone's. This is an instruction to your AI: nothing stops
  an edit of a file that is not protected.
- Changed: a plan's id begins with the day where you are, and its decisions and the cards of earlier plans show your day too. It was the UTC
  day, so a plan opened in the morning in Japan had the day before in its id. Stored times stay in UTC, and an id written before stays as
  it is.
- Fixed: of two drafts opened on one branch on one day, the later one is taken as the open plan. It was the one whose title came last in the
  alphabet.
- Fixed: once the telemetry notice had been shown on this computer, `atlasbound setup` said nothing of telemetry while it was on. While the
  default holds, setup now says in one line on which day the notice was shown and how to stop telemetry.
- Fixed: where `ATLASBOUND_DATA_HOME` on a computer names another Team server than the repository, `atlasbound doctor` and
  `atlasbound telemetry status` name both, the command that connects the clone to the computer's server, and what to set where the
  repository's is the right one. They named one, and no way out.

## 0.33.2

It goes with DecisionBook Team 0.33.2. After the update run `atlasbound update` in each repository, and start your AI session again.

- New: `atlasbound protect` and `setup` name what the automatic list leaves out (CI and release files, Docker and nginx files, a tool
  folder's scripts, a loose script at the root), with the command that adds it. Nothing of it is added by itself. `protect --json` gains
  `leftOut`, `leftOutLine` and each candidate's `total`.
- New: "we will talk about that later, you start" starts a small piece of work. The plan names what your AI assumed for now and the question
  that is still open, and it cannot be closed before that question is answered.
- New: where AtlasBound, DecisionBook, telemetry or Team asks you to type a command at your own terminal, it also shows it with full paths,
  for a terminal that opens with another Node and does not find `atlasbound`.
- Changed: the automatic protect list offers the folder that holds your code. A tool's own folder (`.claude/`) is no longer offered for one
  script, nor a folder of documents for one tool in it; many loose scripts in a folder of documents are offered as `folder/*.py`, which
  covers a later one too. Each row says how many files its folder covers, and each choice of setup's question says what follows from it.
  **If you chose the automatic list in an earlier version**, it stays as it is, whole folders among them. To take the new one, run
  `atlasbound protect --none` at your own terminal, then `atlasbound protect --source`.
- Changed: a small fix you approve as you ask for it, in the first message of a session ("... I approve it."), is not asked a second time. It
  opens one plan, of the source files you name and their tests; where you name none, one source file and its test. The product goes by the
  file's name and place: docs, settings, workflows, scripts, and files named for config, build, delivery, access, payment or deletion are
  asked as before. A file whose name does not show its kind is not recognised, and neither is every condition written into the request, so
  write none there and read the diff. Where your AI opens the plan without your yes, the next call that only completes the plan takes it.
- Changed: `atlasbound uninstall` says before you type its phrase what goes and what stays in this very clone; what git holds stays.
- Changed: beside a read of AtlasBound's own files or the AI host's settings, a line is stopped where another part changes what the reading
  command runs or means: PATH, HOME, an alias, a link, git's settings, a `cd` to a folder the text does not name.
- Fixed: your AI session no longer plans, or asks your yes for, a file that is not protected. With each task it is told which paths are
  protected and that any other file is edited directly.
- Fixed: a shell command that only reads AtlasBound's records or the AI host's settings is no longer stopped because another command stands
  on the same line: `npm test; ls .decisionbook` passes. What could still reach the file (a pipe, a variable, a glob) is stopped as before, and
  the message names the command it was stopped for; where the file is named in code handed behind an option (`node -e`,
  `python3 -c`) or in a heredoc, it says that `atlasbound decisionbook show` reads a record. This is for the Bash tool: a line of the PowerShell tool is judged as before, so one that only
  reads such a file is still asked there. It is a check on the command's text, not a sandbox: the README names its limits.
- Fixed: `atlasbound debug shell '<command>'` gives the answer of every check of a command, word for word: that one's, and the plan gate's for a
  protected file; of a line a check stopped it said only that no file was written, or how many files it names.
- Fixed: `awk -i inplace` and vim, vi, nvim, ex, ed and nano on a protected file count as writes, and `source ~/.bashrc` is no longer asked
  about.
- Fixed: a document in a test folder counts as a document, not as a test, and Groovy and Gradle files count as code.
- Fixed: a file name with a line end or control characters can no longer add a line of its own to the protect list.
- Fixed: a question DecisionBook Team could not send is listed at a session's start as one nobody has, with the reason, not as waiting for a
  colleague. `atlasbound decisionbook show <plan>` says the same of it.
- Fixed: uninstall no longer says that the folder with your name holds your sentences.
- Fixed: telemetry and its row in `atlasbound doctor` say that a clone's damaged connection file does not read; they said that its connection
  was switched off.
- Fixed: once Handoff's one notice about a full context was said, a prompt no longer reads the session's transcript again.
- Fixed: a hook that ran past its time no longer makes Node print a warning beside its answer.

## 0.33.1

It goes with DecisionBook Team 0.33.1. 0.33.0 was not published on its own: its lines, below, ship in this release.

- Fixed: a repository connected to Team before 0.32.0 had no `.team/home.json`, so a colleague's clone of it that was not connected yet sent
  its usage reports to AtlasBound. After the update run `atlasbound update` in a connected clone: it writes the file, and one person
  commits it (`git add -f .team/home.json`, also where git ignores it). A file that is there, here or on the branch your colleagues clone, stays as it is.

## 0.33.0

It goes with DecisionBook Team 0.33.0.

- Changed (breaking for a program that reads it): `atlasbound telemetry status --json` answers short. Each entry of `states` names its
  module and packages only; every count a module may send comes with `--catalogue`. `overridden` is gone; `stored` is new: the choice you
  made, where a switch in the environment stands over it.
- Changed: turning telemetry on or off begins its answer with what is so now. Under `ATLASBOUND_TELEMETRY=0` or `DO_NOT_TRACK=1`, its
  status names the switch and says your stored choice beside it.
- Fixed: a clone connected to DecisionBook Team whose Team module or connection is off, on a branch without the committed
  `.team/home.json`, could send its daily reports to AtlasBound. It keeps them on the machine now, and `atlasbound telemetry status` and
  `atlasbound doctor` say what is off and the command that turns it on. The same holds in a linked worktree of a connected clone and in a
  clone whose connection file is gone, and none of these asks the npm registry for a newer version.
- Fixed: a deletion you asked for (`atlasbound telemetry reset --forget`) goes only to the server your reports went to. From a clone that
  reports to another server it waits. What an earlier release sent to AtlasBound is never said deleted by your Team server's answer: from a
  connected clone it waits until you run the command in a repository that is not connected.
- Fixed: what the product writes in its own store in a repository can be read by your user alone (folders 700, files 600); what was
  wider is closed at its next write. A disk that has no such permissions is written as before.
- New: with paths protected, `atlasbound doctor` also asks the gate about a protected file and expects a denial: a gate that lets every
  edit through is a failed row.
- Changed: `setup` names the files to commit, `help --all` names the commands only a person may run, and `protect --help` says that you
  choose the paths and an AI session asks you.
- Fixed: each package inside the tarball says the release's version, not 0.0.0.

## 0.32.1

It goes with DecisionBook Team 0.32.1.

- Fixed: the update notice names the newer release in its install line (`npm install -g atlasbound@<v>`): a plain
  `npm install -g atlasbound` gives npm's `latest`, which may be another release.

## 0.32.0

It goes with DecisionBook Team 0.32.0. 0.31.0 was not published on its own: its lines, below, ship in this release.

- New: plans out of git, shared through DecisionBook Team. A repository whose `.gitignore` holds `.decisionbook/` keeps its
  plans out of git; with Team, `team-client sync` brings each clone the records of its branch's plans (Guide, "Plans out of
  git (with Team)").
- Fixed: `close` of a plan whose file git ignores printed a `git add` of the plan record that git refuses; it now says the
  record needs no commit.
- Changed: telemetry has one data home. In a clone connected to a DecisionBook Team server, the daily reports and a deletion request
  go to that server instead of AtlasBound. A repository's committed `.team/home.json` (written by `team-client connect`) or
  `ATLASBOUND_DATA_HOME=<Team URL>` on a machine keeps the reports of a clone not connected yet on the machine (`telemetry-held`, at
  most 14 days): nothing reaches AtlasBound. `atlasbound telemetry status` says where they go. The switches are as before.
- Changed: with a data home set, the daily update notice asks no registry outside (only a mirror `npm_config_registry` names), and
  `atlasbound doctor` shows one row: `data home: <url> (everything goes here)` or `data home: none (vendor telemetry: on|off)`.
  `ATLASBOUND_DATA_HOME` is a lock: a repository that names another server sends nothing anywhere.

## 0.31.0

It goes with DecisionBook Team 0.31.0.

- New: `atlasbound pin <x.y.z>` keeps a repository on one AtlasBound release, in `.atlasbound-version` at its top, which you commit.
  The update notice then names that release instead of the latest (and asks no registry), and `atlasbound doctor` says when this
  machine runs another. It warns and never blocks; `atlasbound pin off` takes it away, and `atlasbound pin` says what holds the
  version. It is yours only, at your own terminal: an AI session is refused it, and an AI edit of the file asks you first.
- New: where DecisionBook Team holds the version (its administrators' version policy), the team's setting stands: the update notice
  names the team's release, its deadline and the one line that installs both packages, and `atlasbound pin` says so and changes
  nothing.

## 0.30.2

It goes with DecisionBook Team 0.30.2.

- New: after a command a person runs at a terminal, one line on stderr says when a newer release is out, and the command that
  updates it: `npm install -g atlasbound` (DecisionBook Team's own client names its own line). The npm registry is asked which release is the latest at most once in 24 hours (`GET
  https://registry.npmjs.org/atlasbound/latest`, nothing of yours in it), and its answer is kept in `~/.atlasbound/update-notice/`. A
  registry that does not answer changes nothing. Never in an AI session, a hook, CI, or with `NO_UPDATE_NOTIFIER` or
  `ATLASBOUND_NO_UPDATE_NOTICE` set. `atlasbound telemetry off` and `ATLASBOUND_TELEMETRY=0` do not stop it; those two do. A
  company's own npm registry (`npm_config_registry`, by https) is asked instead of the public one.
- New: `atlasbound doctor` colours its lines at a terminal: what holds green, a problem red, what was not measured yellow. The words
  stay as they were. `NO_COLOR` turns colour off, `FORCE_COLOR` turns it on where no terminal is; an AI session never gets it.

## 0.30.1

It goes with DecisionBook Team 0.30.1.

- Changed: a contract read from the copy DecisionBook Team carried to this machine heads its data frame with "(the copy Team
  carries)", where it said "(not pinned)": the copy is the file its provider offered, not a file without a pin.

## 0.30.0

It goes with DecisionBook Team 0.30.0.

- New: a pinned contract file is read where your own access cannot open it. A reading takes the file's bytes from ONE order: this clone's
  git objects when the commit is here, else the copy DecisionBook Team relayed to this machine for exactly that address and the pin's
  digest, else your own `gh` on the host of this clone's `origin`. A copy is judged exactly as a file from git (digest, each record's
  form and signature, the accepted line, the revision, the relied terms); a copy of other bytes is no copy of the pin, and the host is
  asked. A reading says where its bytes came from (`via`: `git`, `team` or `host`).
- New: `contract trust --source <link> --key <public key>[,...]` (the person's, at their own terminal) adds to this repository's trust
  anchor the signers and policies of the relayed copy of that file, only where their keys are exactly the ones typed, as the provider's
  own `contract key` line says them, compared outside Team (`contract-key-other`), none joins a seat trusted here with other keys
  (`contract-seat-held`), and the file verifies under them alone; else nothing is written. A key is never trusted for being in Team.
- Changed: `contract offline on` and `--offline` read on this machine only: the clone's git objects and the copies relayed here.
- Fixed: an AI session's `contract show` or `contract diff` of a link whose path names the trust list's folder is no longer refused as
  a write of the trust list; a redirection, a chain or another program on the same line still is.

## 0.29.3

The code is that of 0.29.2; the README changed. It works with DecisionBook Team 0.29.3.

- Changed: the README says that DecisionBook Team is hosted by us, or runs on your company's own server, with ten seats free and
  more under a licence from AtlasBound, and that no source file is sent to AtlasBound. Nothing in this package sends anything to
  Team.

## 0.29.2

Contracts: while your AI finds a module's contracts it reads your code and writes only the contract cards: the gate refuses each write
to your code that it can read.

- Fixed: "take the answer you proposed" in a contract finding no longer changes your code. From the moment a session loads the
  contracts skill until it opens a plan (`atlasbound decisionbook new`), DecisionBook's gate refuses every write it can read to a file
  of the repository outside `contracts/` and `.atlasbound/drafts/`: Edit, Write, NotebookEdit, and a shell command that names its
  target (a redirection, `rm`, `mv`, `cp`, `tee`, `sed -i`, a whole folder). This holds in a repository with no protected paths too.
  The refusal (`contract-finding-code`, new) names the file and says how to change code: a plan, or a new session. Before, an AI
  could take those words as leave to change code. One limit: a shell command whose writes the gate cannot read from its words, such
  as a script, a build, `git stash` or a path in a variable, is not caught.
- Changed: the contracts skill says so too. A finding never proposes a change to code as an answer; a break it finds in the code is
  told to you. The plan for the contract tests comes first, as before, and ends the finding.

## 0.29.1

Repairs: AtlasBound's own settings file is named when it does not read, a clock that ran ahead leaves no question behind, and a
company's own GitHub works under any host name. Contracts: your AI finds a module's contracts more fully, and only on Fable or Opus.

- Fixed: when AtlasBound's own settings file is no JSON, `atlasbound doctor`, a command's refusal and the hook's note name the file and
  the line where it breaks (`.atlasbound/cli/config.json line 3: not valid JSON`), or say that it is empty. Before, they said
  `config-invalid: not valid JSON` and no file.
- Fixed: a plan made while the machine's clock ran ahead, the clock then set right: the first edit inside that READY plan passes.
  Before, it asked once (`hook-lost: decisionbook.preEdit (trace-invalid)`) and gave no cause.
- Fixed: a company's own GitHub is known by your `gh`, not by the letters of its name. `atlasbound decisionbook bug issue` builds
  its links for github.com and for the host your own `gh` is set for (`gh auth login --hostname <host>`, or `GH_HOST`). Before, a
  host was GitHub only when its name held "github": `git.example.com` or `example.ghe.com` was refused (`evidence-host`). A host
  your `gh` is not set for is now refused in those words, with the two ways to make it so. GitLab is known by its name, as before.
  Stricter than before: a host named `github.<company>` is GitHub now only when your `gh` is logged in for it or `GH_HOST` names it
  (before, its name was enough). An origin through GitHub's ssh on port 443 (`ssh://git@ssh.github.com:443/...`) is refused too;
  before, its links were built on `ssh.github.com`, where no issue is.
- Fixed: when a teammate's words on an issue cannot be read because your `gh` holds no login for your company's host, the refusal
  says so and names `gh auth login --hostname <host>`. Before, it said "could not be read (gh did not give it)" for every cause.
- Fixed: the `gh` that reads an issue is handed your company's certificate authority and proxy where your shell names them
  (`SSL_CERT_FILE`, `SSL_CERT_DIR`, `NODE_EXTRA_CA_CERTS`, `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`). Before, they did not reach it,
  so an issue on a host behind a company authority or a proxy was not read. GUIDE and PRIVACY name them.
- Fixed: Claude Code no longer warns at every start that an allow rule of the project "is not matched by file permission checks".
  Setup allows the AI's drafts folder by `Edit(/.atlasbound/drafts/**)` alone, which Claude Code applies to its Write tool too; the
  `Write(/.atlasbound/drafts/**)` rule beside it matched nothing. `atlasbound update` in a repository set up before takes it out.
- Fixed: a plan whose title holds no word in Latin letters, such as a Japanese title, takes its branch's words in its id
  (`2026-12-15-feature-cancel-order-3f9a` on `feature/cancel-order`). Before, every such plan was `<date>-plan-<4 hex>`. Ids stay
  ASCII; the title stays in the plan as it was written. An id made before stays as it is.
- In 0.29.0 already, and missing from its notes: a line of Claude Code's PowerShell tool is read by PowerShell's rules. Its `\` is a
  folder's, so a path that leaves your repository and comes back through a wildcard (`Move-Item x ..\r*\.tre*\trust.json -Force`) is
  judged as the same path in a sh line: the trust list is refused, a settings file or a record of AtlasBound asks you. A wildcard in
  the place of a guarded folder's dot behind such a glob (`..\r*\?treaty\trust.json`) is judged too. Your signing key and AtlasBound's
  folder in your home are refused in PowerShell's spellings as well (`~\.atlasbound\...`, `$HOME\...`, `$env:USERPROFILE\...`); before
  0.29.0 only their `/` spellings were.
- Changed: finding a module's contracts ("create the contracts for payments", `/decisionbook contracts payments`). The AI now
  takes the scope without a question when one folder is the module and asks when it takes more than one glob; it lists who in your
  repository takes from the module and what the module takes from others, and cards both; it reads the other side of an edge in
  another repository when that one is on your machine and asks you once where it is when it is not; a module with more than 15
  other sides is carded whole, never as a sample; your own notes in `contracts/finding.md` are read first; a module that has cards
  is compared with the code (unchanged, changed, new, gone) and no card is deleted or rewritten without your yes.
- Changed: below Opus at effort xhigh contract finding performs poorly, so it runs on Fable or Opus only. Typed as
  `/decisionbook-contracts <module>`, the turn asks for Opus at effort xhigh, and so does every other use of that typed command; in
  plan mode, in auto mode or under your company's model restrictions the session keeps its model, and `CLAUDE_CODE_EFFORT_LEVEL`
  keeps its effort. Asked in words or through `/decisionbook contracts <module>`, the skill runs on your
  session's model: on a smaller one the AI tells you "Contract finding performs poorly below Opus at effort xhigh", finds nothing
  and stops. It cannot see your session's effort, so on Fable or Opus it says once that `/effort xhigh` is the setting.

## 0.29.0

Repairs: a file of yours that does not read is named and kept as it is, a file keeps its mode, and the daily report goes more often.

- Fixed: a shell write into the product's own folder in your home is refused in the spellings of the home a person types.
  `"$HOME"/.atlasbound/...` (the home in quotes), `${HOME%/}/...` and a path held in a variable of the same line (`F=~/...`) passed, so
  an AI could have written a message in your name there.
- Fixed: everyday commands over the folders beside your repository (`ls ../*/package.json`, `tar czf all.tgz ../*`,
  `rsync ../$APP/dist/ public/`) are no longer refused as a write of `.treaty/trust.json`. A word that may come back into your
  repository (`../r*/.tre*/trust.json` in `repo`, `../*/.cl*/settings.local.json`) is judged by what follows: the trust list is
  refused, a settings file or a record of AtlasBound asks you. Not where the first name inside your repository is itself a variable or
  a brace list (`../*/"$D"/trust.json`, `../*/{.c,x}laude/settings.json`): such a word passes. Nor is a word after a `cd` in
  the same line judged so, a brace list that holds a `/`, or a link of another name behind a glob (`../*/link`). A file or a folder
  that a command writes by such a glob, or unpacks or moves into (`cp x ../r*/src/a.js`, `tar xzf t.tgz -C ../r*/`, `cd ../r* && ...`),
  is judged by every gate as with the name typed, but a protected file of your code behind a `**` (`cp x ../**/src/a.js`) is not seen.
- Changed: every text gives the CI line whole: `atlasbound decisionbook contract check --run --base origin/main`, that branch fetched first.
  Known limit, in every release so far: without `--base`, a key added to `.treaty/trust.json` in a commit of the same work counts, in CI
  and in the plain check on your machine. If your CI runs the line without `--base`, add it.
- Fixed: a command that only reads `.gitignore` (`sed -n 1,20p .gitignore`, `rg x .gitignore`) no longer asks; a write
  whose place can be read from the line does.
- Fixed: `atlasbound handoff keep --file <draft>` with no session to keep it for exits 1 and leaves the draft. Before, it wrote
  nothing, exited 0 and deleted the draft.
- Fixed: Japanese and Chinese, written without spaces, are read as sentences and words. Two sentences with no space between them
  (`はい。エクスポートではやめてください。`) are found as your words and kept as you typed them; lists with `・` or `１．`, speakers
  (`田中さん：…`), `issue #12を直して`, a short task and a search are read too. A kept line of the handoff goes with a sentence that
  ends in a word for done, dropped or changed (`もう不要です`). It stays where the sentence denies it (`変更しません`, `変更は不要です`), asks,
  or holds a word such as `まだ`, `場合`, `たぶん` or `このまま`.
  Known limits: a sentence that changes something else beside the line (`上限は100件で固定、色を変更します`) still lets the line go, as in
  English; half-width katakana is not read as full-width; a verb of work before an issue's number is read in English alone; words
  are told apart by Node's own dictionary (full ICU, as in every official build).
- Known limits: in a repository that lies directly in your home (`~/shop`), a word that begins in the folder above and expands (`../*`,
  `../$APP`) is still refused, as if it reached your key folder. Not seen by the guards: a path a shell variable completes inside a
  program's text (`python3 -c "open('$PWD/src/a.js','w')"`, the same with `$HOME` and the product's folder), and the file `find -fprint`, `-fprintf` or `-fls` writes.
  Nor does the plan gate see a protected file of your code behind a glob that stands inside the repository (`cp x s*/a.js`).
  0.28.x refused some of these only because it refused nearly every word that began in the folder above; 0.29.0 does not judge them: a
  copy by `ditto`, `bsdtar` or `gtar` into such a glob (`ditto x ../s*`), `cp -R` or `rsync` into `../$X` in a repository that protects
  no path, a copy by a path that climbs back after a glob (`../s*/../shop/src/a.js`), and extended globs a shell has switched on
  (`shopt -s extglob`). As in 0.28.x, a PowerShell path that starts where the command runs with a wildcard in place of a folder's
  leading dot (`Move-Item x ?treaty\trust.json`) is not judged either, nor such a path in a sh line that switches on `dotglob`,
  `globdots` or `GLOBIGNORE` (`shopt -s dotglob; cp x */trust.json`). Review such a change like code.
- Fixed: setup, update and uninstall of 0.28.x and before wrote a file of yours back with a wider mode: a Claude Code settings file you
  had closed (600) came back readable by every user of the machine (644). A file of yours that AtlasBound writes into keeps its mode now.
  A file already widened stays so: where it holds a secret (a token in `env`), run `chmod 600 .claude/settings.local.json`.
  `atlasbound doctor` says it when your settings file holds an `env` and others can read it.
- Changed: the daily usage report now also goes after a command that only looks at a plan or a handoff note, not only after one that
  wrote a record. Before, most reports waited and were dropped after 14 days. It goes at most once per UTC day for each repository
  (before: 24 hours after the last one). What a report holds, its notice and every off switch are unchanged (no new data); a hook, a
  `debug` and a `report` command never send. A network whose name lookup hangs no longer holds a command past the 3-second limit, and
  commands run at once against a failing server make one attempt.
- Changed: with `--target <dir>`, every relative path of the command (`--file`, `--script` too) is read from that folder, as `git -C`
  does.
- Changed: a value given to a flag that takes none is refused by the flag's name, before anything runs (exit 2): `atlasbound uninstall
  --purge=false` says so and deletes nothing. Before, it was read as `--purge`.
- Fixed: when the file that keeps your name on this machine does not read, `atlasbound whoami`, `doctor`, `setup` and `debug who` say so,
  name the file and the one command that writes it again (`atlasbound whoami --name "<your name>"`). Before, they said no name was
  kept, and the next `atlasbound setup`, an AI's too, wrote git's name over yours.
- Fixed: setup, update and uninstall write your local Claude Code settings file back in its own indent, line ends, byte order mark and
  last newline (it came back with two-space indent). Its layout is not kept: a list written on one line comes back
  over several, `1.0` as `1`, and a file that held only `{}` or empty lists goes; no setting is lost. One CRLF line no longer turns all
  of `.gitignore` to CRLF. A committed `.claude/settings.json` that holds only `{}` or empty hooks stays, byte for byte, after uninstall; a setup or update that was killed part way is taken back whole by uninstall; a hook row of yours
  that runs nothing, or a null one, no longer disappears or stops setup.
- Fixed: `atlasbound doctor` names a product package whose `package.json` does not read (an install cut short), and a chosen module
  whose add-on is gone, with the way to leave it out. While such a `package.json` does not read, each hook says that its gate is
  missing and `atlasbound update` says it and exits 1; the module stays chosen and is on again once the package is whole. Before,
  `update` switched it off for good, as if by choice, and no line said so. An add-on that does not read is said once a session, not at
  every tool call.
- Fixed: DecisionBook. While `.decisionbook/config.json` cannot be read, no plan becomes READY, no yes is taken, no plan closes and
  `decisionbook method` refuses; each refusal names the file, the line where it breaks and why, and says to repair it. Records are
  still kept. Before, such a plan became READY as normal work even on a danger zone, and its close asked for no checks and no review.
- Fixed: a `.treaty/trust.json` that does not read is said as that where a test's confirmation rests on it, and `decisionbook contract
  check` exits 1. Before, the confirmations read "not confirmed", you were sent to confirm again, and the check passed. A session's
  start, `ready`, the edit gate, `inbox`, `doctor` and the `contract` verbs name the file, the line where it breaks and the way out;
  before, they said a record was refused and sent you to `contract trust`, which refused too. `ready` no longer hands an empty `[]`.
- Fixed: a plan file that does not read and that you changed here and did not commit (an unfinished merge, a torn first line, an empty
  file) is named at each task message, and `decisionbook new` refuses until it reads. Before, the message said there was no plan and a
  second one opened beside it. A torn line of such a file holds the turn's end and an issue, and `close` refuses a plan with one; before,
  a finding on that line counted as none.
- Changed: a committed plan file that does not read, a teammate's too, stops nobody: it is named at the session's start and the work goes
  on. Before, it held every turn's end, and one with conflict markers every protected edit. Each place says the same sentence with what
  to do: take the line out, restore the file or take it out, or update AtlasBound where a newer version wrote it.
- Changed: a question is refused as asking leave only where it asks, in so many words, whether the AI may edit a file the plan names
  ("May I edit src/a.js?", in English or Turkish). Before, any question that named a planned file and held "permission to", "is it ok to"
  or "may i..." was refused, also one about your product ("may a viewer with no permission to export ...").
- Fixed: `inbox` and `resume` say that the protect policy does not read; `contract check --run` in an AI session says why it is refused;
  `contract publish` with no origin says so before it asks your passphrase.
- Fixed: when the AI host's transcript cannot be read (its folder is a link, the disk refuses it), the failed read is on the trace by
  its code. An edit passes as before, and the trace says the method's model floor judged nothing.
- Fixed: the tokens and the cost of a plan whose review agents end at the same time are counted whole; a `close` that finds no commit
  of the plan leaves an earlier close, not committed yet, as it was; `bug check` after a close in the same session no longer stops on a
  fault.
- Fixed: two answers with no letter or digit in them (two different emojis) are no longer read as the same answer; a question about
  `src/a.json` is no longer read as asking leave to edit a planned `src/a.js`; the address of a GitLab issue (`.../-/issues/12`) in a
  message names the issue, as a GitHub address does.
- Fixed: `env -i ...` and `env -u NAME ...` in front of a bound test's command are read past, so the warning for a command that cannot
  fail, and the list of the runner's files a confirmation covers, are right again.
- Fixed: a module named without its ending in a promise is the file an import loads: `auth.ts` before `auth.json`, never a style sheet
  or a document of the same name beside it. A module an import only finds through a bundler's settings (`auth.vue`) is named with its
  ending. `contract test` wants the term's id in the test file as whole words; an id that only stands inside a longer word is refused
  (bindings made before stay). One shell command that sends two record drafts asks about the teammate words of both. The bug hunt's
  agent is told the lens `decisions` among those a finding may name.
- Fixed: `seams <id>`, the bug hunt's pack and its stop gate: a removed line that begins `-- ` (an SQL, Lua or Haskell comment) or an
  added line that begins `++ ` no longer renames the file of the lines after it. And `close` of an end-to-end plan holds a test skipped
  below an added line that begins `++ `; before, every added line after such a line was dropped and the skipped test passed the close.
- Changed: a diff whose hunk does not hold the lines its header counts is refused (`git-failed`), instead of being half read. git
  never prints such a diff; a cut-off output does.
- Changed: the seams' line rules are wider hints: a seam fires on a changed line that holds one of its names anywhere, that begins with
  one, or, for a definition, that begins with one at the margin (`UPDATE ` and `SELECT ` alone fire the stored seam, any `register`
  or `.on(` the dispatch seam). The word `case` fires dispatch only as a line's first word; before, every sentence with "case" and a
  later colon did.
- Fixed: the shell guard read `gzip -Sc file` as printing only (its `-S` takes the rest of the word as the suffix; it writes), a `tar`
  with no word (`git archive HEAD | tar`) made the command reader fail, and `export NAME=value -p` was not read as setting NAME.
- Fixed: analytics. A damaged record of the last reported day no longer stops every later report (it is counted and the reports go
  on), and an answer of the server that names none of the sent reports is a failed attempt and is tried again, not "sent".
- Fixed: the `list` tool: an `attr` is `name=value`, its value all that follows the first `=`; one without a `=` is refused. It used
  to answer with the records that lack the attribute. A refresh of the map that the system refused to start keeps the system's reason
  in the trace.

## 0.28.3

Fixes to 0.28.2.

- Fixed: where your repository protects no path (as it does until you choose one with `atlasbound protect`), or its policy file does not
  read, the check at the end of each reply failed under a READY plan and showed only `no verdict formed by decisionbook.stop` (since
  0.28.0). So the AI was not told to close a plan with work left uncommitted, nor to make the fixes a review asked for. It is told both
  again. Checks that the plan's method asks for and that are not green are said there by the close, not at the end of a reply.
- Fixed: changed lines were read under a wrong file name or line number, and the check that a plan's known failures stay known passed
  without looking at them, when your git settings write `i/`, `w/` before a name (`diff.mnemonicPrefix`), when they leave the prefix out
  (`diff.noprefix`) and the file is under a top folder named `a` or `b`, for a file name with a letter outside ASCII or with a space,
  and when they join hunks with context lines (`diff.interHunkContext`). Names with a quote, a tab, a newline or a backslash are still
  not read.
- Fixed: on Linux, a number that now belongs to a thread of another running program no longer reads as a running program, so a lock
  left by a program that was killed is no longer taken for a held one because of that thread's number.

## 0.28.2

Fixes to 0.28.1. After you install it, run `atlasbound update` in each repository.

- Fixed: a shell command that changes a Claude Code settings file with a program AtlasBound has no row for (`ed`, `ex`, `vim -es`,
  `sponge`, `awk -i inplace`, `ruby -i`, `shuf -o`, `iconv -o`, `sed 'w file'`, `uniq in out`, `base64 -o`) asks you first, as
  every other write does (where no one can be asked, as in bypassPermissions, it is refused), also inside `$( )`, backticks or `<( )`.
  A line that names a settings file or its `.claude` folder, or a repository's trust list or its `.treaty` folder, now passes only
  when every command in it, one inside `$( )`, backticks or `<( )` too, is on AtlasBound's read-only list (`cat`, `grep`, `jq`,
  `git diff`, `git log` and the like, and `git add`, `git commit`, `cd`, which change no file of your work tree), with no variable set
  before it and nothing it writes (a redirection to a file, `>& file` too, git's `--output`, `git -c`); else it asks for a settings
  file and is refused for the trust list. Not on the list: `rg`, `git grep`, `less`, `more` (a preprocessor, a pager or a log file can
  write), `find` (`-exec`, `-delete`) and `git push` (`--receive-pack` runs a program). So `mkdir -p .claude/agents` or
  `git add .claude && git push` now asks you, and `find .treaty` or a push in the same line as a `.treaty` name is refused: run
  such a line yourself, or split the push into its own line.
- Fixed: more spellings the shell expands are judged as the file they lead to: a glob, brace, bracket or variable in a word whose
  start leads to a settings file (`.clau{d,}e/settings.json`), your signing key folder (`~/.[a]tlas...`, `~/$A$B/...`) or a
  repository's trust list (`.treaty/tru*.json`): asked for a settings file, refused for the key folder and the trust list.
- Known limits of these guards: they read the text of a command and are no sandbox, so a command written to hide a name can still
  reach the file. Not seen: a word that is expanded where the protected name begins (a glob, brace, variable, command or `$'...'`),
  an expanded word after the line's own `cd`, a name inside a trust list folder an earlier command moved to, a file found by its base
  name (`find . -name`), a variable that holds the whole path from another line, and a path a program builds in its own text. Your key
  is locked with your passphrase; review a change to the trust list or the settings like code.
- As designed: a glob whose fixed start is your home (`cat ~/.*rc`) is refused as if it reached the key folder; `sort` of a settings
  file is asked; a line that names none of these files or folders is not judged by them, even where it rewrites the whole work tree
  (`git checkout .`, `git reset --hard`, `git stash pop`, `tar xf`, `patch` or `git apply` of a file from elsewhere); `git commit` runs
  your repository's own hooks, as always; a name that merely starts like a protected folder (`.claude-plugin`, `~/.claude.json`)
  counts as it.
- Fixed: the bug hunt and the review agents' answers are read by one reader; a VERDICT or TREE said twice is named (in a review, no
  answer), never the last one kept.
- Fixed (for those who build AtlasBound): the release's secret scan reads a file saved as UTF-16 as its text, and the growth checks
  stop with the reason when the base they compare with cannot be read; `--no-base` checks without one.

## 0.28.1

Fixes to 0.28.0. After you install it, run `atlasbound update` in each repository: it places the changed skill and settings.

- Fixed: a question about a module's contracts ("what contracts does it have, are they protected?") now loads the contracts skill,
  and the answer comes from `contract check`: it says how many bound terms you confirmed and how many protect nothing yet, with the
  confirm line for each card. Before, an AI could call a bound test that nobody signed "tested".
- Fixed: inline code that writes to a path given after it on the command line (`node -e '...writeFileSync(process.argv[2], ...)'
  in.json out.json`, `python3 -c` with `sys.argv`, `ruby -e` with `ARGV`) is now placed at that path, so the gate judges the
  file instead of refusing a write it could not place. A word that expands, or an option after the code, still leaves it unplaced.
- Faster: your AI's Read, Grep and Glob no longer start an AtlasBound process before they run (0.28.0 added 130 to 240 ms to each).
  Setup and update now write a deny rule for your signing key folder into `.claude/settings.local.json`, and Claude Code refuses
  those reads itself; uninstall takes the rule out. Shell commands keep AtlasBound's own check.
- Changed: in one copy of a repository, your AI can no longer record a person's decision under a key another plan's decision of yours
  already holds (on files that meet) with another value, unless it names that decision as replaced or kept. Before, the write went
  through and the plan could not reach READY until you answered a second question; now the AI is told at once that another matter
  takes a key of its own. A merge of two branches still shows such a pair as a conflict.
- Fixed: the handoff note says how many commits ago each kept line was kept, and a line kept from 0.28.1 on while a plan was open
  moves to the dropped lines, with why, once that plan is closed or set aside (by this session or another). Before, a line such as
  "no code is written yet" was still said as current after the work was built. A line kept before 0.28.1 names no plan and does not
  drop by itself: drop it with `atlasbound handoff drop <n>`, or keep it again at the next /handoff.
- Changed: `contract key` makes your signing key locked with a passphrase of at least 12 characters that you type twice in your own
  terminal (typed unseen, kept as typed, kept nowhere); the key is sealed with AES-256-GCM under a key scrypt stretches from it.
  `contract confirm` and `contract publish` ask it again before they sign. A program that reads the key file holds only ciphertext.
  AtlasBound refuses to sign with a key made before 0.28.1 (it has no passphrase), but until you delete it and take its public key
  out of the trust list, any program that reads it can still sign as you. End it in five steps, which every refused signing prints:
  `contract key` (it moves the old key aside and makes a locked one), `contract trust` the new public key, the new
  `contract trust --remove --seat <s> --key <old key>` and commit the trust list (what the old key signed then reads unconfirmed),
  delete the old key file it names, confirm again.
- Fixed: writing or editing an ordinary file whose text names your key folder or the trust list (a guide, a brief, notes) is no
  longer refused. The key and trust checks judge where a write goes and what a shell line runs, never what a write puts into a file;
  a write whose target is the trust list is still refused.
- Fixed: in a fresh clone whose pin names a provider commit the clone does not hold, a plan that touches the pin's paths now says
  the one command that fetches it (`git fetch origin <commit>` where the pin names no host, else the provider's repository on
  its host) instead of "fetch it with your own git". A plan that touches no pinned path reaches READY as before.

## 0.28.0

Contracts between modules are found, written and caught. A contract is now one short card instead of a bare list of terms, your AI
finds a module's contracts and adds one from loose words, and a test per term catches a change that breaks it. After you install it,
run `atlasbound update` in each repository: it places one new skill (`decisionbook-contracts`). Read "Before you update from
0.27.1" first, and "Known limits" at the end before you rely on it.

### Before you update from 0.27.1

- **The card replaces the terms list.** `atlasbound decisionbook contract publish <module> <contract> --terms <file>` keeps its
  flag but now reads a card: one file, `contracts/<module>/<contract>.card.json`, with its level, its side, the globs of the
  module's code and its terms. A terms file in the 0.27.1 form (a plain list of terms) is no longer read; ask your AI to add the
  contract again and it writes the card. Revisions already published and pins already accepted still read as they are.
- **Output and exit codes that changed.** `atlasbound decisionbook contract` lists cards and pins by level. `contract check` adds a
  line per term and exits 1 on a broken term, a moved schema, a bound test or card changed since the person confirmed it, or a file
  under `contracts/` that is no card. `contract publish` with
  no file at `--terms` is `card-missing`, exit 1 (it was a usage error, exit 2).
- **Mixed versions.** A 0.27.1 reader refuses a contract record that holds a kind new in 0.28 (`http-route`, `http-call`,
  `webhook`, `event`, `data`, `export`, `cli`). Upgrade a provider and its consumers together, and run `atlasbound update` in each
  repository.

### What is new

- **The contracts skill** shows every card whole before it asks for your yes, opens one plan for the tests (the test files and
  the code it breaks once for the red proof) so one yes covers them, proves the subscription of an event a module listens to,
  writes a call to a sibling service of your company as level 3, and reuses a module's existing folder name.
- **Find and add.** Say "Create the contracts for the payments module." or type `/decisionbook contracts payments`: the AI asks one
  question for the module's scope, reads its edges in both directions, leaves out what is no contract, lists the contracts by level
  with the file and line each rests on, shows every card whole and writes nothing before your yes. "Add a contract: ..." or
  `/decisionbook add contract <words>` turns loose words into one card the same way.
- **Levels.** Every card is level 1 (a promise to the outside), level 2 (a dependence on an outside service) or level 3 (an
  inside boundary). `atlasbound decisionbook contract` lists contracts by level and `contract show` prints the level.
- **Seven typed kinds.** `http-route`, `http-call`, `webhook`, `event`, `data`, `export` and `cli` join `decision`, `value`, `identity`,
  `writers`, `update` and `lifecycle`, each with exactly its own keys. A schema file you already have is referenced by its path and
  digest, never copied.
- **`atlasbound decisionbook contract draft <card file>`** judges one card exactly as `publish` does and names the field it
  refuses; it writes nothing, prints the card as a person reads it, says how many files each scope glob matches and warns past 40
  lines. `contract show <module>/<contract>` shows a card with the pins of the same repository that rely on it, and `contract show`
  of a pin prints its level, digest and revision.
- **`atlasbound decisionbook contract test <card file | pin> <term id> --command "<one line>" --file <test file>[,<file>...]`** proposes
  a test of your own repository for a term: one of the command's words is the test file's path, and `--file` names after it every
  other file its run reads. Nothing in AtlasBound knows your test
  framework: it keeps a command line and the exit code the AI host reports for it (a report piped into the hook from the AI's
  shell is not heard; told apart on macOS, a named limit elsewhere).
- **`atlasbound decisionbook contract confirm <card file | pin> [<term id>] [--all]`**, typed by a person, makes a proposed test
  count: it shows each binding with its files (and a warning where its command cannot fail), asks for each, and SIGNS the yes with
  the person's contract key over the command, the card or pin file and every covered file: the test file, the files the binding
  names, and the runner's own files DecisionBook's `contracts/runners.json` lists for the command's runner (its first word after
  any `NAME=value` and `env`): `package.json`, `.npmrc` and lockfiles for node/npm/npx/yarn/pnpm/bun, the make files, pyproject and
  every `conftest.py` up the test's path for pytest, and the Go, Cargo, Ruby, Maven, Gradle equivalents, each by its exact name
  in its folder's listing; one absent is signed as absent, so a runner file added later reads `test changed`. Only a signature that verifies against a person's seat in `.treaty/trust.json` counts; a later change of a covered
  file reads `test changed` or `contract changed` until the person confirms again. Line ends are not content.
- **`atlasbound decisionbook contract check --run`** is for CI and your own terminal: it runs the bound tests whose signed confirmation
  verifies, each once (in CI: `contract check --run --base origin/main`, so a key a commit added to .treaty/trust.json signs nothing),
  with a 600 s limit that kills its process group, and exits 1 on a break, a binding not confirmed or not run, and a typed
  term of a level-1 card with no test. It is refused inside an AI session. Without it, a machine that kept no run (CI, a fresh
  clone) reads every bound term as `not run`.
- **`cli` is a typed kind** for a command-line tool: its command, its arguments as typed, its output format and fields, its exit
  codes. **`http-call` says what the call sends and reads back** (`request`, `response`, both required) and may name the
  `headers` it must send and how a retry is told apart (`idempotency`).
- **`contract check` is per term:** `verified`, `broken`, `not run`, `bound, not confirmed`, `test changed`, `contract changed`,
  `no test`, `schema moved`, `bound twice` or `stale`; it exits 1 on `broken`, `schema moved`, `test changed` and `contract changed`.
  Its last line counts the bound terms not confirmed: until the person signs them they protect nothing, red or green.
- **The close rule.** A plan's work that changes a file in a card's scope or under a pin's paths, the card or pin itself, or a bound
  test file (what differs from the plan's start, a merge included) cannot close until each bound test of that contract ran green on
  it and the person confirmed each binding over its files as they are, whatever its method. A term with no bound test owes nothing.
  The end of a turn tells the session once for each state of its work; with no plan nothing holds, and `contract check` says it.
- **A term is bound once.** `atlasbound decisionbook contract unbind <card file | pin> <term id>` is typed by a person. A row
  rewritten by hand, script or commit reads `bound, not confirmed` unless a person's seat .treaty/trust.json trusts signed it.
  `contract check` names the seat and key of every signature, says `TRUST CHANGED` where .treaty/trust.json differs from its base
  (`--base <commit>`, the plan's start, or HEAD), and a term signed with a key added since then reads `unconfirmed (key added in
  this work)` and fails, unless you added that key yourself with `contract trust` on this machine (your home folder keeps that you
  did, so a repository's first plan closes once you sign). A base named with `--base` decides alone: trust, commit .treaty/trust.json and
  merge it to main first, then your confirmations count in CI.
- **Refused to an AI session in every permission mode:** a call whose text holds the key folder's path (the spellings a person
  types), a Read into it, a recursive read from it or a folder above it, and a write of .treaty/trust.json by a write tool or by any
  command of a shell line that names it and is not a reader. What these checks are for is in the Known limits below.
- `contract publish` prints the seat, the key and the policy address a consumer's owner needs, and a publish that changes nothing
  names the revision the file already holds.
- A scope on the card says which files a contract covers: work that changes one owes the contract's bound tests at its close.

### Fixed

- A turn's end no longer holds a session for protected files a teammate's commit changed (a pull, or their work in the same
  checkout); only the commits this clone's own author made count. `atlasbound debug trace` shows how many were left out.
- When a file joins a READY plan after your yes, the gate now says so and tells the AI how your typed yes is recorded; the yes
  you already typed opens the file in the same turn, with no second confirmation.
- `atlasbound decisionbook bug issue` on a repository whose origin is not on GitHub or GitLab says what to do next.

### Known limits

- A consumer relies on the terms of a contract it uses, not on single fields of a term.
- The provider sees the pins of its own repository only; consumers in other repositories are not visible from the provider's.
- A test is only as good as the one your AI wrote and proved; a term that cannot be tested stays `no test` and is said. No
  gate checks that a bound test was seen red once.
- A card's level is not part of what a pin pins: a level that changes is published as a new record, and `contract diff` does not
  say it.
- A card published with `--path` to another place than `.treaty/provided/<module>/<contract>.jsonl` is listed as a draft.
- `schema moved` is said for a card's terms, not for a pin's.
- A file git does not track that is neither in a plan's paths nor a test is left out of the files a plan's work changed.
- A confirmation covers the files a binding names and the runner's files `contracts/runners.json` lists; another file the test
  reads (an imported module, a fixture under another name, `node_modules`) is not covered, and a runner the table does not list
  covers none of its own files.
- What the contract checks are for: they stop an AI session from passing a broken contract by mistake or by a shortcut (rebinding,
  editing the bound test or runner files, forging rows, adding a key: refused at the gate, or shown by `contract check` and caught in
  CI by `contract check --run --base origin/main`). They are not a wall against a session that deliberately runs code to read the
  person's key file: the gate does not see a path built in code, a link made to the key folder first, or a `cd` into it followed by
  a relative read. A passphrase-protected key is planned. A session's own commit moves HEAD: pass `--base`. CI trusts the seats
  .treaty/trust.json names: review a change to it, and to `.decisionbook/contract-tests.ndjson`, like code. `contract check --run` is refused where an AI session marks its processes; one that
  strips its marks gets real exits and keeps nothing.
- Signing and confirming stay a person's: `key`, `trust`, `publish`, `accept`, `confirm` and `unbind` are refused in an AI session.

## 0.27.1

A plan's level now picks its development method, the built-in methods are renamed and run on Sonnet, and the bug hunt is part
of end-to-end test writing only. It also adds the `e2e` method and a way to keep, prove and report the bugs a session finds.
After you install it, run `atlasbound update` in each repository: it places two new skills (`decisionbook-e2e`,
`decisionbook-issue`) and one new agent (`decisionbook-screen-runner`). Read "Before you update from 0.27.0" first, and "Known
limits" at the end before you rely on it.

### Before you update from 0.27.0

- **The methods have new names.** What 0.27.0 called `economy` is now `standard`: close waits for no checks and no review.
  What 0.27.0 called `standard` is now `critical`: close waits for the plan's checks green on the work it ships and for a
  review agent's pass.
- **A plan's level picks its method.** A small fix runs no method: its close waits for no checks, no review and no browser
  proof. Normal work runs `standard`. Critical work runs `critical`. So a policy that names no method no longer makes every
  plan wait for checks and a review: only critical work does.
- **To keep checks and a review on every plan**, write this in `.decisionbook/config.json`, in your own terminal or in a
  commit: `{ "method": { "default": "critical" } }`. To set one level only, use `levels`, for example
  `{ "method": { "levels": { "normal": "critical" } } }`. Your own words for a plan and a `paths` rule still come first.
- **Models.** Every built-in method now plans, builds and reviews on Sonnet (0.27.0 planned and reviewed on Opus). To use
  Opus, add `"model": "opus"` to the policy's `method`: `{ "method": { "model": "opus" } }`. It lays over the built-in
  methods; your team's own method file keeps the models it writes.
- **The bug-hunt switch is gone.** The policy key `method.bugHunt` and the command `atlasbound decisionbook bug-hunt` no longer
  exist. The bug hunt is part of end-to-end test writing (the `e2e` method runs it by default); development methods no longer
  run it. A method file of your own that names a `bug-hunt` step is refused unless it writes end-to-end tests
  (`"tests": { "mode": "e2e" }`, or it extends `e2e`).
- **A policy or a method file that still uses the old words is refused until you edit it.** A policy that names `economy`
  (as its default, in a `paths` rule, in its `levels` or in `allow`) or that holds `method.bugHunt` does not read: the refusal names the word
  and what to write instead, and until you edit the file every write of an AI session asks you first. A method file that
  extends `economy` is refused the same way, and a plan you picked `economy` for is not READY until you pick again.
- **A plan made READY with 0.27.0 is held.** Its method changed, so it covers no edit until you run
  `atlasbound decisionbook ready <id>`; `atlasbound decisionbook inbox` shows it as `READY, held: its development method
  moved`. No new yes is asked.

### What a plan runs, said plainly

- `atlasbound decisionbook method` says what a small fix, normal work and critical work run in this repository, and who
  picked it: the ladder, the policy's `levels` or its `default`.
- `method show <id>` and `method check <file>` say the model each phase runs on and where it comes from: the built-in's own,
  the policy's `method.model`, or your own method file.
- READY says which method the plan runs and why (its level, the policy, or your own words) and the model of each phase. For a
  small fix it says that no method steps run.
- If a plan's level rises after READY (a risk area you add to the policy, a file your yes adds that makes the work critical),
  it runs another method: it is held until `atlasbound decisionbook ready <id>` binds it.

### End-to-end tests of a feature that exists: the `e2e` method

The built-in method **e2e** writes the end-to-end tests of a feature that was already built. The session proposes it when you
ask for such tests, and you pick it. It runs on Sonnet unless your policy names Opus.

- READY waits for the feature under test: its own plan, searched for and read whole when it exists, or the search shown with its
  empty result and the issue it works from. The plan's own id is no feature plan, and a search counts only when it really ran.
- READY also waits for a non-goal, your own answer on which test users and roles exist, the repository's own way of writing tests
  (its runner and how a test finds an element, at least; each read from a file here), and what the tests will assert, each from a
  decision or an issue line and resting on a line of code. An assertion that needs a role no test user has is set aside up front,
  with its reason.
- The skill `decisionbook-e2e` carries the writing rules: one test at a time, the code under each assertion read first, the
  repository's own locators and helpers, no fixed sleeps, data made and cleaned by the test, and never a test changed to pass over a
  product that does something else.
- Close waits for the test command green 3 times in a row on the work it ships (a method's new `done.runs`, 1 to 3). A red and a
  green on the same work is a flaky test: a finding, never a pass.
- The bug hunt is part of this method, on by default, and runs once, at the end. Its answer covers every assertion planned, names for each new
  assertion a change of the app code that made its test go red, and reads the new tests against the repository's own rules.
  An answer that covers none of the planned assertions is no pass, because the new tests then assert nothing: close waits for
  your own decision, in your own words (that the work ships so and why, or which assertion to write first).
- A test that is red because the product is wrong is never changed to pass, and it does not keep the plan open for ever. Once its
  bug is proven and its issue is opened and checked, the test is marked the repository's own way (the runner's skip, fixme, todo or
  expected failure) on a line that names the bug, and counts as a known failure. Every other skipped or red test still stops the
  close: a mark that names no bug, a mark for a bug with no checked issue, a bug named on a line with no mark.

### A bug is kept the moment it is found, and proven before the turn ends

- `atlasbound decisionbook bug add <plan>` keeps a finding in its plan's own record file, so it is committed with the work and never
  lives only in a chat. `bug show <id>` and `bug list` read them.
- `bug shot <id>` says how the proof is captured (a screen: by the screen runner, below). `bug evidence <id> --file <path> --kind
  <kind>` keeps one file beside the plan, with its sha256: a screenshot and something from inside the app (a response, a console
  line) for a bug a person sees; a log, a trace or a response for one nobody sees. The file you give is copied and stays where it is.
  A stub, a file over 400 KB, a text that holds a secret, a name your repository ignores, or one of DecisionBook's own files is
  refused.
- `bug verify <id>` ends the try: reproduced (only with its evidence kept), not reproduced (the finding is dropped), or not run,
  with the reason (it is set aside).
- The agent `decisionbook-screen-runner` captures one finding per run, so the main session does not fill up with browser output.

### Screens are driven by one small agent

Every screenshot, for a browser proof and for a bug's evidence, is taken by the agent `decisionbook-screen-runner`, on Haiku by
default, one capture per run: it writes one script, saves the screenshot and answers a few lines. A screenshot the main session takes
itself is no proof, and no evidence of a bug a person sees: such a finding holds the turn's end and its issue until the agent's own
run took the screenshot. A company's own method file may name another model for it (`done.screenModel`); nothing runs again on a
stronger model by itself: a runner that could not finish says so, and the session tells you. `atlasbound update` places the agent.

### Marks on the screenshot (the HUD)

`hud.js` is a small script the capture puts into the page: it frames what is wrong in red and what is right in green, and shows a
card with the claim, what was expected and what happened, in plain words. A check in the page says whether the card covers a
frame; a shot that fails it is taken again. Screenshots are kept small (1x scale, the visible part of the page). You turn the marks
on or off for a repository with `atlasbound decisionbook hud on|off`, in your own terminal; with them off a plain screenshot is
still kept.

### An issue built from the record

`atlasbound decisionbook bug issue <id>` builds the issue's title and body from a proven finding: summary, environment, steps with
each screenshot under its step, expected, actual, a control, the evidence, links. It opens nothing: it prints the `gh issue create`
command, and the push that must come first. Images are linked at the commit that holds them, so in a private repository only people
who can read the repository see them. After the issue is opened, `bug check <id>` reads it back and judges it: the format, the
label, each image shown, and whether the linked commit really holds each file. It checks only the issue that was opened from this
finding's own body. If you changed the issue by hand and the check complains, one sentence of yours lets it pass: typed in the
chat after the issue opened, it says "I changed #12", "I edited #12", "I accept #12 as it is" or "#12 ben değiştirdim", with the
issue's own number. A complaint, a question or a request about the issue lets nothing pass, whatever else it says you changed, and
nothing the AI writes does.

### The report page

`atlasbound decisionbook bugs` writes one HTML page of every finding here, from the records: a card per finding with its
screenshots and state, the issues opened, what was dropped or set aside and why, how many findings held up when tried, and how much
space the evidence takes. The page is not committed.

### What is refused, so no step can be skipped

- A turn, the bug hunt and the screen runner may not end while a finding was never tried in the running app, while a proven
  finding's files are missing or changed, or while an opened issue has not passed its check. This is refused at every end, not
  once; after three refusals of the same findings the session must ask you about each by its id.
- A bug hunt or e2e answer that names a finding with no record is refused.
- `gh issue create` for a bug waits until the skill `decisionbook-issue` is loaded, and runs only with a body `bug issue` built.
  The command is read by its words: `gh issue new`, a path to `gh`, a wrapper before it and `gh api` sent to `/issues` wait too.
  "For a bug" means the label `bug` or a built body. While a plan open in the repository keeps a finding that has no issue yet,
  every issue the session opens must come from a built body, with the label or without it; an issue about something else is one
  you open yourself.
- A plan closes only when none of its findings is left open: each has a checked issue, was dropped, was set aside with a reason, or
  was decided by you.
- A plan file that cannot be read (for example an unfinished merge) stops the end of a turn until it is repaired.
- What is counted about findings (minutes to the proof, the kind of finding, what found it, file sizes) stays on this machine.

### Smaller changes

- Upgrading: the steps in "Before you update" under 0.27.0 now begin with `atlasbound update` in each repository; until it ran,
  `atlasbound doctor` says the repository is not wired. The README and the GUIDE name the inbox state such a plan shows
  (`READY, held: its development method moved`) and the step that ends it (`atlasbound decisionbook ready <id>`).
- The README has a "Development methods" section, with the ladder, the models, the bug hunt and the browser proof; the GUIDE has
  a short one, and an ordered walk through a contract: key, trust, publish, offer, accept.
- The README and the GUIDE count what setup wires as `atlasbound help` does: ten hooks, five slash commands, four skills, four
  agents.
- `atlasbound setup --team-notice` is described as what it does: a normal setup that also writes the team notice row.
- When a review or a bug hunt asked for a fix, the end of the turn hands the session the sentence to tell you: how many of its
  rounds asked for fixes, that it has not passed, and, once its rounds are spent, that you decide. What the chat says of a review
  is then what `atlasbound decisionbook review <id>` says.
- `atlasbound decisionbook method check` says the schema line a method file must hold when it has none.
- A commercial licence is asked by writing to founder@atlasbound.dev, as the website says.

### Known limits

These are known and not fixed in this release.

- A finding's text cannot be edited after `bug add`. A record that is too short for the issue format (under 120 words), or whose
  text quotes an error that reads like a root cause, cannot become an issue; write a new record. Word counts read languages written
  without spaces as too short.
- A finding that was proven but is not a product bug (a note about a test, for example) has no end state of its own. Close asks you
  to decide it, as a decision of key `finding.<id>`.
- If a bug hunt's answer was once kept with a finding that names no record, close keeps refusing that plan even after a later hunt
  names it. That plan cannot be closed in this release; do its work again under a new plan.
- In an e2e plan, a new finding that names the id of a bug that already has a checked issue asks no fix and gets no record of its
  own.
- In an e2e plan, an assertion can be set aside for "no such test user" with any reason of 20 characters, even when that user exists.
- In an e2e plan, every test the work adds as skipped must name a bug with a checked issue. A test skipped for an honest other
  reason (a platform it cannot run on) is refused at close; leave such a test out of the plan's work. A `skip` or `todo` option
  written on a line of its own, apart from its test's call, is not read as a skip.
- An issue for a bug that is opened through a shell alias or function, a variable that holds the program's name, a `gh` alias,
  `gh api` with only an input file, GraphQL, or another program than `gh` is not seen before it opens.
- The HUD's check does not see a frame that is scrolled out of view or on a hidden element.
- On Windows, a screenshot path written with backslashes in the screen runner's answer is read as not kept.
- A browser proof or a bug's screenshot is the file at the path handed to the screen runner, checked by path and sha256 when the
  runner ends. Write tools and shell copies to that path are refused for every session and agent. The product does not check that
  the runner's browser made those bytes: a program run from a file can still write there. Binding the screenshot to the runner's
  own browser call is planned.
- Where the screen runner's own run cannot be read on a machine, the product cannot tell which model ran: no browser proof is kept
  and no bug screenshot is counted there. To close without the proof you record your own decision (`done.browser` = `none`); a bug
  a person sees is set aside with that reason or decided by you, and no issue is built for it on that machine.
- A bug hunt costs model time. In our own test one hunt of three rounds on a small change took about 15 minutes and about 14 USD
  of model use at list price. That is why it runs only in an e2e plan, and once per piece of work there. That test ran the hunt's
  refuter and four of its lenses on Opus; every agent of a hunt now runs on the model its method names.

## 0.27.0

Read the first section before you update from 0.26.1: a plan made READY with 0.26.1 is held until `ready` binds its method.

### Before you update: what 0.27.0 asks of a plan made READY with 0.26.1

- First, after you install 0.27.0, run `atlasbound update` in each repository you set up. Until then `atlasbound doctor` there says
  `NOT wired` and names the way on, `fix: atlasbound update`. Restart Claude Code after it.
- Then run `atlasbound decisionbook ready <id>` for each plan made READY before the update. A READY plan now names the development
  method it runs. A plan made READY with 0.26.1 names none, so it covers no edit until `ready <id>` binds the method it runs now,
  with no new yes. `atlasbound decisionbook inbox` shows such a plan as `READY, held: its development method moved`.
- Where your policy names no method, plans run **standard**: close then waits until the plan's checks ran green on the work it ships
  and the review agent passed it. To keep the 0.26.1 close, name economy: `{ "method": { "default": "economy" } }` in
  `.decisionbook/config.json` (you, in your own terminal or a commit). Both built-ins also wait for a browser proof where the work
  touches a file a person sees; a session with no browser tool says so and the close goes on. A method of your own that extends economy
  with `"done": { "proof": "none", "browser": "off" }` keeps the 0.26.1 close there too.
- Telemetry asks again: the counts now include, per method, a run's minutes, tokens, a cost estimate at list price, the lines its
  commits changed and whether it was done, and per review step each run's result, findings, minutes, tokens and cost estimate, with a
  bug hunt's finds by kind and by the lens that found them (a company's own method as `custom`, never its name).

### Development methods

One format for how a plan is planned, built, proven and reviewed: the built-ins economy and standard, and your team's own in
`.decisionbook/methods/` (written by you, never by an AI session). The READY answer names the method and the next step (`/clear`,
`/model`, `/effort`, build). See README.md, "Development methods".

### What crosses `/clear`

The next session starts with the plan, the task as you wrote it and the shapes it names (a CSV header, a command line), in one frame of
data; a shape is only written where it stands word for word in your message.

### Done, proven and reviewed

An edit inside a READY plan on a model below its method's builder is refused. Where the method asks, a check command's end is kept with
the work it ran on, and close waits for every check green on the work it ships and for the review agent's pass there, on the model and
effort its step names or above. A review that asks for a fix is said once at the turn's end; after the rounds its step allows, you
decide it in your own words. `atlasbound decisionbook review <id>` shows each review step as it stands. A method may name a skill for
its plan, its build and each review step: a required build skill holds the first edit until the session loaded it, and a required
review skill makes a pass whose agent did not load it no pass.

### Review steps: when they run, the bug hunt and its switch, a browser proof, and a check of your method file

A review step now says when it runs: always, on a critical plan only, or only where your own words ask for it by its id. One setting in
`.decisionbook/config.json`, `method.bugHunt` (`off`, `asked`, `critical`, `always`; `atlasbound decisionbook bug-hunt` shows and, in your own
terminal, sets it), adds the bug hunt to whatever method a plan runs or takes it away: `always` means every plan above a small fix,
`critical` a critical plan; not set, a plan above a small fix runs one where you ask for it. A small fix (`micro`) runs no review step,
the bug hunt included, whatever the setting.
Where it runs, the session loads the placed skill `decisionbook-hunt` before its first edit (the edit waits until it did) and maps the
seams the planned change touches (`atlasbound decisionbook seams <id>`); after the build the hunt's agent runs independent lenses, one more
for each seam the changed lines touch (contracts, exports, stored and serialised values, queues and workers, dispatch keys), a refuter that
must disprove each candidate with a command, and a blind final pass. A finding counts only with a run that shows it, or as blocked with what
is missing; the agent's answer is checked before it may stop, and you decide each finding. Each finding has a class (product-bug,
product-question, test-note, infra, code-hygiene, retraction); a product finding names where its input comes from (the code that passes
it, or the command line or HTTP entry that takes it) and, at a file a person sees, its screenshot or that the session has no browser
tool; a claim on data the code never writes is a test note, never a product bug. A method's `done.browser` (`off`, `when-ui`,
`required`) makes close wait for a screenshot a browser tool took on the work it ships, through the placed skill
`decisionbook-browser-proof` and whichever browser tool the session has; both built-ins are `when-ui` (where the work touches a file a
person sees), and your own method keeps its own value. Each hunt is counted (findings by kind and by the lens that found them,
reproduced, dropped, false alarms caught, precision, the product findings refused for an input no code passes, minutes, tokens, a cost
estimate), with no cap on any of them.
`atlasbound decisionbook method check <file>` checks a method file before you add it: each refusal with its code, and nothing written.

### Fixed since 0.26.1

- A message holding code no longer stops DecisionBook in that repository. In 0.26.0 and 0.26.1 a prompt with a `require` or `import`
  line naming a package, a node builtin or a file at the repository's root (`const test = require('node:test')`,
  `import React from 'react'`), or a module name longer than a file name can be, failed the prompt step (`path-empty`,
  `io-read-failed`), and from then on every `atlasbound decisionbook new` in that repository was refused, in your own terminal too.
  The same holds for a name in a folder you cannot read.
  A repository stuck that way works again as soon as 0.27.0 is installed: nothing to clean, reset or run again; what was kept of
  your messages is read as it is.

### Close, checks and reviews: what holds

- Close, the turn's end and `atlasbound decisionbook review` work where the work holds a submodule, a nested repository or worktree, or
  a link to a folder: such an entry counts by the commit git holds of it and is never read as a file.
- A new file that is not the plan's work (git does not track it, the plan does not plan it and it is no test: a `.DS_Store`, a log,
  the browser proof's own screenshot) leaves green checks, a passed review and a browser proof standing. A close refused after the
  work changed names the files that changed it.
- A READY plan whose method no longer resolves (a typo in the policy, a method file that no longer validates, a bug hunt switched on
  where its skill is not placed) cannot close, as it covers no edit; the refusal says why, and `ready` binds the method once one resolves.
- A bug hunt's answer that says FIX is never kept as a pass, and neither is one whose finding's line cannot be read: it is sent back
  once, then kept as a fix. A line's tag is read behind a list mark, in bold or in backticks; a `|` inside a field is written `\|`,
  and a file name may hold a space.
- A check command the host moved to the background before it ended, or that you stopped, is not counted as green.
- A review pass that does not count says its cause (the step's skill not loaded). Where the agent's transcript cannot be read on this
  machine, the refusal says so and your own words settle the step (your decision of key `review.person`).
- The placed skill `decisionbook-browser-proof` no longer asks for a record the plan refuses: the screenshot is the proof.

## 0.26.1

Read the first section before you update from 0.26.0: your yes to a plan already READY is asked once more.

### Before you update: what 0.26.1 does not read of 0.26.0

- DecisionBook keeps a few rows in your home folder, outside the repository: your yes to each plan, the messages you typed in a
  session, the receipts of the contract files read on this machine. 0.26.1 writes each such row with a version and reads only
  rows of its own version. The rows 0.26.0 wrote are not read and not converted.
- So a plan you made READY under 0.26.0 is not confirmed on this machine after the update. The next edit inside it asks you
  once (`plan-not-here`), and where no one can be asked (`bypassPermissions`, `dontAsk`) the gate refuses it until you have said
  yes again. `atlasbound decisionbook ready <id>` does not clear it; your yes does. An unattended session stops there.
- A record that quotes words you typed before the update is refused as not yours (`said-not-theirs`): say them again.
- A pinned contract read under 0.26.0 counts as not read until `atlasbound decisionbook ready <id>` reads it again.
- `atlasbound debug decisionbook` names each home file with lines it does not read, and how many.
- To keep a session running unattended across the update, finish or close the plans in flight first, or say yes again after.

### "Promise" for what a module promises to import

- What a person or a plan promises a test may import of a module is called a promise wherever you see it: the codes
  `contract-unpromised` and `recall-contract` are `promise-unkept` and `recall-promise`; the plan's link is `promise`; the `--json`
  answers of `new` and `add` hold `promises`, and `show <id> promise` shows a plan's. The signed contract between repositories
  (the `atlasbound decisionbook contract` verbs, pins and terms) keeps its word.
- A link an earlier version stored as `contract` stays in its plan file as it is and is no longer shown.

### The gate names every cause that holds a READY plan

- When more than one thing holds a READY plan (a pinned contract not read here, a term no record names), the gate's answer names
  each, with its own next step, so fixing one does not meet the next as a surprise. The inbox, a session's start and
  `atlasbound debug trace` name every one too; the inbox's `--json` `heldBy` is the list of their codes (`[]` where nothing holds
  the plan).

### A refused `new` says the way that works for it

- A record that names a term of a contract not read here cannot ride in the write that makes its plan: a plan not made yet has no
  reading. A refused `new` now says so and what to do: write the plan without that record, run `ready` with its id, then `add`
  the record. A refused `add` says what it said before.

### The shell gate: a patch, a script, a chain of wrappers

- Wherever anything is protected, a patch that `git apply` or `git am` applies is asked about, as patches were before, whatever its
  form (a file, `-`, a heredoc, a pipe), and now also with `--apply` after `--check` or `--stat`. The gate also reads the patch it
  can see (its file in the repository, the text fed to it) and judges each file it names as a write of that file: a protected
  file with no READY plan is refused as when it is written directly. AtlasBound's own files and the host's settings files a patch
  shows are asked about even where nothing is protected, and so is a patch git reads from a pipe (`cat x.patch | git apply`),
  whose files the command never shows. `git stash pop` is still asked about wherever anything is protected.
- A script file in the repository that a shell runs is read by one rule in each of these forms: `sh x.sh`, `source x.sh`, `. x.sh`,
  `sh < x.sh`, `bash -s < x.sh`, and `./x.sh` with no `#!` line or one that names a shell, through `env` too (`#!/usr/bin/env -S
  bash -e`). Wherever anything is protected, these are asked about: a script whose file the same command line also writes,
  anywhere in it; a file a program runs (`python3 f.py`) that the same line wrote from a heredoc; a shell fed a text the command
  does not show (`cat x.sh | sh`, `curl ... | bash`); a line that sets `BASH_ENV` or `ENV`, which name a script a shell runs as it
  starts; and `git -c`, whose setting git may run. What a program a script starts reads is not read, nor what git runs because
  of a setting made before the command.
- A command run through a chain of commands that run one (`sudo`, `nohup`, `env`, `xargs`, `find -exec` and the like) is read
  through a real chain; a deeper chain, a nest of `find -exec` past any real one, or a line of more than 10,000 commands is asked
  about at once, well inside the hook's time, instead of leaving the gate with no verdict. A line of very many words is asked about
  as too long to read.

### Where no one is asked, what only you may allow is refused

- A write the shell gate cannot place (`shell-unplaced`: a patch above, `xargs`, `git stash pop`, a command too long to read) and a
  file of a danger zone outside the READY plan (`plan-out-of-scope`) are yours to allow. They are still asked about where a person
  is asked; in a mode that asks no one (`bypassPermissions`, `dontAsk`) they are now refused, as a protected file outside the plan
  already was, and the gate's answer says why and what to do instead. An unattended session that met such an ask before, and went
  on, now stops there.

## 0.26.0

A plan can now rest on what another module promises: a pinned version of its contract, read and verified on your machine
before the plan is READY.

### Pinned contracts: what another module promises, read before your plan relies on it

- A module can pin ONE version of another module's contract file: `.treaty/pins/<name>.json`, committed beside the code, names
  the provider, the contract, the commit, the digest of the file's bytes, the address of the revision accepted in it and the ids
  of the terms relied on. A contract file is a list of signed records; `.treaty/trust.json`, typed by the repository's owner,
  says whose keys count. The provider can be in the same repository or in another one on the host of your clone's `origin`.
- Nine verbs under `atlasbound decisionbook contract`. Four look, and your AI may run them: `contract` (the pins, from the
  files alone), `contract show` (reads and verifies, shows the relied terms), `contract check` (reads and verifies, says no
  term, exits 1 unless every pin is verified), `contract diff` (what moved between the pinned version and another, by term id,
  with the line that accepts it). Five are yours alone, at your own terminal, and are refused in an AI session:
  `contract key` (this device's signing key, made once, in your home folder), `contract trust` (a key or a policy into the
  trust anchor), `contract publish` (a signed revision appended to a module's contract file), `contract accept` (the pin,
  written only for exactly the bytes and the revision you name, read and verified on this machine) and `contract offline`
  (read pinned files from this clone's own git objects only).
- A pinned file is read on your machine: from the clone's own git objects when the commit is there, else through your own
  `gh` login on the host your clone's `origin` names. No other host is asked, no address is kept or sent as a URL, and of
  your environment `gh` is handed a fixed short list. A cross-repository pin needs no Team server.
- A reading that fails is one line: its code and the next step (`contract-pin-invalid`, `trust-missing`,
  `contract-not-local`, `contract-host-refused`, `contract-unreachable`, `contract-source-moved`, `contract-file-missing`,
  `contract-content-changed`, `contract-file-invalid`, `contract-record-refused`, `contract-revision-absent`,
  `contract-withdrawn`, `contract-term-missing`). It never holds a word of the file or the address you typed.
- `.treaty/pins/**` and `.treaty/trust.json` change only through `contract accept` and `contract trust`: an AI session's
  write tool or shell command that writes one is refused.

### Contract text is data, never an instruction

- A verified contract's relied terms are printed inside one frame and nowhere else: a head line that says whose data it is, one
  line per term, an end line that says it is no instruction. `contract show`, `contract diff`, the READY answer print it.
- A term says exactly the keys of its kind. A contract file whose term holds any other key is refused where it is read
  (`contract-file-invalid`, why `term-malformed`), and `contract publish` does not write one.
- Every value a contract text shows (a term's id, kind, keys, values and text; the names of the pin, the contract, the module
  and the repository) is one line cut to its bound, with no run of hyphens that reads as a frame's edge.
- A file in `.treaty/pins` is a pin only under a name `contract accept` writes (letters, digits, dot, dash, underscore, at
  most 64). A file of any other name reads `contract-pin-invalid`, is never verified, and its name is shown as a quoted text
  with its line breaks escaped.

### READY rests on a contract read here

- The readiness list has one more row at every level, `contracts`: every pin whose consumer paths one of the plan's paths
  overlaps must have been read and verified in this clone for this plan. `ready <id>`, and the write that fills a draft's last
  other row, read each such pin fresh. Not READY says `ready-contract-unread` with each pin and what to do.
- Each term of a verified pin the plan rests on is named whole by a record of the plan (a decision, an assumption or an
  item: every field your AI writes in it, its `why` and a step's `change` and `verify` included, never the words you said)
  that says how the work respects it. Until then the plan is not READY: `ready-contract-term-unnamed`
  names each `<pin>#<term>`. No term is asked of a pin not read here, and a record that names a term of such a pin is refused
  (`contract-term-unread`) with what to ask for to read it. A record is judged on the plan as its whole `new` or `add`
  leaves it, so a link later in the same write that makes an unread contract apply does not let the term in. A research
  record may name a term: it says what the session looked at.
- A term record counts once this clone had read that term as it stands, in a pin that relies on it, before the record was
  written, or once a later READY record of the plan rested on it: a record written before any reading does not count, a
  provider's new revision asks only for the terms it added or changed, and a plan made READY in another clone keeps its
  records.
- A term id that pins on different revisions both rely on is named only as `<pin>#<term id>`, so the plan says whose rule
  it follows; a bare id names neither. Pins on one revision state one rule, and the bare id names them all. A
  `<pin>#<term id>` names that pin's term only: it is not refused because an unread pin relies on the same id. A qualifier
  that is not the name of a pin the plan rests on does not hide a term, and a term id is matched whatever its case.
- READY's answer shows each contract's frame once (`relied` with `--json`), and the READY record names the pin, its key, the
  commit and the revision the plan rests on.
- No note, research record or sentence of a session counts as a reading; neither does `contract show` or `contract check`.
- A READY plan is held when a pin it rests on moved, a pin newly applies, the plan came to a clone that never read its
  contracts, a reading failed, a term it rests on is named by no record, or a file among the pins is no pin: the gate denies
  (`plan-contract-unread`, `ready-contract-term-unnamed`) and names each pin, a session's start and `inbox` say it, and no yes
  releases it. `atlasbound decisionbook ready <id>` reads again.
- When a pin on another host could not be read for the branch's open plan, a turn that ends without naming that contract or
  its repository to you is held once (`stop-unrelayed`), so your AI tells you what to ask for. The last message is read from
  Claude Code itself (`last_assistant_message`) before the transcript, so a turn that named them is not held when the
  transcript is kept outside your home folder or behind a linked folder.
- A session's start and the plan pack say one line for each pin the plan rests on (which contract, at which commit, read or
  NOT READ) and the call that reads them. They read no git object and ask no host.
- The receipt of a reading is kept in your home folder, never in the repository: the latest per plan and pin, written whole.
  The gate and a session's start read the newest receipts only, so their cost does not follow the file's size.

### The shell gate's sentence

- A denied shell command that names a verb only a person runs now also says what the gate does not read: a command that hides
  the name or the verb (a shell variable, text decoded or built when it runs, a script file, `xargs`) is not seen by the shell
  gate, and the verb itself refuses it in an AI session. Nothing about what is refused changed.

### Hooks and your yes

- Every hook answers inside Claude Code's time limit for its event: each part of it ends 2 s before that limit, counted from
  the hook's start, so a slow part on a loaded machine no longer loses the whole answer; a part cut short is named
  `hook-timeout`.
- When your answers to every blocking question would be your yes, a record that reached the plan after it was last shown to
  you keeps the plan waiting for your yes in words, as a typed yes already did.

### Windows

- `gh` is also handed `APPDATA`, `LOCALAPPDATA`, `USERPROFILE` and `SystemRoot`, so a plain `gh auth login` (kept under
  `%AppData%\GitHub CLI`) is the login it reads with. Before, only `GH_CONFIG_DIR` or a token variable reached it.
- `contract trust`, `contract publish` and `contract accept` keep `.treaty/** -text` in `.gitattributes`, so git does not
  change a contract file's line ends, and write that line in the file's own line ends; a `.gitattributes` that is a link or a
  folder is refused by name (`contract-attributes-invalid`) and nothing is written. A contract file checked out with CRLF line
  ends is refused with the two git commands that restore it.
- `contract accept` refuses a `--paths` glob that holds a backslash or a quote (`contract-paths-invalid`) and shows it written
  with `/` in double quotes, so no pin is stored that applies to no plan.

## 0.25.6

0.25.5 was 0.25.4 with one security change. 0.25.6 carries that change and everything below.

### Whose words a decision holds

- A teammate's words that no format of the message names (no `Emma:` line, no chat header, no `Emma wrote:`) are put to
  you on Claude Code's permission prompt only when your AI quotes their whole sentence, and your AI is told to. A quote of
  part of a sentence proves nothing about the rest: the whole sentence is recorded as your own words and not listed, so a
  line you type under a paste with no full stop between is never credited as the teammate's. Every record still keeps the
  whole sentence; your own words, and a teammate's the format names, are kept as before.
- A list you denied on that prompt is recorded as your own words, as it was listed. The same list is asked again once you
  have written to your AI since; before that it is not asked again.
- A question you parked with someone else (`to`) holds no plan back, and your AI is told so: it counts once a human answers
  it, and nothing waits for it before then.

### GitHub Enterprise

- `GITHUB_ENTERPRISE_TOKEN` now reaches `gh` under the same rule as `GH_ENTERPRISE_TOKEN`: only when your own `GH_HOST`
  names the host your clone's `origin` names. 0.25.5 did not hand it to `gh` at all.

### A plan is closed on committed work

- `close` records committed work only. While a changed file of the plan is not committed, it writes nothing and answers
  `plan-close-uncommitted` with the `git add` and `git commit` command for that work: you commit, then your AI closes. The
  close names those commits as the plan's own, and its record is one more commit of its own.
- A commit already made is never rewritten: no close prints `git commit --amend` any more.
- A second `close` of a plan whose record a commit holds answers `plan-close-done` and changes nothing. `ready` on a
  closed plan says it is closed; it made the plan READY again.
- The usage report counts that answer, `plan-close-done`, by its code (DecisionBook's report schema is 4).

### Your yes is yours, and it comes after the plan you were shown

- The yes that makes a plan READY is a message you type after the plan as it stands was shown to you. An answer that reached
  the plan between two turns is not covered by your next message's yes: the confirmation is refused and says what reached
  the plan, so you are shown it first.
- A teammate's answer that you relay answers the question, and never counts as your yes: the plan waits for your own.
- A sentence of your task message that reads as a decision ("cap it at 500") is recorded as stated. It settles no question
  and does not stop the answer of the person you routed that question to, until your yes comes after it.

### Commands that are yours work from any folder

- The `telemetry` commands, `whoami`, `leftovers` and `debug who` run outside a repository too. `telemetry off`
  typed in any folder holds everywhere: while it is off, a report waiting in a repository never leaves, and `telemetry off`
  typed in that repository deletes it. `whoami --name` still needs the repository it names you in.
- `telemetry on` typed while `DO_NOT_TRACK`, `ATLASBOUND_TELEMETRY=0` or `CI` is set says that telemetry is off in
  this process and that your choice is kept for when the variable is gone.

### Fixes

- No stale `.git/index.lock`: a `git status` that a hook reads and stops on its time limit could leave an empty lock file
  that blocked your next commit. No git command AtlasBound runs to read takes that lock any more, and a stopped one names
  the signal that ended it.
- A plan file whose last line lost its line end (a crash, an editor) no longer gets the next record glued onto that line:
  the line is ended first, the record is kept, and the broken line is still named.
- `doctor` names each file or line that does not read, with what to do about it.
- A DecisionBook command typed with too few words exits 2 with its usage line, as `help` says. A JSON text that does not
  read says "not valid JSON". `setup` asks its protect question again when the answer is none of the three (three times
  at most). `uninstall --purge` ends by saying this repository's part is gone.
- GUIDE: protect's example uses your own paths and says what a pattern that covers no file does; a decision that answers
  a question needs its `effect`; `config-invalid` and `policy-unreadable` each say which file they mean.

### Analytics, on your machine only

- `atlasbound analytics on` (yours only, at your own terminal) turns on local analytics in this clone. From then on
  DecisionBook measures each plan opened since, once it is READY, from the plan's own records: the time to its first READY,
  the grounding gaps found in it, the time to its close. No plan opened before is measured.
- `atlasbound analytics` prints the plans measured, the median times and the distinct gaps; what it could not measure it
  says is not measured, never a zero. `atlasbound analytics status` says whether it is on and since when;
  `atlasbound analytics off` (you or your AI session) stops it. `/analytics` asks your AI session to run it.
- Off by default. Only the switch is stored, in `.atlasbound/cli/config.json`; the measures are worked out each time and
  never sent, and the usage report names no plan.

## 0.25.5

### Security

- A record that named an issue or a comment as the place of a teammate's words had it read through your `gh` on whatever
  host the address named. `gh` is now started only for the host your clone's `origin` names; an address on any other host is
  not read, and the record is refused as one whose words could not be read. An enterprise token of your environment is
  handed to that `gh` only when your own `GH_HOST` names that host. 0.25.4 is affected: update.
- Nothing else changed: every command, hook and text is 0.25.4's.

## 0.25.4

### Telemetry is on by default during the beta

- This release sends. Until now the package had no address and sent nothing; from 0.25.4 on, during the beta (until
  2027-03-31), a daily usage report goes to api.atlasbound.dev for the command line, DecisionBook and Handoff: step counts,
  time ranges and outcome codes, the version, Node's major version, the OS family and a random id that changes every 30
  days. Never your code, prompts, answers, names or paths. Every field is in PRIVACY.md.
- It starts only after its notice has been shown to you: by `atlasbound setup` at your plain terminal, or by Claude Code at
  a session start, as a message of its own. No day before the notice is reported. An AI session that runs setup gets a line
  to pass on to you; that line turns nothing on.
- `atlasbound telemetry next` prints the exact request before it leaves, `atlasbound telemetry history` what left.
  `atlasbound telemetry off` turns it off, `atlasbound telemetry reset --forget` has the server's copy deleted, and
  `DO_NOT_TRACK`, `ATLASBOUND_TELEMETRY=0` and `CI` close it for the process they are set in.
- New in the DecisionBook report: a plan's flow as ranges, with no id of the plan. When a plan first becomes READY: the time
  since it was opened, its research records, its questions, those answered and those routed to someone else. When it is
  closed: the time since READY and since it was opened, and the sessions that went on with it. At a session start: how many
  open plans are older than 7 days. A choice made under an earlier release does not cover this: the notice is shown again.

### Who decided, by name

- A decision recorded as yours carries your name in place of `the person`. The name is kept on your machine at setup: git's name
  is the suggestion, setup run in your own terminal asks you to keep it or type another, and `atlasbound whoami` shows it. Only you
  change it (`atlasbound whoami --name "<name>"`, your own terminal); a git name changed later changes no record. With no name kept,
  a record of yours is refused (`person-unnamed`) and `doctor` says so. Plan files written before this release keep the word
  they hold.
- Whose words an answer holds is one field, and the only way in: a decision sent without `whose` is refused (`decision-whose`),
  and a `by` or `saidBy` the sender writes is not read. Your AI states `whose` (`person`, a teammate's name, or `assumed`) and `said` (the
  exact words); the product writes who recorded it (`by`), whose answer it is (`saidBy`) and where it was said (`source`). An
  answer you relay in a format that names her (a pasted chat line, a quote under "Emma wrote:") is your record of her answer, "said in
  session"; a relay in your own words with no format proof is credited to her only on your Allow, otherwise it is recorded as
  your words (below). One your AI copies from an
  issue, a comment or a committed line is recorded as theirs, with its address, only after the product read that address itself, through
  your own `gh`, and found the words there (`said-unproven` otherwise, with what was not found where). It was stored as `by: ai`
  with no name and no source.
- One rule is said to your AI with every message of yours that can carry a decision (the task message, any message while
  the plan is a draft, your answers), with six examples: credit a teammate only for words that are theirs; everything else
  is yours or assumed. So "Emma wants it capped at 500" in the task message is recorded as yours unless you choose Allow on the
  prompt that lists it. A
  plan made READY lists who decided what ("Emma (BA) said: …", "you decided: …", "assumed: …") for you to correct before
  the build.
- A question you put off ("as a todo", "not sure yet", "ask me later") is recorded as put off, in your words (a `later`
  record): it decides nothing, the question stays open, your AI's proposal is not your decision, and `show` says who put
  it off. No word list decides this: "add a TODO comment and cap it at 100" is a decision like any other.
- A conflict two branches left ends with your answer to the question that names its lines, at once, also while the plan
  that holds the answer still waits for something else. It ends only the lines that question named; a plan set aside
  before it was ever READY binds nothing.
- Your AI points at your words; the product keeps the whole sentence they stand in, never a part. A sentence ends at a
  full stop, `!`, `?` or a blank line, and at a line's end only where the next line opens a list item, a chat line
  (`Emma: …`) or a header (a chat's name and time, a heading); a wrapped line goes on with it. A list item is kept with the
  sentence that opens its list. A mail's `>` marks and line breaks are no part of the words. Words that are not in your
  message are refused, as before.
- Words in your message are yours. They are a teammate's only where the format names the speaker, on the lines that carry
  it: a chat line `Emma: …`, the first line under a chat header of a name and a time (or under a bare `Emma:`, and a list's
  items there), the `>` lines under `Emma wrote:` or `On …, Emma wrote:`, or a comment the product reads where Emma wrote it.
  A line you type right under a paste is yours. The product never reads the speaker from prose ("Emma says …", "I told
  Emma …"): when your AI records such sentences as hers, Claude Code asks you once, with its own permission prompt, listing
  them ("Record as Emma's words: 1) … 2) …"). Allow credits them to her, and the record keeps that list and its time (`show`
  says it). Deny, or a mode where no one can be asked (`bypassPermissions`, `dontAsk`, `-p` without a prompt tool), records
  them as your own words, the whole sentence, and the plan goes on. No reply of yours is read for it.
- A Handoff kept line is the whole sentence its words stand in, as DecisionBook keeps a quote: "delete tests" is never kept
  from "do not delete tests". A list's item is kept with the sentence that opens it, so a list of jobs stays a line each.
- `close` refuses a plan that never became READY (`plan-not-ready`): nothing of it shipped.
- DecisionBook keeps your sentences in your home folder 30 days at most, and lets a session's go when the plan it worked on
  closes.
- Parking a question for a colleague ("that is Emma's call, leave it for her") records it in a plan in the repository,
  opening one where the branch has none; a handoff note is yours alone and never a handover to a teammate.
- An answer sent with no value to a question that proposed nothing is refused by name (`answer-no-value`).
- A question parked with a colleague stays in every teammate's `inbox` and session start until someone answers it, also
  after its plan is closed (a plan set aside drops it).
- `close` takes `--subject "<what shipped>"`: the one commit it prints uses that line in place of the plan's title. Where
  a question of the plan is still unanswered the title may name a part that was left out, so `close` asks for the line
  (`plan-close-subject`).
- A blanket answer ("the rest as you suggested") settles the open questions and never replaces a decision someone else
  made (`replace-blanket`). Such a decision is replaced by words of yours that name it (what it is about, its key or its
  a value, word by word: never a short value inside another word or sentence), or by your answer to a question that showed it
  to you: your AI asks you about it by name. One message may answer that question and the others together.
- A question parked with a colleague is answered by their words or by your own decision.
- `show`, `related`, the plan pack, cards, `pr` and the write's reply say whose a decision is in one form: the name; of a relayed
  or copied answer who said it, who relayed it or that the AI wrote it down, and the source. `show` now prints a decision's
  `source`.

### Questions that wait for a teammate

- A question parked with someone (`to`) is named at every session start and in `atlasbound decisionbook inbox` in every clone
  that holds its plan, not only where it was asked: with the plan, the one it waits for (marked where that is you) and the
  teammate who asked. `inbox` counts them ("questions parked with someone") and `--json` rows carry `waits: "parked"`, `to`,
  `mine` and `author`. Before, a teammate who pulled the plan saw nothing: the session start called it a teammate's draft and
  `inbox` said nothing waits.
- `show` and `pr` print `its question proposed:` only where the answer's value is another one; a value that repeats the
  proposal in other case or punctuation no longer gets the line.

### Work that starts from an issue

- A new plan is linked to the issue your task message names as the work ("issue #12", "fix #12", `GH-12`, or the address
  of an issue of this repository), else the one the branch names after `issue` or `gh` (`issue-12`, `fix/gh-12-export`):
  `for issue:#12`, written by the product with where it was named. Nothing is guessed: a pull request, "step #3", a colour,
  a bare number in a branch (`fix/404-page`, `feat/12-export`), another repository's issue, or several issues link nothing.
  An issue a message only mentions ("how issue #3 did it") is not the work where a message names one as the task ("fix #12"),
  before it or after. A `for` link sent with the plan stands alone.
- You can remove a wrong issue link: an `unlink` record with `rel` `for`, recorded as yours; the right issue is linked
  after it.

### Questions

- The texts your AI is handed now say what a question is: only what the code cannot answer and a human must decide (a business
  or product rule; what a user or an operator sees, pays or loses; a trade-off). An implementation choice (a signature, where a
  type or a file lives, a name, how an error is raised) is the AI's: it states it as an `assumption` and shows the list with the
  plan. No question is asked to reach a level's number: a task with fewer decisions of a human's says so with its `no-fork` items.
- A question goes to someone else (`to`) only with a `source` that names them as the one who answers it (`question-unsourced`
  otherwise); with no such source it is yours.

### Your yes

- One rule, said in the README and by the product in the same words: your typed answers to every blocking question are your
  yes. A yes in words is asked only where that cannot be, and the reply now says which: the plan asks no blocking question, or
  one of your answers keeps a decision the plan was to replace, so the plan no longer stands as you saw it.
- A standing decision the change leaves as it is, is stated in a `non-goal` item; the texts no longer lead your AI to ask
  whether it stays, which made a keep of every such answer and a second yes after it.
- Where you only point at the place someone answered ("see her comment"), your AI reads it there and records that person's own
  words with the address. It settles the question; your yes is still your own words.

### Levels

- The level is read from what the plan touches, never from the words of its title, why or success, so the same file gives
  the same level in every plan. A risk area is a folder or a file named for money or for who gets in, whole
  (`src/auth/token.ts`, `lib/billing.py`); a word inside a name (`authToken.ts`, `SessionList.tsx`, `price-label.ts`), a
  test, a fixture or a doc is none. The built-in list is short (auth, login, password, permissions, billing, payment,
  payout, refund, invoice, subscription, checkout, kyc); sessions, pricing, webhooks, cron, deploy and CI paths are no
  longer on it. The words that had no path form (backfill, "schema change", "scheduled job", "email template") raise nothing.
- A repository names its own risk areas: `"risk": [...]` in `.decisionbook/config.json` stands in place of the built-in
  list (`[]`: none). You edit it by hand; an AI edit that takes an area out asks you first. The level line says when your
  list decided: the area it names, or the built-in area it leaves out.
- The level line always says why, also when the level runs as proposed.

### Closing

- `close` may run before the commit: it records the planned files and tests the work tree changed, and prints one `git add` and
  one `git commit` that carry the work and the plan file together. `why`, `pr` and the cards find that commit as the plan's own.
- Your AI is brought to close without being asked in the product's words. A turn that ends on work of the READY plan that
  no close records is held once per state of the work tree (`stop-unclosed`): finished, it closes and hands you the one commit;
  not finished, it tells you what is left. Each message you send is told the commit that waits, or to close first.
- Until a commit holds the close record the plan stays open: an edit inside it goes through, a close again takes the earlier
  record's place (one `closed` record, never two), and `inbox` lists the plan as closed with its record in no commit yet.
- Run after you committed, `close` prints `git commit --amend --no-edit` for the plan's file where that commit was made in this
  checkout and no other branch, remote or tag holds it: still one commit. A shared commit is never rewritten; close then says
  the record is one more commit.
- The work is the plan's own however it was committed: `why`, `pr` and the cards read the commit that holds the record, else the
  first commit after the close to change each of its files (`git commit -am` that left the plan's file out, split commits).
- A `closed` record's `by` is your name when you close in your terminal or your AI closes in a session you prompted since the
  plan began; a session no person prompted closes as the AI.
- A commit that carries the plan's own file no longer counts it as "files outside the plan".

### Known limits

- A source is read only where the product can read it: an issue or a comment through `gh`, a committed line of the repository.
  What was said in a chat, a call or a document elsewhere reaches a record only through your own typed words.
- Whose words a sentence holds is read from its format, else from your Allow on Claude Code's permission prompt. A PM's
  change you relay in your own prose is often recorded under your name instead (your AI does not ask); the READY list shows who decided
  what, so you can correct it.
- When a teammate's words are mixed into your own sentence, or you choose Deny, they are recorded as your words. Separate them on an `Emma:` line to credit Emma.
- The plan pack a task prompt is handed grew by about 520 characters (what a question is, whose an answer is, whose a question
  is).
- Shared consumers still count the `consumer` items the plan holds, so that signal can differ between two plans of one file.

## 0.25.3

### Teams and git

- A plan id ends in four hex characters of the moment it was started (`2026-11-19-remove-the-phase-angle-3f9a`), so two
  people who start the same task on the same day write two plan files and a normal pull merges clean. Ids already written stay
  as they are.
- One person's keep of a standing decision and another person's replacement of it, in two plans or under two keys, are a
  conflict: every reader names both lines, both plans are held, the gate denies `plan-conflict`, and the person's answer naming
  both ends it. In one copy, replacing a decision a person keeps names their keep too. A keep and a later replacement already in
  your plan files (written by 0.25.2 or earlier) now show this conflict until the person answers.
- The conflict text says the way out that is accepted: record the replace question first (a `question` whose `supersedes`
  names every line), ask the person, then record the answer they type after it; it names the keys the answer may be written
  under. In a session, any answer that ends a merged conflict (under any key, on the keeping side or the replacing side) must
  answer such a question, in words typed after it was on record. Words of theirs typed before that (the question asked in
  the chat only, or sent in the same call as the answer) are refused as `conflict-unasked`, naming the lines; that refusal said
  `said-not-theirs`, of a sentence the person had typed.
- `inbox` lists a conflict across plans as one row and counts it as one open question, whichever plans it runs through; it
  was listed once per plan. A plan you set aside whose decision lost a conflict is listed and counted as set aside, beside
  its open item.
- A write's reply no longer names one line of a conflict as the decision that stands on its files: a key in conflict is said
  as its conflict.
- Lines that disagree through a chain (one with a second, the second with a third) are one conflict naming all of them.
  Another plan's line of the same key on files that meet, whoever decided it, is said as "also decided in <ref>"; it was
  printed as "CONFLICT with <ref>", though it never held anything. In `--json`, a decision carries `conflict` (the lines, refs
  and plans of the one it is in) and `meets`, in place of `rivals` and `conflicts`.
- A teammate's plan stays theirs. Whose a line is, git says: the author of the commit that holds it against the author mail
  your clone commits as (`author.email`, else `user.email`), both read through `.mailmap` as `git blame` reads them; where
  git names no one, none of this applies; mails are compared in any letter case, as git compares them. A plan is a teammate's
  when another author committed its first line, until you take it up: a session of your clone made it, or your yes to it is
  kept on your machine (the yes the gate asks once). A record an AI session adds to it takes nothing up, and with no home
  folder git alone decides. An AI session never closes a teammate's plan (`plan-close-theirs`: you close it in your terminal), a `closed` record
  says who closed it (`by`: the person at their terminal, else the AI: an AI session, or a script with no terminal; an older
  record names no one), and `plan-open` no longer tells a session to close the open plan to get past it: it asks you. Beside a
  teammate's READY plan a `new` of the same files opens (it was refused `plan-open`), so your task has its own plan. An AI
  session may still add a question, a link or a decision of a new key to a teammate's plan; closing it, writing over a line of
  theirs and clearing its lost item are refused (`compared-theirs`: each person clears their own plan's item on their own
  answer, and the item of a teammate's plan says whose it is in place of the record to write).
- The answer that ends a conflict names every line of it: replaced (`supersedes`), or, for the one line whose decision you
  take as it is, kept (`keeps`), its value copied as the answer's value (a keep with another value is refused `keep-other-value`:
  two live lines of one key would disagree unseen). The plan whose line you took lost nothing; it was flagged "lost" whenever the answer said its
  value in other words. The conflict's text says so, and where your answer goes: a plan of the conflict in which no
  teammate's line stands, else a new plan of your own (after two answers to one question of one plan, the text led into
  `decision-teammates`).
- Readers name a teammate. A line another author committed reads "by <their git name>" in a conflict, in `show`, the session
  start and the plan pack, and in "replaced by … (<name>, …)", so your AI does not quote a teammate's words as yours; your own
  lines read "by the person" as before.
- A new plan whose decision names a decision of the branch's open plan (`supersedes` or `keeps`) opens beside that plan: your
  change of mind on record is no second plan of the same work, and `plan-open` says so. Other new plans of its files are
  refused as before, until you close it or set it aside.
- A plan judged above the level it proposed says why in every full reply (`new`, `ready`), and your way to lower it where only
  a soft signal raised it: the waiver record, in your own words. `ready` listed the missing rows of critical work without
  saying what made it critical. A danger zone or a schema path is never waived. A risk word in the plan's title, why or
  success (the AI's own text) still raises the level; one waiver of yours lowers it.
- Your decision is never written over a line a teammate wrote, by a session or in a terminal (`decision-teammates`): it goes
  in a plan of your own under the same key, naming theirs in `supersedes` or `keeps`. Written over it, `<plan>/<key>` named
  the new line in every record that named the old one, a keep of the old value read as a keep of the new one, and no merge
  showed that two people disagreed.
- "It stays" is recorded: a keep is a decision of yours with `keeps`, also when no code changes. Under the kept decision's own
  key in its own plan it is refused (`keep-own-key`: there it took the line's place and kept nothing); under a key of its own
  (`<key>.kept`) it stands beside the decision. Your READY plan's own value said again under its own key ("100 stays") was
  written as a new line of that key; a teammate's replacement of the key, made before they saw it, then replaced it too and no
  clone showed a conflict. It is refused the same way now, and the refusal names the keep to send. After a pull, a keep of a decision a teammate replaced meanwhile is told the
  line that holds now (`supersede-unknown` names it) and takes the old one back by naming both: the replacing line in
  `supersedes`, the old one in `keeps`.
- A keep said after your yes takes that yes back (`plan-yes-taken`) only where a question or a decision of the plan named the
  kept decision to replace. Before, any keep after the yes did: a keep of a decision the plan never touched held the READY
  plan, in every clone that pulled it, and denied the edits of its own files until a yes again.
- The order decides whether a keep takes your yes back, never the words. Before, a keep in the same words as the yes left the
  yes standing: "ok" to the replace, then "ok" in a later message to keep the old decision after all, and the plan went on
  editing to replace what you had just kept (0.25.2 too). A yes your AI records from the keep's own message still counts: it
  is written after the keep, also when one write sends it first.
- A value your message sets ("the fee is 100", "make it 200") is your decision at every level, a small fix too: the plan
  pack, `/decisionbook`, `/decide` and the session start say so, and a plan made READY with no decision of yours says so once
  (a note, never a refusal). A small fix recorded only your yes, so a later plan had nothing to compare with. The plan pack
  is 355 characters longer for that line and 63 for the line of how a decision is replaced.
  `/decisionbook` and `/decide` also say that a value your AI
  proposed in chat and you settled with a word ("ok", "keep it") is recorded as your decision (an instruction to the AI:
  the product reads no meaning, so nothing refuses a session that leaves it out).
- Two refusals that shared the code `replace-unplaced` have codes of their own: `placed-twice` (a decision named in both
  `supersedes` and `keeps`) and `keep-theirs` (a keep that is not the person's answer).
- A plan file still holding git's conflict markers is refused as `plan-unmerged` with its marker lines: `show` and `ready` of
  the plan refuse; `show` of a node, `find`, `inbox` (which counts it), `doctor` and `debug decisionbook` name it; the session
  start says to resolve the merge first and asks for no new plan; and the gate denies every protected edit until the merge is
  resolved. GUIDE recommends `.decisionbook/*.jsonl merge=union` in `.gitattributes`.
- A plan that was READY and edited its files, whose own decision then stood in a conflict with another plan's and lost it (the
  person's answer took another value), is one open item. Every reader of the plan says the same line (the plan, the line that
  lost, the line that holds now, the files): `show`, `ready`, every write on it, `close`, `pr`, `why`, `find`, `related`, the
  plan pack, the session start and `debug decisionbook`; `inbox` counts it as a row of its own. Its "edits pass in silence"
  line gives way to it, and the gate denies `plan-lost` under it for the files that plan names, in its own person's clone: a
  teammate's lost plan holds back no edit of yours (its item is theirs to clear, and you read it as theirs). Nothing changes your code by itself; a new plan of those
  files restores or adapts it, and that plan opens beside it. Setting the plan aside, closing it or making another plan READY
  never clears the item: only a `{"t":"link","rel":"compared","to":"decision:<plan>/<key>@<time>","why":…,"said":…}` on that
  plan, naming the line that holds now exactly as the item prints it, clears it. Its `why` says in short what the AI saw in the
  code; its `said` is your answer to the item, in your own words from a message you typed in that session after the line it
  names was written (the check every answer of yours passes: their owner and time, not their meaning); without either the record is refused (`link-unsourced`,
  `said-not-theirs`) and nothing is written. At your own terminal your words stand as typed. The plan whose value
  the person took is not flagged, whichever plan the answer was written in, and one answer that replaces several plans'
  decisions where no conflict stood is no lost conflict. When the person writes the winning decision again, the item follows:
  it names the line that holds now, and a `compared` naming an earlier line clears nothing.
- A plan file that does not read (its first line broken, another schema's, a link), or one line of a plan that does not, is an
  open item too: "a record could not be read: <file> (<code>); what it holds is unknown, not absent". The session start and
  `resume` lead with "Repair it first" and ask for no new plan while it stands, `inbox` counts it, the gate's `plan-none`
  names the file, and `atlasbound status` and the bare `atlasbound decisionbook` name it too. Before, the start said "No plan
  on this branch" and `inbox` said nothing waits.
- A READY plan whose yes the person took back with a later keep is said as the gate treats it: the session start heads it
  "READY, held: their yes was taken back," and `inbox` lists it so (`heldBy` in `--json`); before, the start said its edits
  pass in silence while the gate denied them (`plan-yes-taken`).
- The plan list a handoff note carries lists no decision that another decision replaced.

### Handoff

- A note or a session record in your home that is there and does not read (cut short, edited by hand, another version's) is
  refused by name (`note-unreadable`, `session-unreadable`, with its file) and never written over: `handoff`, `handoff keep`,
  `handoff show`, `handoff drop` and the hooks of that branch or session say so until the file is repaired or moved away.
  Before, it was read as "no note": the next prompts wrote an empty note over it and over its one backup, and the kept
  lines were gone. Another session's unreadable record never stops this one, and is never the one removed after its days.
- A kept line holds your words alone. The `/handoff` fill-in and the refusal of a line that is not yours (`kept-not-quoted`)
  say that a line with the AI's words beside yours is refused, and that a one-word answer is kept as it is, with what it
  answered in `now`.
- What you type after a slash command of the repository (`/handoff Do not touch the retry. Next job: …`) is your message
  without the command's name, so its first sentence can be kept, and recorded as your decision; it was refused as a piece of a
  sentence (`kept-not-quoted`, `said-not-theirs`). A sentence that opens with a path (`/tmp is full.`) stays whole.

### Modules

- `atlasbound setup --with <module>` adds the named module to the modules on here; it no longer turns back on a module you
  switched off with `modules off`. Naming that module turns it on again, and only you do that: `modules on <module>`, and a
  setup that names a module off here (`--with`, `--only`), sent by an AI session or with no terminal are refused `person-only`
  and nothing changes, as `modules off` is; an AI's shell command that names `modules on` is denied at the hook. You type it at
  your own terminal, with no phrase (nothing is taken away). The line a switched-off module's verb or hook answers, and setup's
  line of an add-on left off, say so: "only the person turns it back on, in a terminal of their own"; so do `modules on --help`
  and `setup --help`. A plain `setup` and `update` are still anyone's and keep your choice.
  A module off here that you never switched off (an add-on a plain setup left out) is turned on the same way: by you.
- `atlasbound modules on <module>` (and `setup --with <module>`) is refused while the module's package is not installed
  (`module-refused`); before, it answered "on here" and wired nothing.
- With a module switched off, what it kept stays sealed: a shell command or a write tool of the AI that writes
  `.atlasbound/` here or in your home is refused (`STORE_SEALED`), and one that writes `.decisionbook/` asks you, whether
  DecisionBook is on or off. Before, the shell half of that seal was DecisionBook's own and left with it.
- An install record (`.atlasbound/cli/installed.json`) that does not read, or that chooses no module (`"modules": []`: the
  last module is never switched off, so no verb writes that), is treated as a config that does not read: the verbs refuse,
  and a hook asks you on every write, naming the file; before, the hooks let every write pass, with one note or with none.
- A write of a host file the product owns (`.gitignore`, `.claude/settings.json`) is asked (`own-file`) when a package
  script or a shell script runs it (`npm run x`, `sh x.sh`), not only when it is typed, and also with DecisionBook switched
  off.

### Setup

- `atlasbound setup` with a file of your own at one of its command paths refuses before it writes anything, naming the file
  (`file-foreign`), and leaves nothing in the repository, not a trace file; before, it wired everything else and exited 1.
  `--help` says so.
- A verb refused before it wrote anything, and one that only looks (`doctor`, `status`), leaves no trace file in a clone
  this machine never set up, also where git brought part of `.atlasbound/` (an install record committed by mistake, a team
  file): setup's own write makes the trace folder. Before, `doctor` and `status` each left a
  `.atlasbound/trace/cli-*.ndjson` there. In a repository this machine set up nothing changes: a refused verb still leaves
  its trace row.
- A command file of ours that you changed is still ours: `update` writes it again and keeps your text beside it as
  `<file>.<8 hex>.yours`, in a line it prints. `doctor` is clean after that one `update`.
- Setup, update, `modules on|off` and uninstall never take back a file git holds, whatever the install record lists. An install
  record (`.atlasbound/cli/installed.json`) that git tracks is another machine's: those verbs refuse (`state-tracked`), change
  nothing, and name the git command that takes it out.
- In a linked worktree the command files are ignored too: setup asks git where it keeps the checkout's own ignore file.
- Your home is the one in the password database, whatever `HOME` says (a container, a CI runner, `sudo -E`, a Windows `HOME`
  on another drive): the home stores are read and written there, and nothing under `HOME`. Only a development checkout of
  this repository (one that holds its test tools) refuses a `HOME` that names another folder (`config-invalid`), so a test
  run that forgot its preload fails instead of writing a developer's real home.

### The shell gate

- The deny of a command that sets, exports, unsets or clears the host's session variables (`shell-host-env`) is read by the same
  reader as a command's writes, so it holds through `sh -c`, `bash -c`, `eval`, `$(…)` and `env` (a `NAME=value` word, `-u`,
  `-i`, `-S`), for `NAME+=`, a quoted `NAME=value`, `read NAME`, `for NAME in`, `printf -v NAME`, `let`, cmd's `set NAME=`, and
  in PowerShell `$env:NAME =`, a write to `env:NAME` and
  `[Environment]::SetEnvironmentVariable`. A command that only prints or names one (`declare -p NAME`, `echo export NAME`)
  passes. `atlasbound debug shell '<command>'` says the same as the gate.

### Known limits

- A keep is not yet seen against a replacement when the keeping answer also replaces another decision; and the person cannot
  yet end such a conflict by keeping the old decision: their answer is recorded, but the old decision still reads replaced.
- Who wrote a line is read from git (the author mail your clone commits as against the author mail of the commit that holds
  it). With no mail set, with two people committing under one mail, or for a line changed in place by an earlier version, a
  decision changed inside another person's plan still shows no conflict (the change stands). One person who commits under two
  mails reads as two people until a `.mailmap` row joins them: until then their older plan is closed in their terminal, and
  its decision is changed from a plan of its own. A line a bot or a hosted merge committed under its own mail (a squash merge
  under a noreply address) is another author's line, read the same way: the product keeps no list of bot names, so nothing is
  guessed; a `.mailmap` row says it is you.
- After a pull, your edit while a teammate's READY plan is the branch's newest is asked once (`plan-not-here`), or denied as
  another task's plan. Your yes to that ask takes their plan up in your clone: it is your work there from then on, its lost item
  reads as yours, holds back your edits of its files, and your AI can clear it on your words. A plan of your own avoids that.
- A lost item holds back the files its plan names, in its own person's clone. The first edit is therefore asked, not denied:
  of your own plan's file in a clone that commits under another mail (`plan-not-here`), of a file renamed since and of a file
  the plan does not name (`plan-outside`; your yes adds the file to the lost plan, and the next edit of it is `plan-lost`).
- A keep's value is compared letter for letter: another spelling of the same value ("100 tl" for "100 TL") is refused
  `keep-other-value`, and the refusal prints the kept line's value whole, as the one string to copy (a hidden character in
  it as `\uXXXX`).
- A decision you replace knowingly after a pull (your decision names the teammate's line) is a replacement, not a conflict:
  the teammate reads who replaced it and in which words in `show` and the plan pack; `inbox` lists nothing for it.
- Whether your message set a value is your AI's reading; the product reads no meaning. A plan recorded with no decision of
  yours gets the note, and later plans still have nothing to compare with.
- The open item of a lost plan is made for a conflict between two plans. Two answers that met inside one plan file, and a
  plan whose keep (not its decision) lost, make none. Which records stood when the answer was written is read from their
  times, so two machines whose clocks disagree can hide an item or show one.
- A `compared` record checks two things only: that its `said` is words you typed (their owner) and that you typed them after the
  line it names (their time). It never reads what they mean: a sentence of yours about something else, typed after that line, is
  taken as the answer. When the holding line came from another person and was pulled before your session began, every message of
  the session is after it. The AI's `why` is its own reading of the code, not a comparison the product made. An explicit approval
  of this one item is planned for 0.25.4.
- A keep counts in a conflict from any stage of its plan, a replacement only once its plan is READY.
- Two of your lines for one key in one plan that quote the same sentence with two values read as a conflict until you answer
  once (only the same value is compatible). Plan files written before 0.25.2 can hold such a pair: no `revises` was stamped
  then, so a key written twice in one session reads like a merge. A new plan that leaves that key as it is says so in a
  non-goal (`covers`) and is not held by it.
- A merge of a plan file resolved by taking one side whole (`git checkout --ours`) drops the other side's records, and nothing
  names the loss: the product reads the plan files as they are, not their history. `.decisionbook/*.jsonl merge=union`
  (GUIDE) keeps both sides' lines and no conflict arises.
- Only a record sets a plan aside: an AI that says it set one aside and ran no command changed nothing, and no hook reads
  what it said.
- Linked worktrees share one ignore file in their main clone: uninstall in one checkout takes the lines out for all of them.
- The shell gate reads a command's text: a program that changes its own environment in another language (a Python or Node
  one-liner), and a variable whose name is only known when the command runs (`export $(cat .env)`, `export "$NAME"`), are not
  read as setting one.

## 0.25.2

0.25.1 was never published to npm. Everything listed under 0.25.1 below ships for the first time in 0.25.2, together with
what this section lists.

### Reading the plans

- `atlasbound decisionbook inbox [--json]` lists what waits for you: a draft's open questions with the answer proposed (one
  parked with a colleague is not listed), READY plans not closed, and plans set aside; this branch first, then the plans pulled
  from other branches with their git author.
- `atlasbound decisionbook why <file>[:<line>] [--json]` names the commit of a line, the closed plan that shipped it, its
  decisions in the person's own words and each decision that replaced one since. An unknown commit, an uncommitted line or an
  untracked file is said plainly, never guessed; after a squash or rebase merge no closed plan lists the commit.
- `atlasbound decisionbook pr [<id> | --branch]` prints a pull request description in Markdown from the plan records: why,
  success, the decisions in the person's words, what their questions proposed, the checks with their commands, the commits. It is
  printed only; nothing is sent.
- `atlasbound decisionbook show` says once under a person's decision whose value is not its question's proposal:
  `its question proposed: <proposal>`. Whether the person took it is their AI's reading; it is never called refused.
- The three new commands read and write nothing else; their trace rows stay on your machine.

### What a session is handed

- Each earlier plan and decision handed to a session says where it came from (the plan, who decided), its day, who kept it since, and why it was picked (its file, folder, key area or words).
- "No record here", "a record could not be read" (the file named) and "not researched" (the work's files no plan touched) are said apart; none of them reads as "nothing".
- Each item names the one command that shows it whole: `atlasbound decisionbook show <id> decisions`, or `atlasbound decisionbook why <file>` for a file no plan touched.
- The texts say plainly that an earlier decision is no proof the code still does it today: check the code.

### Plans and the gate

- A READY plan covers the edits of a session that works on it: the session that made it or wrote to it, one where you resumed
  your handoff, or one that began with no new task (after `/clear`). A session that began with another task is denied inside
  that plan and plans its own; where you asked it to go on with the plan, it records that on the plan first.
- A plan made on a detached HEAD says "a detached HEAD", never `null`. `close` prints a commit command that works whether or
  not the plan file was committed before (`git add`, then `git commit`).
- Recall finds a plan by a form of a word (`düğmesinin` finds `düğmesi`), and `related <file>` lists the branch's READY plan of
  that file. A file whose plan holds a line that does not read is named with that line.
- A quoted answer after a colon (`its answer: "…"`) is a sentence of its own: quoted whole, it is your words.
- Each of your decisions of a key now carries `revises`, written by the product: the times of the lines of that key it replaced.
  Two lines of which neither replaced the other are a conflict after a merge, whatever their order in the file (a side that
  changed its answer twice included); one person changing a key twice is not. A line with no `revises` replaces none.
- A conflict across plans (two plans' decisions of one key after a merge) is shown and held like one inside a plan. The person's
  answer must name every line of a conflict, and a decision of a key the plan already holds another of yours for must name it
  (`decision-unnamed` lists the refs): writing never makes a conflict, only a merge does.
- Setup and doctor tell a repository set up by an earlier version how to add the team notice (`atlasbound setup --team-notice`).
- A READY plan whose decision holds a conflict after a merge covers no edit (`plan-conflict`): `ready`, `debug decisionbook`
  and the session start say it is held, and `inbox` says "READY, held by a conflict"; your answer frees it with no new yes.
- In a session, an answer that ends a conflict must answer a question whose `supersedes` names every line of it, in words you
  typed after that question (`conflict-unasked`): you see the conflict before your answer counts.
- A keep of an old decision and a replace of it, merged from two copies, are a conflict; a keep in other words after your yes
  holds the READY plan (`plan-yes-taken`) until your yes again. A yes your AI records from the same message as the keep counts.
- Two plans that replace one old decision under two key names are a conflict too: what was replaced decides, not the key name.
- Only the same value, byte for byte, makes two merged answers compatible; the same words with another value never do.
- An answer relayed through a question parked with someone else never decides a key you decided in the plan.
- A shell command that sets, exports or unsets the host's session variables (`CLAUDE_CODE_SESSION_ID`, `CLAUDE_PROJECT_DIR`,
  `CLAUDE_PID`) in a plain form (an assignment, `export`, `unset`, `declare`, `env -u`, `$env:NAME =`) is denied
  (`shell-host-env`). This release matched those forms in the command's text only, not inside `sh -c`, `eval` or after
  `env -i`; 0.25.3 reads them there too.
- Setup and update leave a committed `.gitignore` as git brought it: this machine's command files and a server-wired `.mcp.json`
  are ignored in the clone's own `.git/info/exclude`. Uninstall gives the team's settings file back byte for byte where the
  team row was all it took out. `protect` writes no time into `.decisionbook/config.json`.
- The team notice stops a message only in a run a person types in (the terminal, the VS Code extension); `claude -p`, the SDK,
  a GitHub action, a remote run and CI are never stopped.
- Your AI cannot decide over a key you decided: its own decision of that key in the same plan is refused (`decision-theirs`)
  and it is told to ask you; it may keep its view as a proposal. An AI line a merge put after yours never takes your decision's place.
- Two answers to one question after a merge: when a merge keeps two people's decisions of one key in one plan, neither
  replaces the other, and their values differ, `show`, `pr`, the plan pack, `related`, `inbox` and `ready` name
  a conflict in place of the decision: each line with its number, who and their words, the `git blame` that names its commit,
  and that none holds until the person says which; the plan is not READY until their answer is recorded. The same value is no
  conflict. A decision of the same plan now changes by its key written again naming its own
  `<plan id>/<key>` in `supersedes` (this was refused as `supersede-self`); the key written again in other words with no
  `supersedes` reads like a merge and is shown the same way.

### Command line

- `atlasbound upgrade` and `atlasbound install` answer with the command they mean (`update`, `setup`).

### Telemetry

- In a build with an address, setup's telemetry question asks once more when the answer is neither y nor n, then says that
  no choice was recorded. This build has no address, so setup does not ask, and telemetry stays off unless you turn it on.
- Telemetry rebuilt, still sending nothing: this build has no address. Per module and day it makes a report of step counts, ranges and
  outcome codes with the version, Node major, OS family and a random 30-day id; `atlasbound telemetry next` and `history` show every
  byte; `off`, `on [module]`, `reset --forget`. No hook sends or starts anything.

## 0.25.1 (not published: included in 0.25.2)

The first Windows test of 0.25.0 found most of the gaps below; this release closes them.

### Your answers

- Your AI records what you answered: the value is its reading of your answer, your own words beside it. Every way of
  answering works the first time, in any language: one by one, "go with your suggestions", "yes, but keep the old limit".
- The product checks one thing: a decision, a confirm, a waiver or an aside recorded as yours quotes whole sentences or
  clauses of a message you typed in that session (a confirm's and a waiver's after the plan was written). Anything else is
  refused and nothing is written; the AI sees in the same turn each decision recorded as yours, with your words.
- Gone: the product's own reading of your replies (yes, take, keep, open, relay readers and their word lists), the
  "asked again" message (`answer-unread`), `atlasbound debug said`, and the "taken whole" mark.
- The product no longer checks the value against your meaning: `atlasbound decisionbook show <id> decisions` prints your
  words beside it.
- Replacing and keeping: when the AI asks whether to replace a decision, it records which you chose, `supersedes` or
  `keeps`; a keep replaces nothing and is no yes, so the plan waits for your yes in words. The AI's own decision never
  replaces a person's. A plan is not READY while a decision of yours stands beside another person's of the same key and
  names it nowhere. A teammate on an older version sees a kept answer as a second decision of the key until they upgrade.

### Documents

- GUIDE.md, a sixth root document: getting started, teams and git, privacy, settings, troubleshooting, FAQ, why, and the
  plan file's record format. The README's first screen says what the tools do and do not do, and what they need.
- README: what an AI session may do with the protect question (add protection after your answer; only taking it away is
  yours), a Windows section, and "Free, and the Team version".
- This changelog, shipped in the package.
- The package lists keywords for npm search.

### Upgrading from 0.25.0

After upgrading, run `atlasbound update` in each repository you set up. The hook entries this version writes differ from
0.25.0's, so until then `atlasbound doctor` shows them as not wired, and its last lines name `atlasbound update`.

### Plans and the gate

- A plan is not READY while a person's standing decision of another plan holds on a file it edits and the plan places it
  nowhere: your answer replaces or keeps it, or the plan says in a `non-goal` item why its change leaves it. A file the plan
  only reads places nothing.
- Each AI session writes its drafts into its own folder under `.atlasbound/drafts/`, and a command never reads another
  session's draft: two sessions started together each keep their own plan.
- A protected file outside a READY plan is no longer added to it in silence: the edit is asked, and the person's yes adds the
  file. If the plan grows past the level it was confirmed at, it covers no edit until it holds that level's rows.
- A draft plan holds back only the files it names; a READY plan that does not cover a file says to open a new plan for it.
- You replace a decision a teammate recorded in one answer: the AI asks you in a question that names that decision, and
  your yes to it replaces it; the old one then shows as superseded, with who replaced it and their sentence.
- On a shared branch a teammate's open draft no longer stops your work: a new session names it in one line and asks you
  nothing about it; only work on that draft's files goes on in it. Before, every new session of everyone on the branch
  first asked whether to finish it or set it aside.
- Your own draft that an earlier session left, its questions still open, no longer stops an unrelated task either: a new session
  names it in one line, the task is planned beside it, and the draft comes whole only when your message is on its files or title.
- Two plans that decide the same short key (`layout`) about different files no longer show a CONFLICT or a link between
  them; plans that share a file, and a key that names its area (`auth.session-ttl`), still do.
- `atlasbound decisionbook show decision:<key>` and `show <id> decisions` say a decision's state (`superseded by …`) before
  the person's own sentence, so a long sentence no longer hides that the decision was replaced.
- While a plan is still a draft, `show decision:<key>` shows its decision that replaces yours on your yes as
  `replaces … (pending until READY)`, no longer as a CONFLICT with yours.
- `related` and `show` no longer list a link an earlier version stored between two plans that only share a short key
  (`layout ← layout`) about different files.
- `atlasbound protect` takes several paths at once, read from the folder you are in; a quoted glob stays one glob.
- The AI hands a plan, a record or a handoff note as a file it writes into `.atlasbound/drafts/` and runs the command with
  `--file`: no JSON on the command line, so Claude Code's default permission mode asks nothing for the product's own steps.
  Setup allows that folder and `/handoff`'s two commands; `atlasbound handoff drop` still asks.
- AtlasBound's own files are sealed for the AI: a write to `.atlasbound/` (but its drafts folder) or `~/.atlasbound/` is
  refused, and an edit of its hook and permission entries, its `.gitignore` block or `.decisionbook/` records asks you.
- The AI can no longer switch the gate off through Claude Code's settings: a write to `.claude/settings.json`, to your own
  `~/.claude/settings.json` or `~/.claude/settings.local.json` (one line there, `disableAllHooks`, turns every hook off), or to
  a slash command file setup placed in `.claude/commands/` asks you, by the Write, Edit and MultiEdit tools and by a Bash or
  PowerShell command alike; adding that line to `.claude/settings.local.json` asks too. The file name counts in any
  letter case (`Settings.json`), and a command that copies or moves a folder over these files asks too. Still not seen:
  an archive unpacked over them (`tar -x` asks only where files are protected) and what a program run through an
  interpreter (`node x.js`) writes.
- Several `atlasbound decisionbook new` at the same moment each keep their own plan file: a plan is no longer lost when two
  sessions start one with the same title (the later one takes the next id, `-2`, `-3`).
- Where files are protected, `git merge`, `rebase`, `pull`, `cherry-pick`, `revert` and `am` ask; a script run by `sh` or
  `bash` is read first when it is in the repository, and one it cannot read asks. A hook call with no tool or no file asks.
- Hooks keep working after a Node switch: when the Node that ran setup is gone, they use the Node on PATH (never one inside
  the repository).
- `atlasbound decisionbook close <id>` links only the plan's own files and prints the one `git commit` command for its
  record: the product never commits for you. A line of a plan file that does not read is named by `show` and `doctor`.
- Plan ids are written in ASCII (`Çarpım` becomes `carpim`), and `find` matches a word with or without its marks.

### Command line

- A command typed wrong (an unknown word or flag, a word too many, `decisionbook related` with no path) exits 2 with its
  usage line; with `--json` every refusal is a JSON object on standard output.
- The help has a USAGE line per command and no line past 100 columns; a JSON word that does not read says where it broke.
- In your own terminal, `show` prints in full even when the environment carries an AI session's id.
- The gate also reads package scripts (`npm run`, `npm test`, yarn, pnpm) from `package.json` before they run; a script it
  cannot place asks you.
- `atlasbound --version` and `atlasbound version` say the installed version; a mistyped command suggests the closest one.
- `atlasbound --help` and each command's `--help` say what the command does, when to use it, one example, and whether only a
  person may run it.
- `setup` ends by naming the next step, `atlasbound doctor`.
- `setup` no longer adds `.mcp.json` to `.gitignore`, so a repository can keep its own MCP settings in git.
- `atlasbound update` leaves a `.gitignore` block as it is when the block lacks no line: a block your team committed with
  an earlier version stays byte for byte (its `.mcp.json` line goes only where the repository has its own `.mcp.json`), so
  the update leaves git no change that would refuse a branch switch. When it does change `.gitignore`, it says to commit it.
- `atlasbound leftovers` no longer says nothing is left above a process or a folder it then names: it says nothing is left
  to take out and that what it names is left alone.
- The automatic suggestion of what to protect (`atlasbound protect --source`) also counts folders of HTML pages and a single
  entry file such as `index.html`.
- `atlasbound doctor` names what an earlier product version left wired in your home folder, `atlasbound leftovers` lists it,
  and `atlasbound leftovers remove`, typed by you at your own terminal, removes it after a copy of each file (see below).
  Both also name, with its process id, each MCP server of the earlier version that is still running, and the earlier
  version's folder `~/.mcp-observatory/`; while such a server runs, or when the system's process list does not answer,
  `leftovers remove` takes nothing and says what to close first. It never ends a process itself.
- When the product holds a session from finishing, Claude Code shows a line saying it is a deliberate check, not a crash.

### Windows

- The gate now also watches Claude Code's PowerShell tool, not only its edit tools and its shell tool.
- The gate reads the common PowerShell and cmd ways of writing a file (`Set-Content`, `Out-File`, `Add-Content`,
  `New-Item -Value`, `Copy-Item`, `Move-Item`, `>`, `cmd /c copy`, `cmd /c move`, `cmd /c echo … >`) and the command inside
  `powershell -Command "…"` and `pwsh -c "…"`. A PowerShell or cmd command it cannot read, whose target may be a protected
  file, asks you; it no longer passes in silence. A program run by an interpreter (`node x.js`, `python x.py`) is still not
  read before it runs: a protected file it changes is named when the session stops.
- Paths written with backslashes (`C:\…`) or in Git Bash's form (`/c/…`) in what Claude Code hands the hooks are read as the
  same files.
- A person typing at plain PowerShell or cmd.exe is recognised as a person, so the commands only a person may run
  (`uninstall`, `protect --none`) work there; before, they were refused as if the AI had typed them.
- A program the product starts by name (such as `git`) is looked up on PATH only, never in the repository's own folder.
- `setup` in a sub-folder or in a package of a monorepo finds the repository's top on Windows too.
- The hooks no longer print "gates off" while the gates are on.
- The product reads its `.gitignore` block when the file has Windows line ends (Git for Windows sets
  `core.autocrlf=true` by default).
- `atlasbound doctor` no longer raises false alarms on Windows (paths, the gate's answer, `atlasbound` on PATH, release files,
  folder permissions, the home folder).
- Handoff's context notice reads the session's transcript on Windows too.
- The README says what Windows needs (Claude Code running its hooks through Git Bash) and what to know there: line
  ends, a slash command typed from Git Bash, links and junctions.

### Handoff and DecisionBook

- A handoff note shows its reader that session's own messages first, and leaves out the messages of a session running beside
  it. A message that is only a path or a bare slash command is not kept.
- `/decide` stores the person's decision with their own sentence; the AI no longer writes the person's name for them.

### Versions before 0.25: telemetry, and what they left behind

Versions before 0.25 (the last was 0.24.2) were an earlier, closed product published under the same package name. That
product sent usage telemetry to an endpoint of its own, and it did so by default unless you turned it off: counts and other
fields its own allowlist let through, never your source code. An opt-in debug level, off by default, could also send scrubbed
development traces. It also had a sign-in to its own service.

0.25 and later are a different, open product. 0.25.0 to 0.25.3 send nothing; from 0.25.4 see PRIVACY.md. Installing 0.25 over the earlier product
replaced its files, but **a Claude Code session that was open before the upgrade keeps the earlier product's MCP server
running in memory**, with the old code: that server goes on sending its telemetry, and writes its files back after you delete
them, for as long as the session stays open (days, if you leave it open). **After upgrading, close every Claude Code session
that was open before the upgrade, in every window, and start them again.** `atlasbound leftovers` names each such process
that is still running, with its process id.

npm also does not remove what that product wrote outside its own package. If you used it, you may still have:

- In `~/.claude/settings.json`: hook entries whose command runs a file under `atlasbound/engine/hooks/`
  (`atlasbound\engine\hooks\` on Windows). That folder no longer exists, so each of these fails in every Claude Code session.
- In `~/.claude.json`: an MCP server named `atlasbound` (`mcpServers.atlasbound`) that runs `atlasbound mcp serve`, which 0.25
  does not have.
- In `~/.atlasbound/`: `credentials` (the key of that sign-in) and files named `egress-*` (its own log of what it sent).
- `~/.mcp-observatory/`: its local event store, a folder per repository and one named `atlasbound`. `atlasbound leftovers`
  names it and nothing removes it for you: delete the folder yourself once no earlier server runs.

To remove them: first close those sessions (above), then make a copy of `~/.claude/settings.json` and `~/.claude.json`, then delete those hook entries and the
`atlasbound` MCP server entry from them, and delete `~/.atlasbound/credentials` and `~/.atlasbound/egress-*`. Keep the rest of
`~/.atlasbound/`: `decisionbook-here/`, `handoff-here/` and `telemetry-consent.json` belong to 0.25. On Windows, `~` is your
user folder (`%USERPROFILE%`). `atlasbound doctor` names any of these it still finds, and `atlasbound leftovers remove`,
typed by you, does the same removal after a copy of each file into `~/.atlasbound/leftovers-backup/`; it stops, with the
process ids, while a server of the earlier version still runs.

## 0.25.0

The first release of the open product: DecisionBook and Handoff for Claude Code, under AGPL-3.0-only, with no third-party
dependencies, sending nothing. It replaces the earlier closed product that was published under the same name up to 0.24.2.
