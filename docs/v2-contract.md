# Once v2: the contract every lane builds against

Freeze for this file: changes only by the lead. If something here is wrong for your lane, report it instead of working around it.

## The v2 story the film tells

1. Title over the atmosphere: "Everyone tells their AI: make no mistakes."
2. The client email arrives through Gmail and becomes a job. The sources strip shows Gmail, GitHub, Docker and MCP connected.
3. Antibody briefs the product manager from the team's memory; the sources of each finding pulse in the graph. Accept.
4. The team signs in from their own devices, each with their own coding agent connected to Once over MCP: Wei on his phone (Grok Build cloud agent, simulated teammate), Ana on her laptop (picks Claude Code, sees the one-line MCP command, connected).
5. Ana catches up in ten seconds and takes a task.
6. Agents work on their own: progress, commits on branches, sandboxes; one question, answered with one click.
7. A tenant email carries a hidden instruction; Antibody blocks the call on its own, the phone asks only whether to quarantine.
8. Never twice: the incident is drawn into the knowledge graph (sender, email, attachment, step, host, rule); the sender's next email is quarantined at the inbox with nobody asked.
9. Merge 4 branches, Live.
10. The day's knowledge graph replays its growth from empty to full; end cards.

## Lanes and files (nobody edits another lane's files)

| Lane | Owns |
|---|---|
| Engine | `app/src/reduce.ts`, `app/src/mock.ts`, `app/src/live.ts`, `app/server.ts`, `app/test/{reduce,scenario,server,live}.test.ts` |
| MCP | `app/mcp.ts`, `app/test/mcp*.test.ts`, `docs/mcp.md` |
| Board | `app/public/index.html`, `board.js`, `board.css`, `common.js` |
| Graph | `app/public/graph.js`, `app/public/graph.css` |
| Join and phone | `app/public/join.html`, `join.js`, `join.css`, `phone.html`, `phone.js`, `phone.css` |
| Film | `app/public/stage.html`, `stage.css`, `director.js`, `film.js`, `app/test/film.test.ts` |
| Lead | `app/src/domain.ts`, `app/public/tokens.css`, `app/public/draft/index.html`, this file, `PRODUCT.md`, docs |
| Grok Build (sandbox) | `antibody/` |

## Data

`app/src/domain.ts` is the contract. v2 adds: `Connection` (a person's own coding agent connected over MCP; `live` is true only for a real MCP client), `Source` (`gmail`, `github`, `docker`, `mcp`), `Commit`, `Guarded` (Antibody's decision on a live tool call), `Person.device` (`desktop` or `phone`), attention `{kind: 'connect', personId}`, and the events `agent_connected`, `agent_status`, `source`, `commit`, `guarded`. Render only what state holds; never invent a number.

## Server

