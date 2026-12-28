---
description: Name where your team's rules live (Asana, Jira, Confluence, Notion, Figma, a knowledge base, an internal site), so DecisionBook looks there while it researches a plan.
argument-hint: "[what to add, change or take out]"
---
# /sources

Ask the person where their team's rules live, try each place once, and record what they name: $ARGUMENTS

Run each command below exactly as written, one per shell call: no `;`, `&&`, pipes or variables. A source is named by the person, never by you: you find what is connected, they choose. No credential goes into a card, a record or this chat.

1. **Look before you ask**, in this order:
   - what is written down here: this repository's own instruction and doc files (CLAUDE.md, AGENTS.md, README, CONTRIBUTING, `docs/`), and your own memory of this project where you have one. Look for the names and addresses of the team's tools (a wiki, a tracker), and for an id prefix such as `PAY-` in recent commit subjects and branch names;
   - what is connected: run `atlasbound sources scan`, which reads configuration files for names alone and starts nothing. Add the servers and connectors you see among your own tools (`mcp__<server>__…`, the ones not loaded yet too): an account's connectors are in no file. `atlasbound sources list` shows what the team named already.

   All of it is a candidate, never a source: nothing is recorded without the person's word.
2. **Ask, in one message**, in their language, in short lines a phone can show:
   - "Connected here: …", each by its plain name; "Your files mention: …", each name or address with the file it stands in.
   - Which of these should I look in while I research a plan, and what answers live in each?
   - What else does your team use? Give them examples by kind, so they recognise theirs:
     - tasks and issues: Jira, Asana, Linear, GitHub or GitLab issues, Trello
     - documents and knowledge: Confluence, Notion, Google Drive, SharePoint, a wiki
     - design: Figma
     - chat: Slack, Teams
     - anything else: an internal site, a tool of your own
   - Is there a company knowledge base? A search may not find it: give me its name or address. Ask this ALWAYS, as a question of its own, whatever you found; once they name one, also how it is searched and what in it is authoritative.
   - For each one: only when a task touches it, or always for some files (`src/payments/**`) or some ids (`PAY-12`)?

   Then stop and wait for their answer. A plain list of names is an answer; ask only for what is missing. When they say their team has no such place, record that and end here: `atlasbound sources none --said "<their own words that say so>"`. It is their answer, never yours: "I do not know" or "later" records nothing.
3. **Try each one once.** For each source they chose, make ONE real, read-only lookup now, of something they would recognise, and show them what came back. This finds the wrong workspace, a login that ran out and an address behind the company login while they are here. Where it fails, or nothing here reaches it yet, record the source all the same, with its `setup` line, and tell them at once, for each such source, the ONE next step: connect its MCP server in this AI tool, or log in; then you run `atlasbound sources bind <id> <via>`. Until then a plan it is named for will say "I could not use it".
4. **Record them in one call.** Write a JSON list with your Write tool to `sources.json` in your session's own folder under `.atlasbound/drafts/`, then run `atlasbound sources add --file <that file>`. A card:

   `{"id":"payments-kb","name":"Payments handbook","product":"confluence","where":"https://acme.atlassian.net/wiki, space PAY","holds":"<what answers live there, in the person's words>","search":"<how to search it well>","trust":"<what is authoritative there, when to doubt it>","when":{"paths":["src/payments/**"],"prefixes":["PAY-"]},"setup":"<one line for a teammate with no access yet>","said":"<their own words that name it, copied from their message>","via":"mcp:atlassian"}`

   - `product` is one of asana, jira, linear, confluence, notion, figma, github, gitlab, slack, drive, kb, site, folder, other. A product that is none of these is `site` where a browser opens it, else `other`.
   - `where` holds the tenant and the place, so a lookup in another company's workspace is not taken for this one.
   - `when` makes it a duty: a plan that changes such a file, or work that names such an id, must look there. `"always":true` makes it one for every plan of normal and critical work. With neither, the source is said in one line and you judge. Take a duty from their words, never add one.
   - `via` is how this machine reaches it, kept on this machine alone: `mcp:<server name>`, `cli:<command>`, `folder:<a folder of this repository>`, `url` (WebFetch opens its address), or `person` (a page only their own browser opens: you ask them to paste the passage). Leave it out where nothing here reaches it yet.
   - `search`, `trust`, `when`, `setup` may be left out. A refusal names each field that is wrong: fix the draft and run the call again.
5. **Close.** Say which sources are kept, which are not connected here yet with the one step for each, and that `.decisionbook/sources.json` is theirs to commit: one person names the sources, and everyone who pulls it has them.

A teammate only connects: a start of their session names each source their machine does not reach yet, and `atlasbound sources bind <id> <via>` says how it does; the card stays as it is. To change a card, add it again under its id. To take one out: `atlasbound sources remove <id> --said "<their own words that say so>"`. The first card you add ends an earlier "none".
