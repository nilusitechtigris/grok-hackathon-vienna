# Decisions

Newest first. One line each: what, why. Agents append here when they change direction; humans skim it after a break.

| Date | Decision | Why |
|---|---|---|
| 2026-12-17 | `AGENTS.md` is the single agent brief; `CLAUDE.md` imports it | Grok Build, Cursor and Claude Code all read the same rules |
| 2026-12-17 | pstack pinned to `v1.0.0` (michael-denyer/pstack-claude) for Claude Code and Grok Build | Same workflows and versions for every teammate |
| 2026-12-17 | impeccable 4.13.16 vendored in `.claude/` and `.cursor/` with its design hook | Catches design slop on every UI edit, with no install step |
| 2026-12-17 | Personal `PLAYBOOK.md` stays git-ignored; team parts live in `docs/team-playbook.md` | Keeps machine and account details out of a repo that goes public |
