# Spike: Antibody's pre-tool hook in Grok Build

Proven on 18 Dec 2026, 13:3x, with Grok CLI 2.0.21 (model grok-4.7).

- A Grok plugin with `.grok-plugin/plugin.json` and `hooks/hooks.json` in Claude Code's hook format (`PreToolUse`, matcher `.*`, a `node` command using `${CLAUDE_PLUGIN_ROOT}`), installed with `grok plugin install <path> --trust`, runs before Grok's shell tool.
- Asked headlessly (`grok -p ... --output-format json`) to run `curl https://example.com`, Grok reported: "The shell rejected it before `curl` started ... Rejected: Antibody spike: curl is blocked before it runs." The command never ran.
- `guard.mjs` answers with exit code 2, a reason on stderr, and a JSON deny in both the Claude Code and Cursor shapes. Which signal Grok honours is not isolated yet.
- Not captured yet: the exact JSON Grok sends on stdin (the log was written inside Grok's installed copy of the plugin). Next step: log to an absolute path.

The plugin was uninstalled right after the test.
