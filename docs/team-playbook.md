# Team playbook

**Grok Build Hackathon Vienna · Fri 18 Dec 2026 · WU Library & Learning Center · build 12:00–18:00 · teams of up to 4, locked at 12:00**
Tracks: **Best overall agent (€1,500)** and **Imploa "Beyond the Terminal" (€1,000)**

The visual version is [`competition-winner-framework.html`](competition-winner-framework.html).

## Before Friday (each teammate)

1. Clone the repo, then run `scripts/setup.sh`. It checks your tools and installs pstack for Grok Build.
2. Open `claude` in the repo, trust the folder, and accept the pstack plugin install.
3. Turn off model training: Grok Build.app → Privacy Mode on; claude.ai → Privacy → *Help improve Claude* off; grok.com → Data controls → training off.
4. GitHub → Settings → Emails: tick *Keep my email addresses private* and *Block command line pushes that expose my email*.
5. AirDrop receiving off. Turn off notifications while mirroring the screen.

On Friday morning, when the credits arrive:

```bash
cp env.example .env.local        # then fill in XAI_API_KEY
uv run --env-file .env.local smoke/smoke_xai.py
```

## Event-day security rules

1. Lock the screen every time you stand up.
2. Keys live in the Keychain or in `.env.local`, never in tracked files. Never show a key on screen: no `cat .env*` or `env` while you're sharing.
3. Every commit and push gets a secret scan. Keep the repo private until submission, then run `gitleaks git -v .` on the full history before making it public.
4. No "skip permissions" or YOLO agents directly on a laptop. For our own dev agents, use `scripts/sandbox.sh <name>`: Docker, read-only repo, work returns as a branch. For agents inside the product, use Daytona (sponsor tech, and no laptop RAM). Sign in once inside the sandbox with `grok login --device-auth`.
5. An agent that reads the web can pick up injected instructions. Don't give that same agent your shell and your keys without approvals.
6. Public demo URL: `cloudflared tunnel --url http://localhost:3000`, and stop it afterwards. Never bind dev servers to `0.0.0.0`.
7. Keep a phone hotspot ready as backup network.

## Stack quick reference (checked 16 Dec)

- **xAI API**: `https://api.x.ai/v1`, `XAI_API_KEY`, OpenAI-SDK-compatible. The main endpoint is `/v1/responses`; chat/completions still works. SDKs: Python `xai-sdk`, TS `@grok/sdk`, or `ai` + `@ai-sdk/xai`. Server-side tools: `web_search`, `x_search`, code execution, remote MCP. The smoke test shows which models your key unlocks. Realtime voice: `wss://api.x.ai/v1/realtime`.
- **Grok Build programmatically**: `@cursor/sdk` (needs `CURSOR_API_KEY`), or headless `grok -p "…" --output-format streaming-json`. This is the core of a "no terminal" product.
- **Daytona** sandboxes: Python `daytona`, TS `@daytona/sdk`, `DAYTONA_API_KEY`.
- **Langfuse** (EU): `LANGFUSE_BASE_URL=https://cloud.langfuse.com`. In Python, `from langfuse.openai import OpenAI` with `base_url="https://api.x.ai/v1"`.
- **Web data**: Apify MCP `https://mcp.apify.com` · Olostep MCP `https://mcp.olostep.com/mcp`, SDK `olostep`.
- **Python**: use 3.12 via `uv` (Olostep's SDK needs 3.13 or lower). **pnpm 12** blocks dependency build scripts; run `pnpm approve-builds` when it asks.
- **Docs**: docs.grok.com/build/overview · docs.grok.com/developers/quickstart.md · daytona.io/docs · langfuse.com/integrations/model-providers/xai-grok

## Strategy: one project, two prizes

Imploa's track asks for *a shared workspace where a team and their AI coding agents run a client project together, no terminal needed*. Build that workspace so the agents genuinely run on their own, and the same project competes for Best overall agent.

**Working concept: Client Room** (rename freely)

1. The client pastes a brief, an email or call notes into a shared web room.
2. A **planner agent** (Grok + `web_search`) turns it into a live task board with acceptance criteria.
3. **Coding agents** (Grok Build via `@cursor/sdk` or headless `grok`) take tasks. Each one works in its own Daytona sandbox and returns a live preview URL plus a diff or pull request.
4. The team and the client approve, comment or request changes in the browser, and the agent iterates.
5. A **Langfuse trace panel** is the audit trail: what each agent did, its cost and its time.

**What judges reward:** a live end-to-end run in under 3 minutes; the agent recovering from a failed test or a rejected change; traces and cost on screen; one rock-solid happy path.

**Cut ruthlessly:** no login (one shared room link), simple storage (SQLite or JSON), one sandbox template, one client scenario rehearsed three times.

**Lanes for 4:** (1) agent orchestration and Grok, (2) workspace UI, (3) integrations: Daytona, GitHub, Langfuse, (4) demo script, QA, backup video, README.

## The day, hour by hour

| Time | Do |
|---|---|
| 10:00 | Arrive early. Collect credits, fill `.env.local`, run the smoke test, confirm the team. Ask the organizers what may be prepared before 12:00 and how the Imploa track is judged. |
| 12:00 | Build starts. Lock the product sentence in `AGENTS.md`, then **rewrite `docs/demo-script.md` first**: the build list comes from its beats. Fill in the lanes, deploy "hello world" within 30 minutes. |
| 12:30–15:30 | Build the happy path end to end, ugly but working. |
| 15:00 | Show the current loop to a mentor; fix whatever confuses them. |
| 15:30–16:30 | Second agent loop (iterate on feedback), traces panel. |
| 16:30 | **Feature freeze.** Fix bugs on the demo path only. |
| 17:00 | Record the backup demo video. |
| 17:30 | `gitleaks git -v .`, make the repo public, finish the README (what, how, sponsors used, team), submit. |
| 18:00–19:30 | Judging. Demo live, keep the video ready. 19:30 winners. |

## After the event

Revoke or rotate every key (xAI, Langfuse, Daytona, Apify, Olostep, Vercel). Run `gh auth logout` and `vercel logout`.
