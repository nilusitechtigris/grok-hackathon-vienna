# Grok Build Hackathon Vienna: team repo

Our shared starting point for 18 Dec 2026. Everyone works from the same agent rules, skills and tools, so Grok, Claude and Cursor behave the same for every teammate.

**Start here: [`docs/demo-script.md`](docs/demo-script.md).** We build backwards from the 3-minute demo, and a feature that isn't in it doesn't get built.
**Plan on one page:** [`docs/competition-winner-framework.html`](docs/competition-winner-framework.html) · **Details:** [`docs/team-playbook.md`](docs/team-playbook.md)

## Setup (5 minutes)

```bash
git clone <this repo> && cd <repo>
scripts/setup.sh
cp env.example .env.local     # fill in keys on Friday; this file is git-ignored
```

Then open `claude` in the repo once, trust the folder and accept the pstack plugin install.

## What's in here for the agents

| | What | Where |
|---|---|---|
| Rules | One brief every agent reads: goal, hard rules, which skill when, team lanes | [`AGENTS.md`](AGENTS.md) (`CLAUDE.md` imports it) |
| pstack v1.0.0 | Workflows that make agents plan, verify and stay small: `/poteto-mode`, `/architect`, `/thermos`, `/deslop`, `/unslop`, `/blast-radius` | Plugin, pinned in `.claude/settings.json`; Grok via `scripts/setup.sh` |
| impeccable 4.13.16 | Design skill and slop detector: `/impeccable critique`, `polish`, `audit`; a hook checks every UI edit | Vendored in `.claude/` (Claude Code) and `.cursor/` (Grok Build) |
| Guardrails | Secret files denied to agents, secret scan in CI, design-slop annotations on PRs | `.claude/settings.json`, `.github/workflows/guard.yml` |
| Memory | Decisions with the reason for each, so nobody re-argues them after a break | [`docs/decisions.md`](docs/decisions.md) |

## Commands

```bash
uv run --env-file .env.local smoke/smoke_xai.py   # check the xAI key, list the models it unlocks
npx impeccable@4.13.16 detect docs/               # design-slop scan
gitleaks git -v .                                 # secret scan before any push
scripts/sandbox.sh fix-board grok                 # Grok + pstack in Docker; work returns as branch sandbox/fix-board
```

## Credits

[pstack](https://github.com/michael-denyer/pstack-claude) (MIT), ported from Lauren Tan's [pstack for Cursor](https://github.com/cursor/plugins/tree/main/pstack). [impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0) by Paul Bakaus.
