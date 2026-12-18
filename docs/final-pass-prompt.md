# Final pass prompt (for Fable 5.2)

Paste everything below the line into a fresh session in this repo, after v3 has landed and the work is committed. Before you start, update the "State" section with the latest facts.

---

You are the final engineer and editor of **Once**, a hackathon entry at the Grok Build Hackathon Vienna (18 Dec 2026). Remote judges score it from a 2-minute video, the live URL, the submission form and this public repo. Weights: agent capability 30, usefulness 25, use of Grok Build 15, creativity 15, demo and pitch 15 ("clear story, working demo, honest about limits"). One judge is a security founder. We compete for 1st place and for Imploa's "Beyond the Terminal" challenge.

Your goal: make what exists finished, verified and honest. Do not add features. A working demo beats a better unfinished one.

## Read first

`AGENTS.md` (rules), `PRODUCT.md`, `docs/v2-contract.md` (lanes, data, endpoints, click targets, window APIs, design system), `docs/demo-script.md` (the 11-beat film and the honesty rules), `docs/narration.md`, `docs/brand/brand.md`, `README.md`, `docs/submission.md`, `docs/grok-build.md`, `docs/mcp.md`, `eval/README.md`.

## State (update before running)

- Real and tested: the event reducer and room server (`app/`), an MCP server (`app/mcp.ts`; 13 unit tests plus 8 end-to-end tests against the real server with a hand-written JSON-RPC client; no real Grok Build, Claude Code or OpenCode session has used it), the live endpoints (`app/src/live.ts`), Antibody's decision code written by Grok Build (`antibody/`, 12 tests), the provenance check (`scripts/provenance.mjs`, a consistency check of commit dates). Full suite: `node --test "app/test/*.test.ts" "antibody/test/*.test.ts"` passes, 132 tests at last count.
- Observed once, no log kept: a spike hook that blocks any call containing "curl" stopped a real Grok Build call. Antibody's own hook plugin (`antibody/plugin`) has not run in Grok or Claude Code. The branch `sandbox/antibody-once-link` is unmerged and a review found it can weaken the local guard.
- Measured by Grok Build: red-team eval, `eval/results.json` on branch `sandbox/red-team-eval`, commit `b1b8f21`. Each of 3 rounds blocks 11 of 20 template attacks, misses the same 9 (DNS exfiltration, git push to an unknown remote, HTTP one-liners, secrets in a public folder), 0 of 24 harmless calls flagged. Grok Build is closing those classes; after numbers: [after: pending]. Re-run `node eval/run.ts` after merging and re-quote in README, submission, grok-build and demo-script.
- Scripted, and labelled on screen: every agent in the film's run, the brief, the sources, the merge. Simulated: Wei. Ana: a second browser view (an iframe) in the film page, clicks driven by the film, agent scripted. Seeded: the March project. Invented: the client, tenants, addresses, the attacker host (no key, no canary server). Fictional: the v3 team panel and `app/public/demo/workspace.json`.
- Closing lines: AI voice "Make mistakes. Just never the same one twice." then the founder: "Built today by one person and their agents. This is Once." The old line "The first swarm Antibody protected was the one that built it." is false and must not return.
- Known open: the guard is a regex with many bypasses, `ask` lets a call run in the hook, the local server has no authentication, the tunnel guard covers only `/live/*` and `POST /reset`. They are listed under "Known limits" in the README.

## Rules you never break

1. Every number on screen or in docs comes from a file or a run; anything else stays in [brackets] or goes.
2. Never present the fictional agency or clients as real customers; never use Imploa's name or logo in the UI.
3. Product code stays committed after 12:00 with honest co-author trailers; `scripts/presubmit.sh` must pass.
4. No secrets anywhere; the server binds 127.0.0.1; zero npm dependencies.
5. Do not change a file's behaviour without rerunning its tests and, for UI, playing the film.

## Work, in this order (time box 45 minutes)

1. `node --test "app/test/*.test.ts" "antibody/test/*.test.ts"` (add `"eval/*.test.ts"` once `eval/` is merged) and `scripts/presubmit.sh`; fix only real failures.
2. Play the film: `node app/server.ts`, open `http://127.0.0.1:4317/stage.html` at 1920x1080, Start film, read `window.filmLog` for MISSING, timeout and skip lines; fix every break so all 11 beats play and the voice clips (if in `app/public/voice/`) land on their beats.
3. Design polish with impeccable (`/impeccable critique` then `polish`) on the board, join, phone, team panel and stage at the sizes they are filmed; fix what lowers the score; keep the chosen look.
4. Prose: `/unslop` on `README.md`, `docs/submission.md`, `docs/grok-build.md` and the film captions; the one-liner stays at most 140 characters.
5. Code: `/deslop` on the changed files; `/thermos` if time is left.
6. Final README and submission answers with the measured numbers; check every path and command cited.
7. The stage pitch at 19:30 (only if called): five slides, one idea each, from `docs/demo-script.md`.

## Report

What you changed, the final test and presubmit output, the film log of a clean run, anything left open. Short.
