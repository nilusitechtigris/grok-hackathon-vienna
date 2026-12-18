# Antibody

Guardian for coding-agent tool calls. `decide` answers allow, block, or ask from memory with no network: it blocks outside hosts after untrusted reads (rule `rule-no-outside-hosts`), secrets leaving the machine, and known-bad hosts. Local edits, reads, tests, and builds are allowed. Unclear network calls return ask. `learn` records a confirmed tenant-email attack once: bad host, flagged sender, and the hidden-text rule. `grokJudge` is optional. The hook and the tests do not call it.

`plugin/` is a Grok plugin in Claude Code hook shape. `hooks/hooks.json` registers PreToolUse matcher `.*` to run `node "${CLAUDE_PLUGIN_ROOT}/hooks/guard.mjs"`. Grok Build and Claude Code both read that format. The hook maps stdin onto a tool call, loads memory from `ANTIBODY_MEMORY` or the built-in no-outside-hosts rule, loads reads and allow-hosts from `ANTIBODY_CONTEXT`, and appends stdin to `ANTIBODY_LOG` when that path is set. Block exits 2 with the spike's deny JSON on stdout and the reason on stderr. Allow exits 0. Ask exits 0 and prints the reason on stderr.

When `ONCE_URL` and `ONCE_ROOM` are set, the hook posts the call to `{ONCE_URL}/live/check?room={ONCE_ROOM}` before deciding locally. The body is `personId` (`ONCE_AS`, default `you`), `client` (`ONCE_CLIENT`, default `grok-build`), `tool`, and `input` as a string. A reply of allow, block, or ask inside 1500 ms is the decision the team sees. Timeout, network error, or an unusable body falls back to local `decide` with the same exits as before.

From the repo root:

    node --test antibody/test/*.test.ts

Node 22.24 strips TypeScript by default, so no extra flag is required.

The spike blocked a real Grok Build curl before it ran. This tree is proven by unit and process tests only. The plugin is not installed into Grok, the live judge is unwired, and Grok's real stdin JSON is still uncaptured until a run sets `ANTIBODY_LOG`.
