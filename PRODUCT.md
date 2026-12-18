# Product
<!-- impeccable:product-schema 1 -->

Written on 18 Dec 2026 from decisions the founder confirmed during the hackathon (see `docs/decisions.md`, `docs/demo-script.md`, `docs/brand/brand.md`).

## Platform
web

## Users
- **Developers on a small client team**, often in different time zones, each working with their own coding agent (Grok Build, Claude Code, OpenCode). They join a project from a laptop or a phone and want to see at a glance who is on what, with which agent, and what needs them.
- **The product manager** who receives the client's request, accepts the job, answers the few questions that need a human, and merges.
- **The client** (for example a property manager), who only sends an email and later sees progress in plain words.
- **Hackathon judges** watching a 2-minute video and opening the live URL: founders and engineers, one of them a security founder.

## Product Purpose
Once is a shared workspace where a team, its client and a swarm of AI coding agents run a client project together, beyond the terminal. Antibody is one agent inside Once: it notes every decision, mistake and attack, checks every other agent's tool call before it runs, and makes sure nothing happens twice. Success means agents do the work on their own and people step in only at a few points: accept the job, take a task, answer a question, quarantine or keep an agent Antibody has already blocked, merge and ship.

## Positioning
"Make mistakes. Just never the same one twice." Other agent workspaces show what agents do; Once remembers it. Antibody's memory is meant to be a knowledge graph of decisions, mistakes and attacks that every agent of every vendor reads before it acts (in the film the graph is scripted and seeded), and its guard is meant to sit in front of every tool call. Today a person's own agent reaches it only if the agent calls the MCP tool `once_check`; Antibody's hook plugin is written and unit-tested but not installed in Grok.

## Operating Context
- The plan: a client email (Gmail shared inbox) starts the job; work lands in git branches and pull requests (GitHub); agents run in Docker sandboxes; each person's coding agent connects to Once as an MCP server. Today only the MCP server exists; the email, branches, merge and sandboxes are scripted.
- Team members join from different devices and time zones; the screen's focus follows whatever needs a person.
- The demo is a scripted run on the same event stream a real agent uses, and it says so on screen. Every agent in it is scripted; Wei is simulated; Ana is a second browser view driven by the film.

## Capabilities and Constraints
- Every agent action is a typed event; one pure reducer turns the stream into room state, streamed to every screen (`app/src/domain.ts`, `app/src/reduce.ts`).
- Zero npm dependencies, Node 26 runs TypeScript directly, the server binds to 127.0.0.1.
- Honesty is binding: numbers on screen are real or shown in [brackets]; scripted agents, simulated teammates, seeded history and our own attacker are labelled.
- Never present Once as Imploa's product; never use Imploa's name or logo.

## Brand Commitments
- Names: **Once** (product) and **Antibody** (its learning and guarding agent). Title "Once: never the same mistake twice". Antibody's line "Never fooled twice", which means the same trick: the red-team eval shows new tricks still get through.
- Marks: `docs/brand/once-mark.svg` (an open loop that stops at a dot) and `docs/brand/antibody-mark.svg` (a Y, Antibody's avatar).
- Voice: calm, exact, a little dry. Never "AI-powered", "seamless", "revolutionary", "the first", and never claim a swarm, a protection or a first the code does not back.
- Story colours each mean one thing: infected (attack, block), protected (Antibody, rule), live (merged, shipped).

## Evidence on Hand
- Real and tested: Antibody's decision code, written by Grok Build, with 12 passing tests (`antibody/`); an MCP server with 13 unit and 8 end-to-end tests (`app/mcp.ts`); 132 tests passed in all when this was written.
- Observed once, no log kept: a spike hook that blocks any call containing "curl" stopped a real Grok Build call (`spikes/antibody-hook/`). Antibody's own hook has not run in Grok.
- Measured by Grok Build (`eval/results.json` on branch `sandbox/red-team-eval`, `b1b8f21`): 11 of 20 template attacks blocked per round, the same 9 missed, 0 of 24 harmless calls flagged. After the hardening run: [after: pending].
- Seed content (invented, attacker hosts on `.example`): `app/data/`. The v3 team panel and `app/public/demo/workspace.json` are a fictional agency.
- Not measured: tool calls checked during our own build (Antibody did not guard it). Do not invent a count.

## Product Principles
- Show, don't tell: status is colour, chips, avatars and movement, not paragraphs.
- Agents act on their own; ask a person only when a decision is theirs.
- Every claim on screen is backed by state or labelled as staged.
