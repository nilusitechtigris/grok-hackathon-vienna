# Once over MCP

`app/mcp.ts` is an MCP server (stdio, JSON-RPC 2.0, no dependencies). A person's own coding agent starts it and joins a Once room: the board shows the agent as connected, with its status, and the agent can ask Antibody to check what it is about to do. The check happens only if the agent calls `once_check`; nothing makes it. No real Grok Build, Claude Code or OpenCode session has used this server yet. Only a hand-written JSON-RPC client has.

The server is a thin client of a running Once server. On `initialize` it posts the agent to `/live/connect` and keeps the returned connection id. If Once is not reachable at the first call, the session still works and each tool returns an error text that says so; the next tool call tries to connect again. After a successful connect the connection id is cached for the life of the process: if the server restarts or the room resets, every tool call returns an error text (`unknown connection`) until the MCP process restarts. The agent gets text, not a block, so an agent that treats it as non-fatal proceeds unguarded. Only protocol messages go to stdout, logs go to stderr.

## Add it to your agent

Use the absolute path to this repo's `app/mcp.ts`. Start Once first (`node app/server.ts`).

Grok Build (writes `~/.grok/config.toml`; add `--scope project` for `./.grok/config.toml`):

```bash
grok mcp add once -e ONCE_URL=http://127.0.0.1:4317 -e ONCE_ROOM=demo -e ONCE_AS=you -- node /ABS/PATH/hackathon/app/mcp.ts
grok mcp list-tools once
```

Claude Code (default scope is this project, only for you; add `--scope user` for all projects):

```bash
claude mcp add once -e ONCE_URL=http://127.0.0.1:4317 -e ONCE_ROOM=demo -e ONCE_AS=you -- node /ABS/PATH/hackathon/app/mcp.ts
claude mcp get once
```

OpenCode, in `opencode.json` (format from OpenCode's docs; not run):

```json
{ "mcp": { "once": { "type": "local", "command": ["node", "/ABS/PATH/hackathon/app/mcp.ts"], "environment": { "ONCE_AS": "you" } } } }
```

## Settings

| Flag | Env | Default | Meaning |
|---|---|---|---|
| `--url` | `ONCE_URL` | `http://127.0.0.1:4317` | Where Once runs |
| `--room` | `ONCE_ROOM` | `demo` | Room to join |
| `--as` | `ONCE_AS` | `you` | Person id the agent works for |
| | `ONCE_ASK_MS` | `600000` | How long `once_ask` waits for an answer |

A flag beats its env var. The agent client comes from the MCP `clientInfo.name`, which the agent sets itself: contains `grok` is `grok-build`, `claude` is `claude-code`, `opencode` is `opencode`, anything else is `other`.

## Tools

| Tool | Arguments | What it does | Endpoint |
|---|---|---|---|
| `once_status` | `text`, `task?` | Tells the team what the agent is doing | `POST /live/status` |
| `once_ask` | `question`, `options` (2 to 4) | Asks the person and waits up to 10 minutes; returns the answer, or says there is none yet | `POST /live/ask`, then `GET /live/answer` (each poll holds up to 25 s) |
| `once_memory` | `query?` | Returns what the team decided, learned and blocked, as short text | `GET /live/memory` |
| `once_check` | `tool`, `input` | Asks Antibody before an action; returns `decision` (allow, block or ask), `reason` and `rule` | `POST /live/check` |

Every request carries `?room=`. Bodies carry `personId`, `client` and `connectionId`. `/live/ask` answers `{questionId}`; `GET /live/answer` takes `questionId` and answers `{answer}` once the person has replied, or an empty object while pending.

## Test

```bash
node --test app/test/mcp.test.ts       # 13 tests against a stub HTTP server, no Once needed
node --test app/test/mcp.e2e.test.ts   # 8 tests: the real app/mcp.ts against the real server
```

The end-to-end test starts the real server, spawns `app/mcp.ts` over stdio and drives it with a hand-written JSON-RPC client: initialize, the tool list, a person's answer to `once_ask`, and a block from `once_check`. The test sets `clientInfo.name` itself, so it shows the mapping works, not that a real agent sends that name.
