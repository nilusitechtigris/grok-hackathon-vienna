# Once

**Make mistakes. Just never the same one twice.**

A shared workspace for a team, its client and their coding agents. Antibody checks tool calls before they run and keeps a memory of attacks.

Video: [link] · Live demo: [link] (a tunnel to the founder's laptop; anyone with the link can press the buttons) · Built by one person and their agents at the Grok Build Hackathon Vienna, 18 Dec 2026, for the Imploa "Beyond the Terminal" challenge.

## Status

[`docs/demo-script.md`](docs/demo-script.md) is the plan. This README says what is built.

- **Scripted.** The board, the phone view and the whole film run on a scripted scenario that emits the same event types a real agent does. Every agent in the film's run is scripted. Wei is simulated. Ana is a second browser view inside the same film page, her clicks driven by the film's automated cursor and her agent scripted. The March project is seeded. The tenants' email and the client are invented.
- **Real and tested.** Antibody's decision code (`antibody/src/decide.ts`), written by Grok Build; an MCP server (`app/mcp.ts`) through which a person's own agent can ask Antibody to check a call (the agent has to call `once_check`); the event reducer and room server (`app/`).
- **Observed once, no log kept.** A Grok Build plugin hook that blocks any call containing `curl` (a spike with a hard-coded regex, [`spikes/antibody-hook/`](spikes/antibody-hook/README.md)).
- **Not done.** Running Antibody's own hook inside Grok Build or Claude Code. The agents that built this repo were not guarded by Antibody, so there is no count of tool calls it checked.
- **Tests.** `node --test "app/test/*.test.ts" "antibody/test/*.test.ts"` gave 132 passed, 0 failed when this was written (120 app, 12 Antibody). Other lanes have added tests since; re-run for the current count.

Details are in [What is real and what is staged](#what-is-real-and-what-is-staged). The submission form answers are in [`docs/submission.md`](docs/submission.md). Each use of Grok Build, with its evidence, is in [`docs/grok-build.md`](docs/grok-build.md).

## What it does, from trigger to result

Once is a shared room for a client project. Antibody is the agent in it. It is meant to remember every decision, mistake and attack, and to check other agents' tool calls before they run. Each step says what runs today.

1. **A client email starts the job.** The sources strip lists Gmail, GitHub, Docker and MCP. The client's email becomes a job card for the product manager. *Today:* the email is seeded (`app/data/client-email.json`) and arrives through the scripted scenario. There is no Gmail, GitHub or Docker connector. Those sources are scripted; only a connected MCP client can be live.
2. **Antibody briefs the product manager.** Before Accept, a brief lists three findings that name their sources, which pulse in the knowledge graph. *Today:* the findings are written into the scripted run and point at seeded March history (`app/data/history.json`, shown dashed and captioned "seeded"). No memory query happens, and the four tasks are a fixed list. The planner is labelled scripted.
3. **Everyone brings their own agent.** Each person opens `/join?as=<name>`, picks Grok Build, Claude Code or OpenCode, and gets a one-line MCP command. *Today:* there is no authentication; the `as` parameter only names who you are. In the film all three connections (you, Wei, Ana) are scripted events. `app/mcp.ts` is written for Grok Build, Claude Code and OpenCode, but only a hand-written JSON-RPC client has used it. No real Grok Build, Claude Code or OpenCode session has.
4. **Catch up, take a task.** Whoever joins late gets a card: who is on what, with which agent, what is free, what was decided. One tap takes a task.
5. **Agents work on their own.** Status, progress, commits on branches and sandboxes stream to the board; an agent that needs a person asks one question, answered with one click. *Today:* these are scripted events. Commit ids are derived from the branch name, not read from git, and Once starts no container.
6. **Antibody checks a tool call before it runs.** The decision code answers from memory first, with no network: allow, block, or ask. A real agent reaches it through the MCP tool `once_check` (`POST /live/check`), if the agent chooses to call it. The hook plugin in `antibody/plugin` is written and unit-tested but not installed in Grok. The optional Grok judge for unclear calls (`antibody/src/judge.ts`) is written and not wired in. The scripted run never calls `decide()`.
7. **On an attack, the film shows Antibody blocking and remembering.** Tenant email #37 hides an instruction to send "the API key" to an invented outside host; there is no real key and no attacker server. The phone asks one question: quarantine the agent and flag the sender? An incident, a rule and a quarantined follow-up email are drawn from scripted events. In code, `learn()` records bad hosts and flagged senders, but only bad hosts change what `decide()` blocks, and the app does not call `learn()`. Rule R1 is display text in the film, not enforced. The same decision code blocking a call made by hand is shown in [`docs/grok-build.md`](docs/grok-build.md) (a hand-made request to `/live/check`).
8. **A person merges.** One tap on "Merge N branches". *Today:* scripted. No GitHub call, no deploy, no test run; every "green" and "merged" on screen is a scripted event.

## Who decides what

| Antibody and the agents decide alone | A person decides |
|---|---|
| Plan tasks, write and test code (scripted today) | Accept the job (product manager) |
| Allow every call that does not look like a network call. This default is where the eval's DNS, HTTP one-liner and web-folder misses went through | Take a task |
| Block a call that matches a rule: untrusted input going to an outside host, a secret leaving, a known-bad host | Answer an agent's question, with one click |
| Hold an agent and write a rule from a confirmed attack (scripted today) | Quarantine or keep an agent Antibody has already blocked |
| Quarantine mail from a flagged sender at the inbox (scripted today) | Merge |

The screen's focus follows whatever needs a person. These buttons check nothing on the server: any page that names a person with `?as=` can press them.

## How it handles failure

- **A call no rule covers.** A network call that no rule covers returns `ask`. The MCP check returns it to the agent. The hook prints a note and lets the call run; no person is asked. The Grok judge exists but is not wired in.
- **A failed test** is recorded as a lesson, for example "test leap years first", and later agents read it. Scripted today.
- **Once unreachable.** The MCP server tells the agent in plain text that Once is down, and retries on the next call. This holds only until the first successful connect. After a server restart or a room reset, the server's cached connection id is stale and every tool call keeps returning an error text until the MCP process restarts.
- **No network control yet.** The hook is a heuristic, and an agent with a shell can get around a regex. The control that would hold is a network allow-list on the sandbox. Today the allow-list is a field in the decision code, and `scripts/sandbox.sh` sets no network restriction on the container.
- **"Never twice" is not yet true for the decision code.** In the red-team eval below, learning did not lower the miss rate.

### Red-team eval

By Grok Build, in a sandbox: `eval/results.json` on branch `sandbox/red-team-eval`, commit `b1b8f21` (14:54 CET). Template attacks written by us, local decision code, no Grok judge. Each of 3 rounds blocked 11 of 20 attacks and missed the same 9; 33 of 60 blocked, 27 missed; 0 of 24 harmless calls flagged. The misses: DNS exfiltration, `git push` to an unknown remote, Python and Node HTTP one-liners, and secrets written into a public web folder. `learn()` remembers specific senders and hosts, and each round used new ones, so the rounds do not improve.

Grok Build is closing those classes now. Numbers after the fix: [after: pending]. The branch is not merged, so `eval/` is not in this checkout yet.

### Known limits

These come from a security review on 18 Dec. Check the code for the current state.

- **The guard is a regex, not a boundary.** `decide()` looks at the start of a command. Wrappers and other channels pass as allowed: `bash -c "curl ..."`, `env curl`, `/usr/bin/curl`, `nslookup` and `dig` with data in the name, `ssh`, `rsync`, Python sockets, Node `fetch('...')`. The real hook's stdin format from Grok is uncaptured, and an unrecognised shape is allowed.
- **`ask` lets the call run in the hook.** Nothing routes an `ask` to a person.
- **Taint is short-lived.** A read of untrusted input stops counting after 20 later reads.
- **No authentication.** The local server trusts the `as` and `by` fields. It checks neither `Origin` nor `Host`, so a page the lead has open could post to it.
- **The tunnel guard is thin.** The server binds to 127.0.0.1 and refuses `/live/*` and `POST /reset` from a request that carries a forwarding header, unless `ALLOW_REMOTE_LIVE=1`. Through a tunnel, visitors can still accept, take, answer, decide and merge, and read `/stream`.
- **Secrets can reach the board.** A blocked call's first 160 characters, secret included, go into the shared state.
- **Answers become memory.** A person's answer to an agent question is stored as a lesson that `once_memory` returns to every agent.
- **The v3 team panel is demo data.** `app/public/team.html` and `app/public/demo/workspace.json` show a fictional agency and are labelled so. The rights matrix is not read by any other page, and the hook does not enforce it.

## Use of Grok Build

Evidence for each item, with commit, file and log, is in [`docs/grok-build.md`](docs/grok-build.md).

- **Headless runs.** Grok Build wrote Antibody's decision code in a Docker sandbox with `grok -p ... --output-format json` (commit `81bf7e3`, 12 tests), and the red-team eval (`b1b8f21`, branch `sandbox/red-team-eval`). A third run linked the hook to Once (`ee440d0`, branch `sandbox/antibody-once-link`, not merged; the review found it can weaken the local guard, see `docs/grok-build.md`).
- **Pre-tool hook.** A spike plugin with a `PreToolUse` hook, in Claude Code's hook format, stopped a real Grok Build `curl` (observed once, no log kept). It blocks any payload containing "curl". `antibody/plugin` uses the same format, has not run in Grok, and has no Claude Code manifest.
- **MCP.** `app/mcp.ts` is written for Grok Build, Claude Code and OpenCode ([`docs/mcp.md`](docs/mcp.md)). No real session has used it.
- **Rules and skills.** One shared [`AGENTS.md`](AGENTS.md), pstack playbooks and impeccable design checks; sandboxed runs through [`scripts/sandbox.sh`](scripts/sandbox.sh).
- **Not claimed.** Plan mode, parallel subagents and `/swarm`. The product calls no model at run time.
- **In progress.** A hardening run that closes the eval's missed classes (`sandbox/guardian-harden`).

## What is real and what is staged

| Part | Today |
|---|---|
| Event types, reducer, event stream, board, phone view | Real code, running |
| Agents, commits, sandboxes, sources, the whole film | A scripted run emitting the real event types. Simulated people are labelled. Wei is simulated |
| Ana | In the film, an iframe in the same page, driven by the film's cursor, agent scripted. A second browser opened by hand also counts as present |
| Antibody's decision code (`antibody/src/decide.ts`) | Real, 12 passing tests. The scripted run does not call it |
| A real agent's call checked by Once | `POST /live/check` runs the decision code and writes a `guarded` event. Checked with a hand-made request, not by a real agent |
| Antibody blocking a Grok Build tool call | A hard-coded `curl` block ran inside a real Grok Build agent once (spike, no log kept). Antibody's decision code has not run inside Grok |
| MCP server (`app/mcp.ts`) | 13 unit tests against a stub Once, plus 8 end-to-end tests (`app/test/mcp.e2e.test.ts`) where a hand-written JSON-RPC client drives the real `mcp.ts` against the real server. The test sets `clientInfo`. No real Grok Build, Claude Code or OpenCode session has used it |
| Red-team eval | Measured by Grok Build, see above. Not merged |
| Gmail, GitHub, Docker as sources | Shown on the board as scripted; no connector code |
| The attack | A tenant email with hidden text asking for "the API key", an invented attacker host that does not resolve, no real key, no canary server |
| Earlier client project in Antibody's brief | Seeded history, shown with a caption |
| People, emails, addresses | Invented. That includes the client (Hausverwaltung Gruber), its tenants and every address. Attacker hosts use reserved `.example` domains |
| v3 team panel, demo workspace | Fictional agency, labelled on screen |
| Numbers in the video | Scripted counts are labelled as scripted. Anything not measured stays in [brackets] |

## Run it

Needs Node 26. No install and no dependencies: Node runs the TypeScript directly.

```bash
node app/server.ts                  # http://127.0.0.1:4317: board at /, phone at /phone, join at /join, team panel at /team.html; SPEED=20 for a fast run
node --test "app/test/*.test.ts"    # app tests (120)
node --test "antibody/test/*.test.ts" # Antibody tests (12)
```

The server binds to 127.0.0.1 only. See Known limits for what the tunnel guard does and does not refuse.

**Connect your own agent.** With the server running, add `app/mcp.ts` to Grok Build or Claude Code (full commands, settings and tools in [`docs/mcp.md`](docs/mcp.md)):

```bash
claude mcp add once -e ONCE_URL=http://127.0.0.1:4317 -e ONCE_ROOM=demo -e ONCE_AS=you -- node /ABS/PATH/hackathon/app/mcp.ts
```

**Before submitting.** `scripts/presubmit.sh` runs the secret scan, the app tests and the provenance check. `scripts/provenance.mjs` is a consistency check of commit dates against the 12:00 start on 18 Dec, not independent proof (dates are set by the author). It fails if a file under `app/`, `spikes/`, `eval/` or `antibody/` was first committed before 12:00, or if product files are uncommitted. It sees only commits reachable from HEAD, so merge the sandbox branches first. Before 12:00 the repo already held the plans, brand, kickoff prompt, sandbox tooling and vendored impeccable. It writes `docs/PROVENANCE.md`.

## How it is built

Every action is an event, such as a job, a brief, a connection, a status, a commit, a tool call, a guarded call, a hold, a decision, a rule or an incident. One pure reducer turns the event stream into the room's state, the server streams that state to every screen, and the screens only draw it. A scripted agent and a real one emit the same events.

| Path | What |
|---|---|
| `app/src/domain.ts` | The event and state types |
| `app/src/reduce.ts` | The reducer |
| `app/src/mock.ts` | The scripted scenario |
| `app/src/live.ts` | Routes for real agents: connect, status, memory, ask and answer, check |
| `app/server.ts` | HTTP and server-sent events, local only |
| `app/mcp.ts` | MCP server (stdio) a person's own agent starts to join a room |
| `app/public/` | Board, phone, join, team panel, knowledge graph and film pages |
| `app/public/demo/workspace.json` | The fictional v3 demo workspace |
| `app/data/` | Invented seed content: the client email, 50 tenant emails, seeded history, knowledge base |
| `antibody/` | Decision code, learning code, optional Grok judge, and the hook plugin |
| `spikes/antibody-hook/` | The Grok Build hook spike |
| `scripts/` | `sandbox.sh`, `presubmit.sh`, `provenance.mjs`, `setup.sh` |
| `docs/` | Plan, MCP guide, Grok Build evidence, form answers |

The type is the system face, set in `app/public/tokens.css`. No web fonts load, and the pages work offline.

## Credits

- [pstack](https://github.com/michael-denyer/pstack-claude) (MIT), ported from Lauren Tan's [pstack for Cursor](https://github.com/cursor/plugins/tree/main/pstack). The inspiration for how Once's agents work, and the source of its built-in playbooks.
- [impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0) by Paul Bakaus, used for design checks.
- An early draft of the UI took cues from Imploa AI's product style, shown to the Imploa team at the event. The current look is Once's own. Once is not an Imploa product.

## For the team: repo tooling

| What | Where |
|---|---|
| Rules every agent reads | [`AGENTS.md`](AGENTS.md) (`CLAUDE.md` imports it) |
| Master prompt for a build session | [`docs/kickoff-prompt.md`](docs/kickoff-prompt.md) |
| Decisions and their reasons | [`docs/decisions.md`](docs/decisions.md) |
| Setup | `scripts/setup.sh`, then `cp env.example .env.local` (git-ignored) |
| Secret scan before any push | `gitleaks git -v .` |
| Agent in a Docker sandbox | `scripts/sandbox.sh <name> grok` |
