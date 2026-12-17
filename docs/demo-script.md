# Demo script: this file is the spec

We build backwards from the 3 minutes on stage. Every task names the beat it serves. If no beat needs it, we don't build it. To add something, change a beat here first and tell the team.

**Status: DRAFT**, based on the Client Room working concept. At 12:00, lock the product sentence and rewrite this file before writing any code. After 16:30 only the wording changes, never the beats.

## The closing sentence

> _One sentence the judges repeat at dinner, then the URL._ Draft: "Your team and its agents run a client project in one browser tab: brief in, working preview out, no terminal."

## Run sheet (3:00)

| Time | Beat | What the judges see | What must work | Fallback if it fails live |
|---|---|---|---|---|
| 0:00–0:20 | **The pain** | Title screen with the URL and a QR code. One line: "Imploa runs client projects every day, and every one starts in a terminal." | Public URL, QR code | The backup video |
| 0:20–0:50 | **A judge brings the brief** | A judge scans the QR code and types or picks a brief on their phone. It appears live on the big screen. | Phone join page, live sync to the room | A "use sample brief" button with seeded data |
| 0:50–1:30 | **The planner agent** | The brief becomes a task board with acceptance criteria, streaming in. | Grok planner, task board | A cached plan for the sample brief |
| 1:30–2:15 | **A coding agent ships** | An agent takes a task in a Daytona sandbox, and a live preview URL opens. | Coding agent, Daytona sandbox, preview URL | A pre-recorded clip of this beat |
| 2:15–2:40 | **Recovery** | A test fails, or the judge rejects a change from their phone. The agent fixes it, red to green. | Iterate loop with feedback from the browser | Show the recovery from the rehearsal trace |
| 2:40–3:00 | **Proof and close** | A Langfuse trace panel with each agent's steps, time and cost. The judge's phone gets their preview link to keep. The closing sentence and the URL. | Trace panel, keepsake link | A screenshot of the trace |

## Build list (from the beats)

**Must**, or there is no demo: public URL, room page, task board, Grok planner, one coding agent in Daytona, preview URL, trace panel.
**Should**, the wow: the judge's phone as input, the recovery loop, the keepsake link.
**Could**, only if ahead at 15:30: nothing yet. Add here only with a beat that needs it.

## Not building

Login and accounts, settings, more than one client scenario, more than one sandbox template, a custom design system, mobile layouts beyond the phone join page.

## Rehearsal log

Rehearse three times before 17:00. Record the real duration and what broke.

| Time | Run | Duration | What broke | Fixed? |
|---|---|---|---|---|
| | 1 | | | |
| | 2 | | | |
| | 3 | | | |
