# Parallel task: Fable owns everything you see

For a Claude Code window running Fable 5.2 in `/Users/lab/hackathon`. Paste everything below the line as the first message.

---

You are the design director and front-end lead for the last 50 minutes of a hackathon entry. Two other sessions work in this folder at the same time (the lead, and a session proving real agents), so the file boundaries below are hard rules.

## The project and the stakes

**Once** is a shared workspace where a team, its client and their AI coding agents run a client project, beyond the terminal. **Antibody** is the agent inside Once that checks every other agent's tool call before it runs and remembers attacks, so the same trick fails twice. Tagline: "Make mistakes. Just never the same one twice." We compete today (18 Dec 2026) at the Grok Build Hackathon Vienna for 1st place and for Imploa's "Beyond the Terminal" challenge. Remote judges score a 2-minute video, a live URL, the submission form and this repo: agent capability 30, usefulness 25, use of Grok Build 15, creativity 15, demo and pitch 15 ("clear story, working demo, honest about limits"). The film is recorded from the live app at 16:35, so what you ship by 16:15 is what the judges see.

Read first: `AGENTS.md`, `PRODUCT.md`, `docs/v2-contract.md` (data, endpoints, click targets, window APIs, design system), `docs/demo-script.md` (the film's beats and honesty rules), `docs/narration.md` (the voice clip for each beat), `docs/brand/brand.md`, and the impeccable skill (`.claude/skills/impeccable/SKILL.md`, its `reference/craft-floor.md`, `reference/critique.md`, `reference/polish.md`). Use pstack's `/deslop` on code you change.

## What is on screen today

- The board (`/?room=R&as=you`, bento layout, dark glass, system font): hero tile "Needs you now", sources, people and their agents, tasks with commits, live activity, the Antibody card, the Memory tile and the full Memory view (`graph.js`, a growing knowledge graph with replay).
- The join flow (`/join?as=ana&device=desktop|phone`): continue, pick your own agent, the one-line MCP command, connected.
- The phone (`/phone?as=you`): Antibody's block card with Quarantine and Keep running, accept, merge.
- The v3 Team and rights panel (`/team.html?room=R&as=you`) on the fictional demo workspace (`app/public/demo/workspace.json`, Lindenwerk Software, five clients).
- The film stage (`/stage.html`, 1920x1080): a director plays 11 beats on the live app with a drawn cursor, an eased camera, captions, a deep blue horizon background, end cards, and narration clips from `app/public/voice/` (stand-in Mac voices for now; the founder replaces them with the same file names).
- Everything in the film's run is scripted on the same event stream real agents use, and the screen says so ("Scripted run"). Wei is simulated, Ana is a second view in the film page, the March history is seeded, the attacker host is ours and does not resolve.

## Your territory (only these files)

All of `app/public/` except `app/public/voice/` (the lead's audio clips) and `app/public/demo/workspace.json` (read only), plus `app/test/film.test.ts`. That includes `index.html`, `board.*`, `common.js`, `graph.*`, `join.*`, `phone.*`, `team.*`, `stage.*`, `director.js`, `film.js`, `voice.js` and `tokens.css`. Never edit `app/src/`, `app/server.ts`, `app/mcp.ts`, other tests, `antibody/`, `eval/`, `docs/`, `README.md`, `scripts/` or `spikes/`. If you need a server or engine change, write it in your report for the lead.

Servers: never stop, restart or `/reset` the ones on 4317 and 4318. Run your own with `PORT=4600 SPEED=1 node /Users/lab/hackathon/app/server.ts` in the background; stop it at the end. Browser: create your own tabs and use only those. Tests: `node --test --test-concurrency=1 app/test/film.test.ts` (run the whole suite the same way before you finish).

## The job, in this order

1. **Critique first (10 minutes).** Run impeccable's critique on each surface at the size it is filmed: board at 1280x800 with `?film=1`, join (desktop and phone), phone at 390x844, team panel at 1440x900 and 1280x800, stage at 1920x1080. Score against the craft floor and the chosen direction, and list what most lowers a judge's impression: hierarchy, density, type scale, contrast, alignment, empty or cramped areas, motion, anything that reads as AI-generated.
2. **Polish (25 minutes).** Fix the top issues per surface, keeping the chosen look (bento, dark glass, system font, story colours that each mean one thing). Make the moments the film zooms into flawless: the brief and Accept, the join card with the MCP command, the catch-up with Take it, the question card, the Antibody block card with the evidence and the hidden line, the phone card, the merge card and Live, the Memory view, the team panel. `impeccable detect --json` must return `[]` on every file you change.
3. **The film (15 minutes).** Known issues to fix: beat 8 (never twice) must visibly draw the incident into the graph (switch to the Memory view before the incident event lands, or replay just the incident chain, and pulse it); captions at most 1.5 s behind their action and matching `docs/narration.md`; the Memory view must use the whole canvas; beat 4's close-up must not clip its heading; the camera never hides what the caption talks about. Add one v3 beat `rights` between `ship` and `memory`: the main frame shows the team panel (`/team.html?room=<room>&as=you&film=1`, support `film=1` there), the camera moves from the clients strip to the people and rights, caption "One workspace for every client. Rights for every person and agent.", voice clip `rights.mp3` (already in `app/public/voice/`); then back to the board for the memory replay. Update `app/test/film.test.ts` for the new beat. The team panel's line about Antibody checking rights before every tool call is true only if `app/src/live.ts` checks the workspace rights (search it for `workspace`); if it does not, change the line to "Rights apply to people and to their agents."
4. **Verify.** Play the whole film twice at 1920x1080 against your own server at SPEED=1: every beat in order, no MISSING, TIMEOUT or skip lines in `window.filmLog`, the voice on each beat, the cursor on accept, join-continue, agent:claude-code, open-board, take:t3, answer:0, the phone's quarantine and merge-ship. Screenshot every beat.

## Honesty rules (binding)

Never present the fictional agency or clients as real customers; never use Imploa's name or logo in the UI; no number on screen without a source; scripted, simulated, seeded and staged parts stay labelled on screen; the end card's red-team numbers come from `eval/results.json` (the lead updates them after merging Grok Build's hardening; do not change those numbers yourself).

## Report (short, at 16:15)

What you changed per surface, before and after screenshots described, the two film logs, the test summary, the detector output, and anything you need from the lead.
