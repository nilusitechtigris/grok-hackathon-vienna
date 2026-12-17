@AGENTS.md

## Claude Code specifics

- pstack is declared in `.claude/settings.json` (marketplace `michael-denyer/pstack-claude`, pinned to `v1.0.0`). When you first trust this folder, Claude Code offers to install it. Check with `/plugin`.
- impeccable is in `.claude/skills/impeccable`, and its design hook is in `.claude/settings.json`. Don't edit the vendored skill files. To update them, re-copy them from a newer release and log it in `docs/decisions.md`.
