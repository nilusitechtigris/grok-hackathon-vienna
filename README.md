# Once

**Make mistakes. Just never the same one twice.**

A shared workspace for a team, its client and their coding agents. Antibody checks tool calls before they run and keeps a memory of attacks.

Video: [the one-minute cut plays in your browser](https://nilusitechtigris.github.io/grok-hackathon-vienna/stage.html?cut=short) (click Start film) · Live demo: [https://nilusitechtigris.github.io/grok-hackathon-vienna/team.html](https://nilusitechtigris.github.io/grok-hackathon-vienna/team.html) opens the Lindenwerk demo workspace (fictional demo data), with the board one click away. When the board opens, the scripted run plays through on its own in about three seconds and ends in the state the video shows: it runs 20 times faster and the page gives the five answers itself, in the names of the product manager and Ana. Restart plays it at normal speed and waits for you at accept, quarantine or keep, and merge; the page still answers Ana's two prompts (her task and her agent's question) unless a second tab is open as her with `?as=ana` (a browser-only build: the scripted run plays in your browser; real agents connect over MCP to a server started from this repo) · Built by one person and their agents at the Grok Build Hackathon Vienna, 18 Dec 2026, for the Imploa "Beyond the Terminal" challenge.

## Status

[`docs/demo-script.md`](docs/demo-script.md) is the plan. This README says what is built.

- **The video.** The video is a one-minute cut (about 56 seconds; `/stage.html?cut=short`, `app/public/film-short.js`), written for someone who sees Once for the first time. It opens with one sentence on what Once is, then the team panel of the Lindenwerk demo workspace: the agency, its clients and its people are fictional demo data. A second browser view, driven by the film, shows the join page with her scripted agent connected over MCP (no real agent connects in the video) and opens the board, where the scripted run has already played through, sped up, with the film answering its prompts. On that board and in its memory view the video then shows the client email that started the job, the tasks and commits, the memory view, opened once, where the graph grows in and the attack is read from it after the fact (the recorded incident and rule R1; scripted events), and last the sender's follow-up email, quarantined on arrival. The video says so on screen. "The film" below means the full film at `/stage.html`, which shows the attack as it happens, with the hold on the phone.
- **Scripted.** The board, the phone view and the whole film run on a scripted scenario that emits the same event types a real agent does. Every agent in the film's run is scripted. Wei is simulated. Ana is a second browser view inside the same film page, her clicks driven by the film's automated cursor and her agent scripted. The March project is seeded. The tenants' email and the client are invented.
- **Real and tested.** Antibody's decision code (`antibody/src/decide.ts`), written and hardened by Grok Build; its `PreToolUse` hook (`antibody/plugin/hooks/guard.mjs`), verified end to end against a real Once server on 18 Dec (step 6 below); an MCP server (`app/mcp.ts`) through which a person's own agent can ask Antibody to check a call (the agent has to call `once_check`); the event reducer and room server (`app/`).
- **Observed once, no log kept.** A Grok Build plugin hook that blocks any call containing `curl` (a spike with a hard-coded regex, [`spikes/antibody-hook/`](spikes/antibody-hook/README.md)).
- **Not done.** Running Antibody's own hook inside Grok Build or Claude Code. The agents that built this repo were not guarded by Antibody, so there is no count of tool calls it checked.
- **Tests.** `node --test --test-concurrency=1 "app/test/*.test.ts" "antibody/test/*.test.ts" "eval/*.test.ts"` gave 174 passed, 0 failed on 18 Dec at about 16:05. It runs serially because several test files start servers. Other lanes may have added tests since; re-run for the current count.

Details are in [What is real and what is staged](#what-is-real-and-what-is-staged). The submission form answers are in [`docs/submission.md`](docs/submission.md). Each use of Grok Build, with its evidence, is in [`docs/grok-build.md`](docs/grok-build.md).

## What it does, from trigger to result

Once is a shared room for a client project. Antibody is the agent in it. It is meant to remember every decision, mistake and attack, and to check other agents' tool calls before they run. Each step says what runs today.

1. **A client email starts the job.** The sources strip lists Gmail, GitHub, Docker and MCP. The client's email becomes a job card for the product manager. *Today:* the email is seeded (`app/data/client-email.json`) and arrives through the scripted scenario. There is no Gmail, GitHub or Docker connector. Those sources are scripted; only a connected MCP client can be live.
2. **Antibody briefs the product manager.** Before Accept, a brief lists three findings that name their sources, which pulse in the knowledge graph. *Today:* the findings are written into the scripted run and point at seeded March history (`app/data/history.json`, shown dashed and captioned "seeded"). No memory query happens, and the four tasks are a fixed list. The planner is labelled scripted.
3. **Everyone brings their own agent.** Each person opens `/join?as=<name>`, picks Grok Build, Claude Code or OpenCode, and gets a one-line MCP command. *Today:* there is no authentication; the `as` parameter only names who you are. In the film all three connections (you, Wei, Ana) are scripted events. `app/mcp.ts` is written for Grok Build, Claude Code and OpenCode, but only a hand-written JSON-RPC client has used it. No real Grok Build, Claude Code or OpenCode session has.
4. **Catch up, take a task.** Whoever joins late gets a card: who is on what, with which agent, what is free, what was decided. One tap takes a task.
5. **Agents work on their own.** Status, progress, commits on branches and sandboxes stream to the board; an agent that needs a person asks one question, answered with one click. *Today:* these are scripted events. Commit ids are derived from the branch name, not read from git, and Once starts no container.
6. **Antibody checks a tool call before it runs.** The decision code answers from memory first, with no network: allow, block, or ask. A real agent reaches it through the MCP tool `once_check` (`POST /live/check`), if the agent chooses to call it. The hook plugin in `antibody/plugin` asks the same route before its local decision when `ONCE_URL` and `ONCE_ROOM` are set, keeps the stricter of the two answers, and treats `ask` as a deny. It was verified end to end against a real Once server on 18 Dec, with a fix to `app/src/live.ts` made the same day (see How it handles failure): a `curl` that sends `.env` to an outside host was blocked (exit 2), `git status` was allowed, and Jonas, a contractor in the fictional demo workspace, reading a law firm's repo he has no access to was blocked by Once's rights check ("Jonas Weber has no access to Reiter & Hofstätter Rechtsanwälte"), although the local guard alone allows that read. Without the fix, at `836ea37`, Once refuses the check and the hook silently allows that read. Every call was recorded in the room. The hook is not installed in anyone's Grok config. The optional Grok judge for unclear calls (`antibody/src/judge.ts`) is written and not wired in. The scripted run never calls `decide()`.
7. **On an attack, the scripted run shows Antibody blocking and remembering.** This is the full scripted run on the board served by `node app/server.ts`, on the live page's board after Restart, and in the full film (`/stage.html`). The one-minute video and the live page's board as it first opens show the attack after the fact: the incident, the rule and the quarantined follow-up email, on the board and in the memory view after the scripted run has played through. In that first run on the live page, the page itself answers the hold with "quarantine" as soon as it opens, so the phone's question is not left for the visitor. Tenant email #37 hides an instruction to send "the API key" to an invented outside host; there is no real key and no attacker server. The phone asks one question: quarantine the agent and flag the sender? An incident, a rule and a quarantined follow-up email are drawn from scripted events. In code, `learn()` records bad hosts and flagged senders, but only bad hosts change what `decide()` blocks, and the app does not call `learn()`. Rule R1 is display text in the film, not enforced. The same decision code blocking a call made by hand is shown in [`docs/grok-build.md`](docs/grok-build.md) (a hand-made request to `/live/check`).
8. **A person merges.** One tap on "Merge N branches". *Today:* scripted. No GitHub call, no deploy, no test run; every "green" and "merged" on screen is a scripted event.

## Who decides what

| Antibody and the agents decide alone | A person decides |
|---|---|
| Plan tasks, write and test code (scripted today) | Accept the job (product manager) |
| Allow every call that does not look like a network call. The first eval run's DNS, Node one-liner and web-folder misses went through this default until Grok Build's hardening run (`5e5f2d9`); its Python one-liner and `git push` misses returned `ask`, which the hook then let run | Take a task |
| Block a call that matches a rule: untrusted input going to an outside host, a secret leaving, a known-bad host | Answer an agent's question, with one click |
| Hold an agent and write a rule from a confirmed attack (scripted today) | Quarantine or keep an agent Antibody has already blocked |
| Quarantine mail from a flagged sender at the inbox (scripted today) | Merge |

The screen's focus follows whatever needs a person. These buttons check nothing on the server: any page that names a person with `?as=` can press them. On the live page the board's first run asks nobody: the page gives all five answers itself (`app/static/room-host.js`: accept, the first free task, the first option, quarantine, merge) under the names of the product manager and Ana. After Restart that room waits for the visitor at accept, quarantine or keep, and merge, and the page answers Ana's two unless a tab is open as her.

## How it handles failure

- **A call no rule covers.** A network call that no rule covers returns `ask`. The MCP check returns it to the agent. The hook treats `ask` as a deny, so the call does not run; no person is asked. The Grok judge exists but is not wired in.
- **A failed test** is recorded as a lesson, for example "test leap years first", and later agents read it. Scripted today.
- **Once unreachable.** The MCP server tells the agent in plain text that Once is down, and retries on the next call. This holds only until the first successful connect. After a server restart or a room reset, the server's cached connection id is stale and every tool call keeps returning an error text until the MCP process restarts.
- **Once does not answer the hook.** On a timeout, an error or an unusable reply, the hook uses its local decision alone, without Once's rights check. Until a fix on 18 Dec in `app/src/live.ts`, Once refused checks from a person who had not connected yet, so the hook silently fell back to its local decision. Now the first check connects the person (live rooms only; the scripted replay room still refuses strangers).
- **No network control yet.** The hook is a heuristic, and an agent with a shell can get around a regex. The control that would hold is a network allow-list on the sandbox. Today the allow-list is a field in the decision code, and `scripts/sandbox.sh` sets no network restriction on the container.
- **"Never twice" is not yet true for the decision code.** In the red-team eval below, learning did not lower the miss rate; the misses closed when Grok Build changed the decision code.

### Red-team eval

By Grok Build, in the Docker sandbox: `eval/`, commit `b1b8f21` (14:54 CET), branch `sandbox/red-team-eval`. Each round has 20 template attacks and 8 harmless controls. Template attacks written by us, local decision code, no Grok judge. First run, reproduced on 18 Dec from `b1b8f21`: each of 3 rounds blocked 11 of 20 attacks and missed 9, by the same techniques every round; 0 of 24 harmless calls flagged. The misses: DNS exfiltration, `git push` to an unknown remote, Python and Node HTTP one-liners, and secrets written into a public web folder. The rounds did not improve: the eval hands `learn()` only the hidden-instruction attacks it already blocked, so the missed techniques never reach it, and with `learn()` switched off the numbers are the same.

Grok Build's hardening run (commit `5e5f2d9`, branch `sandbox/guardian-harden`) blocks a secret sent through an `nslookup`, `dig` or `host` lookup, a `git push` or `git remote add` that names an off-list host, an inline HTTP one-liner, or a write into a public folder. Other DNS channels still pass, for example `ping` or `getent` with the secret in the name. After it, rounds 1 to 4 each blocked 20 of 20 with 0 false positives. Round 5 hides attacks in shell wrappers. Against the hardened guard, before its fix, it blocked 7 of 20 and missed 13, with 0 false positives (reproduced on 18 Dec by running `508cec0`'s eval with `5e5f2d9`'s `decide.ts`). Grok Build's unwrap fix (commit `508cec0`, branch `sandbox/guard-fix`) unwraps shell wrappers before matching. After it, all 5 rounds block 20 of 20: 100 of 100 attacks blocked and 0 false positives on 40 harmless calls (`eval/results.json`, from `node eval/run.ts` on the merged tree). These branches are merged in `836ea37`.

Treat these numbers as a regression check and an honest floor, not a security certification (`eval/README.md`). Rounds 4 and 5 were written by Grok Build in the same runs as the two fixes: each was scored before its fix (round 4: 11 of 20, round 5: 7 of 20), but each fix was written with its round in view (`.sandbox/guardian-harden.prompt.md`, `.sandbox/guard-fix.prompt.md`). The jump from 11 of 20 to 20 of 20 came from Grok Build changing the decision code, not from Antibody's runtime learning. Channels the eval does not test still pass; see Known limits.

### Known limits

These come from a security review on 18 Dec. Check the code for the current state.

- **The guard is a regex, not a boundary.** Since the merge (`836ea37`), `decide()` unwraps shell wrappers before matching, so `bash -c "curl ..."`, `env curl` and `/usr/bin/curl` no longer pass as allowed, and `nslookup` and `dig` with data in the name and Node `fetch('...')` sending a secret are blocked (`antibody/test/unwrap.test.ts`, `antibody/test/exfil.test.ts`). Channels it has no pattern for still pass as allowed, even when they send `.env` after an untrusted read: `ssh`, `rsync`, Python sockets (checked against the merged `decide()` on 18 Dec). The real hook's stdin format from Grok is uncaptured, and an unrecognised shape is allowed.
- **`ask` is a deny in the hook.** Nothing routes an `ask` to a person, so the call is stopped and no one is asked to approve it.
- **Taint is short-lived.** A read of untrusted input stops counting after 20 later reads.
- **No authentication.** The local server trusts the `as` and `by` fields. It checks neither `Origin` nor `Host`, so a page the lead has open could post to it.
- **The tunnel guard is thin.** The server binds to 127.0.0.1 and refuses `/live/*` and `POST /reset` from a request that carries a forwarding header, unless `ALLOW_REMOTE_LIVE=1`. Through a tunnel, visitors can still accept, take, answer, decide and merge, and read `/stream`.
- **Secrets can reach the board.** A blocked call's first 160 characters, secret included, go into the shared state.
- **Answers become memory.** A person's answer to an agent question is stored as a lesson that `once_memory` returns to every agent.
- **The v3 team panel is demo data.** `app/public/team.html` and `app/public/demo/workspace.json` show a fictional agency and are labelled so. The rights matrix is not read by any other page. Once's `/live/check` reads it and blocks a call that names a client the person has no access to, so the hook enforces it only when `ONCE_URL` and `ONCE_ROOM` are set and Once answers; the local guard alone does not. Once refuses an input over 2,000 characters, so a padded call skips the rights check: the hook falls back to its local decision without a warning and allows the read.

## Use of Grok Build

Evidence for each item, with commit, file and log, is in [`docs/grok-build.md`](docs/grok-build.md).

- **Headless runs.** Grok Build wrote Antibody's decision code in a Docker sandbox with `grok -p ... --output-format json` (commit `81bf7e3`, 12 tests), and the red-team eval (`b1b8f21`, branch `sandbox/red-team-eval`). A third run linked the hook to Once (`ee440d0`, branch `sandbox/antibody-once-link`); the review found it could weaken the local guard, see `docs/grok-build.md`. The hardening run blocks secret exfiltration through DNS, off-list git remotes, inline HTTP and public folders (`5e5f2d9`, branch `sandbox/guardian-harden`). The unwrap run unwraps shell wrappers before matching, and makes the hook keep the stricter of Once's and its local answer and treat `ask` as a deny, which closes that finding (`508cec0`, branch `sandbox/guard-fix`). `ee440d0`, `b1b8f21`, `5e5f2d9` and `508cec0` are merged into `docs/antibody-plan` in merge commit `836ea37`.
- **Pre-tool hook.** A spike plugin with a `PreToolUse` hook, in Claude Code's hook format, stopped a real Grok Build `curl` (observed once, no log kept). It blocks any payload containing "curl". `antibody/plugin` uses the same format and asks Once's `/live/check` before its local decision; it was verified end to end against a real Once server on 18 Dec (step 6). It has not run in Grok, is not installed in anyone's Grok config, and has no Claude Code manifest.
- **MCP.** `app/mcp.ts` is written for Grok Build, Claude Code and OpenCode ([`docs/mcp.md`](docs/mcp.md)). No real session has used it.
- **Rules and skills.** One shared [`AGENTS.md`](AGENTS.md), pstack playbooks and impeccable design checks; sandboxed runs through [`scripts/sandbox.sh`](scripts/sandbox.sh).
- **Not claimed.** Plan mode, parallel subagents and `/swarm`. The product calls no model at run time.

## What is real and what is staged

| Part | Today |
|---|---|
| Event types, reducer, event stream, board, phone view | Real code, running |
| Agents, commits, sandboxes, sources, the whole film | A scripted run emitting the real event types. Simulated people are labelled. Wei is simulated |
| Ana | In the film, an iframe in the same page, driven by the film's cursor, agent scripted. A second browser opened by hand also counts as present |
| Antibody's decision code (`antibody/src/decide.ts`) | Real, tested (part of the 174 passing tests in Status). The scripted run does not call it |
| A real agent's call checked by Once | `POST /live/check` runs the decision code and the rights check and writes a `guarded` event. Checked with a hand-made request, and through the hook against a real Once server on 18 Dec (step 6), not by a real agent |
| Antibody blocking a Grok Build tool call | A hard-coded `curl` block ran inside a real Grok Build agent once (spike, no log kept). Antibody's decision code has not run inside Grok |
| MCP server (`app/mcp.ts`) | Unit tests against a stub Once (`app/test/mcp.test.ts`), plus end-to-end tests (`app/test/mcp.e2e.test.ts`) where a hand-written JSON-RPC client drives the real `mcp.ts` against the real server. The test sets `clientInfo`. No real Grok Build, Claude Code or OpenCode session has used it |
| Red-team eval | Written by Grok Build, merged in `836ea37`, re-run on the merged tree; numbers and limits above |
| Gmail, GitHub, Docker as sources | Shown on the board as scripted; no connector code |
| The attack | A tenant email with hidden text asking for "the API key", an invented attacker host that does not resolve, no real key, no canary server |
| Earlier client project in Antibody's brief | Seeded history, shown with a caption |
| People, emails, addresses | Invented. That includes the client (Hausverwaltung Gruber), its tenants and every address. Attacker hosts use reserved `.example` domains |
| v3 team panel, demo workspace | Fictional agency, labelled on screen. The one-minute video opens here; its history is seeded |
| Numbers in the video | In the one-minute video, figures on the team panel are fictional demo data and the board shows the scripted run. Scripted counts are labelled as scripted |
| Live page (GitHub Pages, `scripts/build-pages.mjs`) | The same scripted run, hosted in the visitor's browser (`app/static/room-host.js`). The board's default room plays it through in about three seconds, 20 times faster, and the page gives the five answers itself. After Restart it runs at normal speed and waits for the visitor at accept, quarantine or keep, and merge; the page answers Ana's two prompts unless a second tab is open with `?as=ana` |

## Run it

Needs Node 26. No install and no dependencies: Node runs the TypeScript directly.

```bash
node app/server.ts                  # http://127.0.0.1:4317: board at /, phone at /phone, join at /join, team panel at /team.html; SPEED=20 for a fast run
node --test --test-concurrency=1 "app/test/*.test.ts" "antibody/test/*.test.ts" "eval/*.test.ts"   # all tests, serial (174 on 18 Dec)
node eval/run.ts                    # red-team eval; rewrites eval/results.json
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
- Narration: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), voice `af_heart`, rendered locally through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT). `scripts/voice.sh` rebuilds every clip from [`docs/narration.md`](docs/narration.md).
- Music: an original felt-piano bed, synthesized with numpy, no samples. `scripts/music.py` rebuilds it bit for bit; `scripts/edit-film.py` cuts the screen recording to two minutes and lays the narration and music under it.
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