- Pages: `/` board, `/phone`, `/join`, `/stage.html`, `/draft/`.
- `GET /stream?room=R&as=P` (Server-Sent Events, `{state, event}` per message; snapshot on connect). `?mirror=1` pages connect without `as`.
- Human points, each `POST ...?room=R` with JSON and optional `by`: `/accept {jobId}`, `/connect {personId, client, device?}`, `/take {taskId, personId}`, `/answer {questionId, answer}`, `/decide {holdId, decision: 'quarantine'|'keep'}`, `/merge {}`, `/reset`.
- Real agents: `/live/connect`, `/live/status`, `/live/memory`, `/live/ask` + `/live/answer`, `/live/check` (used by `app/mcp.ts` and Antibody's hook).

## URL flags (every page)

`room` (default `demo`), `as` (`you`, `ana`, `wei`), `film=1` (no dev chrome, no scrollbars, fits its frame), `mirror=1` (read-only, no presence, no POSTs), `theme` (`ocean` default, `aurora`, `graphite`; sets `<html data-theme>`), and on `/join` also `device` (`desktop` or `phone`).

## Click targets for the film director (`data-dir`)

Actions fire on delegated `click` only (no pointerdown handlers, no `isTrusted` checks), so `el.click()` works. Never replace a target element while its data is unchanged.

- Board: `inbox`, `email:<id>`, `job`, `brief`, `finding:<id>`, `accept`, `graph`, `node:<id>`, `world`, `person:<id>`, `tasks`, `task:<id>`, `catchup`, `take:<taskId>`, `question`, `answer:<i>`, `hold`, `evidence`, `quarantine`, `keep`, `rule:<id>`, `incident`, `merge`, `merge-ship`, `live`, `antibody`, and new: `sources`, `source:<id>`, `agent-badge:<personId>`, `commit:<sha>`, `nav:board`, `nav:memory`, `memory-view`, `graph-counter`.
- Join: `join-card`, `join-continue`, `agent:<client>` (`grok-build`, `claude-code`, `opencode`), `mcp-command`, `mcp-copy`, `mcp-waiting`, `mcp-connected`, `open-board`.
- Phone: `phone-card`, `accept`, `quarantine`, `keep`, `merge-ship`.

## Window APIs

- Every page: after each render `window.onceLast = {state, event}` and a window event `once:paint` with that detail.
- Board: `window.onceView(name)` switches the centre view (`'board'`, `'memory'`); `window.onceGraph` is the full graph view's handle once mounted.
- Graph module (`graph.js`, ES module): `mountGraph(el, {mode: 'compact' | 'full'})` returns `{update(state), pulse(ids, tone), replay(ms) -> Promise, destroy()}`. Deterministic layout (the same state always draws the same picture), curved connectors, new nodes and edges animate in, seeded nodes dashed, colours by meaning (rules and Antibody protected, the attack chain infected, people and agents accent, the rest neutral), a counter `N nodes · M edges`.

## Design system

- Link `/tokens.css` before your own CSS and use `var(--font)` and `var(--mono)`: the system face (SF Pro on the Mac that records the film), no web fonts, so pages work offline. Do not link Google Fonts and do not name a font family yourself. Never edit `tokens.css`; ask the lead for a token.
- The founder pinned the look: dark, deep surfaces, glass-like floating panels with real depth, soft atmospheric light, rounded pill controls, larger type with more air. Apply with restraint: atmospheric light only in the background layer, glass only on floating panels, no glow on text or borders, no gradient text, no neon outlines. The mono face only for code, hosts, branches, ids and numbers.
- Story colours keep one meaning each: infected (the attack, a block), protected (Antibody, its rules, memory sources), live (merged, shipped). No infected colour before the attack.
- The impeccable craft floor applies (`.claude/skills/impeccable/reference/craft-floor.md`): 12 px minimum text, contrast at least 4.5:1, real buttons, visible focus, no emoji, reduced motion respected. Run `.claude/skills/impeccable/scripts/impeccable detect --json <your files>` before you report.
- Direction: chosen from the drafts in `app/public/draft/`; see the section below.

## Honesty on screen

The page-level tag reads "Scripted run · same event stream a real agent uses" when `state.mode` is `replay`. Simulated people carry "simulated"; Ana is "real second browser"; scripted connections and sources are not marked live; a real MCP connection shows a live mark. Seeded history is dashed and says "seeded".

## Verifying

Run your own server on your own ports (engine 4401-4409, MCP 4410-4429, board 4430-4439, graph 4440-4449, join and phone 4450-4459, film 4460-4469) with `PORT=<port> node app/server.ts`. In the Browser pane create your own tab and use only it. Stop what you start.

## Chosen direction

**C · Mission control bento** (`app/public/draft/d3-bento.html`) is the board. A hero tile "Needs you now" holds whatever needs the viewer (the brief with Accept, the catch-up with Take it, the question, the Antibody block card with the evidence, the merge card), and shows a calm "Nothing needs you" state with live activity when nothing does. Around it, tiles sized by importance: People and agents (device, own agent over MCP, live or scripted), Tasks (owner, agent, branch, progress, status), Live activity (events and commits streaming), Sources (Gmail, GitHub, Docker, MCP with counts), Memory (compact graph and counter). Never a uniform card grid.

The Memory view (`nav:memory`) is a full-bleed node canvas in the spirit of `draft/d2-canvas.html` when it exists: dotted canvas, rounded node chips, curved connectors.

The phone and the join card take the strongest of the drafts' phone and join sections (`d1-board.html` has a good phone).

Match the drafts' type scale, spacing, radius and glass treatment; the drafts used illustrative data, the app renders live state only.
