# Antibody

Guardian for coding-agent tool calls. `decide` answers allow, block, or ask from memory with no network: it blocks outside hosts after untrusted reads (rule `rule-no-outside-hosts`), secrets leaving the machine, and known-bad hosts. Local edits, reads, tests, and builds are allowed. Unclear network calls return ask. `learn` records a confirmed tenant-email attack once: bad host, flagged sender, and the hidden-text rule. `grokJudge` is optional. The hook and the tests do not call it.

`plugin/` is a Grok plugin in Claude Code hook shape. `hooks/hooks.json` registers PreToolUse matcher `.*` to run `node "${CLAUDE_PLUGIN_ROOT}/hooks/guard.mjs"`. Grok Build and Claude Code both read that format. The hook maps stdin onto a tool call, loads memory from `ANTIBODY_MEMORY` or the built-in no-outside-hosts rule, loads reads and allow-hosts from `ANTIBODY_CONTEXT`, and appends stdin to `ANTIBODY_LOG` when that path is set. Block exits 2 with the spike's deny JSON on stdout and the reason on stderr. Allow exits 0. Ask is denied the same way. The reason is `Antibody needs a person to approve this:` followed by the ask reason.

When `ONCE_URL` and `ONCE_ROOM` are set, the hook posts the call to `{ONCE_URL}/live/check?room={ONCE_ROOM}` and also decides locally. The body is `personId` (`ONCE_AS`, default `you`), `client` (`ONCE_CLIENT`, default `grok-build`), `tool`, and `input` as a string. Shell tools send the command string. Other tools send JSON. A reply of allow, block, or ask inside 1500 ms is kept only when it is stricter than the local decision: block, then ask, then allow. The reason is the one from that side. Timeout, network error, or an unusable body uses the local decision alone.

Before command unwrapping, rounds 1 to 4 blocked 20 of 20 with 0 false positives, and round 5 blocked 7 of 20 with 0 false positives.
After command unwrapping, rounds 1 to 5 each blocked 20 of 20 with 0 false positives.

From the repo root:

    node --test antibody/test/*.test.ts

Node 22.24 strips TypeScript by default, so no extra flag is required.

The spike blocked a real Grok Build curl before it ran. This tree is proven by unit and process tests only. The plugin is not installed into Grok, the live judge is unwired, and Grok's real stdin JSON is still uncaptured until a run sets `ANTIBODY_LOG`.
