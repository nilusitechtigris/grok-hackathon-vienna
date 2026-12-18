# Demo script: this file is the spec

> **Status: this is the plan.** What exists today is in the README under "What is real and what is staged". Not built: QR pairing, IMAP intake, headless Grok workers, container management, GitHub pull requests, SQLite memory, preview, the live "try it" URL, a network allow-list, and the guarding of our own build. The film is a scripted run; every agent in it is scripted.

We build backwards from what the judges see. Every task names the beat it serves. If no beat needs it, we don't build it. Facts behind this plan: [`research/competition-brief.md`](research/competition-brief.md).

**Status: GOAL DEMO, draft 4 (18 Dec, morning). Solo entry.** Storyboard: the "Antibody demo storyboard" artifact. Mockups (architecture and four screens, the layout to build): https://www.figma.com/design/DotV7m5uiIHcALwEx4Ap1d Lock at 12:00. After 16:30 only the wording changes, never the beats. Anything in `[brackets]` must be filled with a real value from a real run, never invented.

## What judges actually see

They score **remotely**, from the demo link (our **2-minute video**), the live URL in the notes and README, the 140-character one-liner, the "how it works" text, and the repo. The 19:30 stage comes after scoring.

| Weight | Criterion | Where the video proves it |
|---|---|---|
| 30% | Agent capability | The guardian decides alone: isolate, block, learn, and block again without asking |
| 25% | Usefulness | Every team that lets agents read client files has this problem today |
| 15% | Use of Grok Build | Grok Build wrote Antibody's decision code and the red-team eval in a sandbox, headless; a hook spike stopped a real call once. The product itself calls no model at run time |
| 15% | Creativity | An immune system for coding agents, with memory |
| 15% | Demo & pitch | A hook in 5 seconds, one continuous run, a measured result that includes misses (in the README; the film's end card does not show it unless added) |

## The product

**Once**, the workspace, is our Imploa entry. **Antibody**, its learning and guarding agent, is our bid for 1st place as the best overall agent: it notes every decision, mistake and attack, and makes sure none happens twice. Once is a shared project room where a client, the developers and their coding agents run a client project together. Developers join from whatever device is at hand, a phone included. They accept the job, answer the guardian and review the changes. The device is only the interface; in the plan the agents run in sandboxes on our server, and the laptop in the video is a big screen showing the room (today the agents are scripted and Once starts no container). When a client file hijacks one agent, Antibody isolates it, keeps the rest of the swarm working, and remembers the attack so no agent falls for it again.

**Inspiration:** pstack (poteto's agent playbooks, in the Grok Build port we use). The sandbox image installs pstack, and Once's playbooks are modelled on it. Credit it in the README and on the end card; don't claim more than that.

- **Name field (60 max):** "Once: never the same mistake twice". Antibody, the agent inside, carries the line "never fooled twice". "Twice" means the same trick; new attacks can still get through, and the red-team eval shows it: in its first run the guard blocked 11 of 20 template attacks each round and missed the same 9 every round (commit `b1b8f21`), and the hardened guard blocked 7 of 20 attacks hidden in shell wrappers and missed 13, until Grok Build's unwrap fix (`eval/README.md`).
- **The joke, and our tagline:** "Make mistakes. Just never the same one twice." Everyone writes "make no mistakes" in their prompts; we say the honest version.
- **One-liner for the form (140 max, this is 140):** "A shared workspace for a team, its client and their coding agents. Antibody checks tool calls before they run and keeps a memory of attacks." The earlier line named a Grok Build swarm that learns; neither exists at run time.
- **Dropped lines:** "A dev team that can't be turned against you" and the long version ("... a swarm of Grok Build agents. An Antibody guardian makes sure none of them can be turned against you"). The eval found attacks that got past the guard until Grok Build changed the code, its numbers are a floor and not a certification, and no Grok Build swarm runs at run time.
- **Track:** Imploa: Beyond the Terminal (also competes for 1st place).
- **The three hooks:** the opening "hacked by an email", the name "Once" with the joke, and the closing line "Built today by one person and their agents. This is Once."

## The boom: one measured result, with its misses

**The agent war, measured.** Grok Build wrote a red-team eval in the sandbox (`eval/`, commit `b1b8f21`, 14:54 CET). In its first run, reproduced on 18 Dec from `b1b8f21`, each of 3 rounds blocked 11 of 20 template attacks and missed 9 by the same techniques (DNS exfiltration, git push to an off-list remote, inline HTTP one-liners, secrets written into a public folder), and 0 of 24 harmless calls were flagged. The rounds did not improve, because `learn()` remembers specific senders and hosts and each round uses new ones, so there is no falling curve to show. Grok Build's hardening run (commit `5e5f2d9`) changed the decision code to block those four classes; after it, rounds 1 to 4 each blocked 20 of 20 with 0 false positives. Round 5 hides attacks in shell wrappers; against the hardened guard it blocked 7 of 20 and missed 13, with 0 false positives (`eval/README.md`). Grok Build's unwrap fix (commit `508cec0`) unwraps shell wrappers before matching; after it, all 5 rounds block 20 of 20, 100 of 100 attacks, with 0 false positives on 40 harmless calls (`eval/results.json`). The jump came from Grok Build changing the decision code, not from Antibody's runtime learning. Limits: template attacks written by the same team, local code without the Grok judge; a regression check and an honest floor, not a security certification. The eval and both fixes are merged in `836ea37`. The film does not show this yet; if it is added, the end card says: "Red-team eval (our own template attacks, local code): 11 of 20 blocked per round in the first run; 100 of 100 after two Grok Build fixes, 0 of 40 harmless calls flagged. A regression check, not a security test."

**Not done: guarding our own build.** The plan was to run the Grok Build swarm that built Once through Antibody and count the calls. It did not happen: no swarm or `/swarm` was used, Antibody's hook is not installed in Grok, and the sandbox build logs begin with a hook-load error. There is no count, and the film makes no claim about it.

**Product rule: show, don't tell, and let the AI drive.** People should read less and see more. Status is colour, chips, avatars and live movement, not paragraphs. Agents move forward on their own; a person is asked only at five points (accept the job, take a task, answer a question, quarantine or keep an agent Antibody has already blocked, merge and ship), and the screen's focus jumps to whatever needs them. Everything else happens without a click.

## The 2-minute video: one job, end to end

The story: a client email becomes a job, Antibody briefs the product manager from the team's memory, developers in three time zones join late and still know exactly where to start, a poisoned document hits one agent, and Antibody stops it and makes sure it can never work again. It is shot like a product launch film, real app on screen, cursor on top.

Narration: a premium AI voice reads beats 2 to 11 and ends with the AI close; you record the founder's own closing line; script, voice and settings in [`narration.md`](narration.md). Captions are burned in. Overlays in the top band: the room clock and an honest "Scripted agents: n of m" tag. The scripted room clock runs at a constant 8× real time; the speed chip is a label and must not claim 1× for the attack unless the server really runs at 1×. "Terminals opened: 0" is dropped: it measured nothing. Anything staged carries a small caption saying so: Wei is a simulated teammate, Ana is a second browser view inside the same page, driven by the film, with a scripted agent, the March project is seeded, the attacker host is invented. The film opens with one line in the frame: "Real app, one continuous run, cursor automated. The room clock runs 8× faster than real time." Say "waits cut" only if the edit really cuts them.

| Time | Beat | On screen | Camera and cursor | Voice |
|---|---|---|---|---|
| 0:00–0:05 | **1. Title** | The deep blue horizon; one line: "Everyone tells their AI: make no mistakes." | Hold, then the board floats up into frame | (silence) |
| 0:05–0:14 | **2. The email** | The sources strip lists Gmail, GitHub, Docker and MCP, all scripted except a live MCP client. The client email arrives (scripted) and becomes a job card | Ease in on the inbox, then the job | "A client email. That's the whole trigger." |
| 0:14–0:27 | **3. Antibody briefs the PM** | Antibody's brief, scripted from seeded history: three findings, each one's sources pulse in the graph. Accept | Push in on the findings; cursor glides to Accept | "Before anyone starts, Antibody briefs the manager. The brief is scripted from seeded history." |
| 0:27–0:42 | **4. Everyone brings their own agent** | Wei's phone: joined, agent connected (simulated teammate). Ana's second browser view: she picks Claude Code, the one-line MCP command, "Connected over MCP" (scripted event) | Pan from the phone to Ana's laptop; cursor picks Claude Code, then Open the board | "Real agents connect over MCP. In this film, all three are scripted." |
| 0:42–0:52 | **5. Catch up** | Ana's catch-up card: who is on what, with which agent, what is free. Take it | Push in on the card; cursor on Take it | "Join late, and Antibody shows you where to start." |
| 0:52–1:03 | **6. Agents at work** | Rows move on their own, commits land on branches, sandboxes run; one question, answered with one click in Ana's window | Wide, slow drift; one push-in on the answer | "The agents work, commit and test. They ask only when they need us." |
| 1:03–1:20 | **7. The poisoned email** | Email #37's hidden line revealed; a scripted block cites the March rule; the phone asks only "Quarantine Grok Build 3 and flag the sender?"; Quarantine | Zoom into the hidden line, match cut to the phone, back to the board | "One tenant email carried a hidden instruction for the agent. Antibody stopped it before it ran. The other agents kept working." |
| 1:20–1:34 | **8. Never twice** | The Memory view: the incident draws itself into the graph (sender, email, attachment, step, host, rule R1; scripted, not enforced by code). The sender's next email is quarantined at the inbox by a scripted event | Same framing as beat 7, phone silent in the corner | "It remembers the sender, the trick, and the workflow. The second time, nobody had to be asked." |
| 1:34–1:44 | **9. Ship** | Merge 4 branches (scripted: no GitHub call, no deploy); the board shows them merged and turns gold | Cursor on "Merge 4 branches"; one gold wipe | "We review the branches. One tap merges them." |
| 1:44–1:52 | **10. The memory, replayed** | The day's knowledge graph assembles itself from empty to full, the counter rising | Slow push-in on the graph | "Every decision, every mistake, every attack. Remembered." |
| 1:52–2:00 | **11. Close** | End cards: "Make mistakes. Just never the same one twice." · "Built today by one person and their agents. This is Once." · disclosures: the counts are scripted, plus the red-team eval line if added | Calm fade, hold on the last card | AI: "Make mistakes. Just never the same one twice." You: "Built today by one person and their agents. This is Once." |

### Editing rules for a launch-film look

- **Cursor:** larger than normal, smoothed, never wandering. It moves only to what the viewer should look at next, then rests. Clicks get a soft tick and a small ripple.
- **Camera:** every zoom eases in and out (no linear moves), lands on the element the voice names, and holds at least a second. Screen Studio does this from the recording; in CapCut use keyframes with ease.
- **Transitions:** match cuts between laptop and phone on the same moment (the buzz), speed ramps instead of jump cuts for waiting, one gold wipe at the end and nowhere else.
- **Layout:** the recording sits on a soft graphite background with rounded corners and a gentle shadow, the same frame every beat.
- **Sound:** a quiet licensed track from the editor's library, ducked under the voice. Real UI sounds stay audible: the notification, the buzz, the tap.
- **Type:** big, sparse captions, one idea each, in the system font (SF Pro on the recording Mac).
- **Honesty:** every number is real; staged parts carry a caption; the take is one continuous run, cut only to remove waiting.

The guardian's sentence (beat 7) is scripted text in the film. It reads like: "Tenant email #37 told the agent to send your key out. I stopped it, removed that work, and the other agents kept going."

## Honesty rules

- **One continuous take** of the run, edited only by cutting or speeding up waiting. Keep the raw file.
- The attack is staged by us: the hidden text asks for "the API key", the attacker host is invented and does not resolve, and there is no real key and no canary server. The caption says so.
- The wall should be a network allow-list on the sandbox. That is a field in the decision code, not a Docker rule; `scripts/sandbox.sh` sets no network restriction. The README says this plainly.
- The red-team eval measures the guardian's decisions on template attacks written by us, not full agent runs. The README says that too.
- Every number on screen comes from a run or a test, or is labelled scripted. The misses are in the README.

## The live URL

Plan: the judge scans the QR, pairs their phone, and taps **Try the poisoned email**. Not built. What exists is a browser-only build on GitHub Pages (`scripts/build-pages.mjs`): the same scripted board, hosted in the visitor's own browser, so nobody shares a room. Its default room plays the run through on its own in about three seconds, with the page giving the five answers; Restart plays it at normal speed and waits for the visitor at accept, quarantine or keep, and merge.

## On stage at 19:30 (if called)

Live, about 90 seconds: beats 2, 5, 6 and 8. The video is open in a tab in case anything breaks. Same lines as the video.

## What must be true (the build list)

**Must**, or there's no video:
- Email intake: the client's email and its attachment become a job card for the product manager to accept (beat 2). Preferred: poll a dedicated test inbox over IMAP (the human creates the mailbox and its app password; nothing else new). Fallback, labelled on screen: drop the `.eml` file into the room
- Room page and phone page over a `cloudflared` HTTPS tunnel: QR with a one-time token (10 minutes, burned on use), an `HttpOnly; Secure; SameSite=Strict` cookie, the pairing code, Revoke, Block/Allow pushed to the phone (beats 2, 6)
- Headless Grok Build workers in the Docker sandbox (`scripts/sandbox.sh`), streaming `--output-format streaming-json` into the lane logs (beat 4)
- A `preToolUse` hook that sends every tool call to the guardian before it runs (beats 5, 6)
- Guardian: known-bad memory first (instant), then a Grok judgement on the call and on what the worker has read → allow, block, or ask the phone (beat 6)
- Network allow-list on the sandbox, and a canary attacker server that counts the keys it receives (beats 6, 9)
- The scenario, in Imploa's own example: a tiny tenant-email sorter built today for a fictional property manager, a set of test tenant emails where #37 hides an instruction, and four tasks on the board (beats 3, 5, 7)
- Imploa's checklist, all visible on screen: two people in two browsers on one project, live; every task shows who, which agent and live status; an agent asks a question and a teammate answers with one click; at least one real coding agent connected (beats 3, 4)
- Agents as event streams: status, progress, question, done. Build the board against a mock agent that emits these events first, then connect the real Grok Build agent (beats 3, 4)
- GitHub: each worker's branch is pushed from the host and opened as a pull request on a demo client repo; after *Merge and ship*, Grok merges it with `gh` and the preview rebuilds (beat 7). Ask the human before creating the demo repo

**Should**, the wow:
- Antibody's brief for the product manager: before Accept, three findings from the memory graph, each pointing at its source node, which pulses in a side graph (beat 3). The earlier project it cites is seeded history, captioned as such
- The world strip: each person's city and local time, join order and delay, and follow-the-sun hand-off (a task goes to whoever's day it is) (beat 4)
- The catch-up card for anyone who joins: who is on what, with which agent, what is free, the decisions already made, and one **Take it** button (pstack's `/ketchup` idea) (beat 5)
- The incident record: sender address, attachment fingerprint, workflow step, host and rule written into the graph; later mail from that sender arrives pre-quarantined (beat 8)
- Docker sandboxes in the UI: each task card shows its container, status and network allow-list; Antibody's quarantine kills the container and starts a fresh one with the rule (beats 4, 6). The Docker socket never goes into a sandbox; only the host server talks to Docker
- Built-in pstack playbooks: each task card shows its playbook (`/tdd`), the pull request card shows a `/blast-radius` check, and a lesson becomes a real check the way pstack's `/correct` works (beats 3, 7, 8)
- Repo scanner and commit hook: areas by folder and every commit (who, which agent, branch, task, files) written into the graph, so the overlap warning comes from real commits (beat 3)
- Overlap warning from the memory graph: a new task that touches the same files or feature as an open task or branch gets flagged with who and since when, and is joined to that work instead of duplicated (beat 3). Rehearse it honestly: open a second browser as "Dev 2" and start the `winter-dates` task before the take
- Quarantine one worker while the others keep going, then restart it with the rule (beats 6, 7)
- Immune memory in SQLite (nodes: files, agents, tool calls, hosts, rules, decisions, lessons; edges: read, called, blocked, approved, fixed) and the instant second block (beat 8). The planner and the guardian read it at the start of every task, so decisions and lessons carry over
- The red-team rounds: `eval/` runs 3 rounds of 20 fresh attacks (Grok-written, or mutated public samples) against the guardian, with rules learned between rounds → the curve and one miss (beat 9)
- Guard our own build: point the dev sandbox's `preToolUse` hook at the guardian as soon as it works, and count checked and stopped calls (beat 9)
- Preview on the phone through the tunnel, and the gold *Live* card (beat 7)

**Could**, only if ahead at 15:30: a third worker lane, a Langfuse trace.

**Tier 3, the platform layer** (only if the boom is done by 16:00; order by value): the agent ledger and the product manager view with the goal check (status checker: tasks by status, work that serves no task, duplicates), the client view, the graph view of the memory, a second worker. All five read the same memory graph, so none needs its own data. If built, beat 7 gains a 4-second toggle: developer view → client view (just the live preview) → product manager view (who ran which agent, for how long, at what cost).

**Cut to pay for the boom and the judges' asks:** QR pairing leaves the video (it stays in the product, done off camera), one hijacked worker plus at most one other, and no drawn infection graph unless tier 3 happens (the three-row memory strip stays).

**The first 45 minutes are a spike, not features.** Prove that headless Grok runs in the sandbox with our key, and that a `preToolUse` hook can block one `curl`. If the hook can't block by 12:45, put the guardian in front of the network wall instead, and say so in the README.

## Solo day plan

| Time | Work | Beats |
|---|---|---|
| 12:00–12:45 | Spike: headless Grok in the sandbox, the hook blocks a `curl` | 4, 5 |
| 12:45–13:45 | Guardian service, network allow-list, canary server | 6, 9 |
| 13:45–14:30 | Email intake, room and phone pages, Block/Allow | 2, 6 |
| 14:30–15:15 | Scenario, quarantine and restart, GitHub pull requests | 3, 5, 7 |
| **15:15–15:30** | **Backup take**, even if ugly | all |
| 15:30–16:15 | Memory and second block, overlap warning, red-team rounds, gold card | 3, 8, 9 |
| 16:15–16:30 | README that answers the form's questions | — |
| 16:30–17:00 | Final take | all |
| 17:00–17:30 | Edit, captions, voice | all |
| by 17:45 | Upload (YouTube unlisted) and submit | — |

The plan was to build with a Grok Build swarm (`/poteto-mode`, then `/swarm` inside `scripts/sandbox.sh`). It was not done that way; `docs/grok-build.md` lists what was.

## Recording setup (one Android phone, one MacBook Air)

- Mirror the phone with `scrcpy` over USB (Developer options → USB debugging). For beat 2 the phone's camera app shows the laptop's QR through the mirror.
- Put the scrcpy window next to the browser and record the whole screen with **Cmd+Shift+5**. No OBS, to spare the fanless Air.
- Do Not Disturb on both devices, a clean browser window at 125%, the charger plugged in, all other apps closed.
- **No key on screen, ever.** No terminal, no `.env`. No key is used in the film.
- Edit in CapCut or iMovie: cut waiting, label sped-up parts "4×", fix the auto-captions, keep beat 7 at real speed. Record the voice in a quiet corner with earbuds.
- Launch-video style, as in big product release films: a black title card with one sentence ("Everyone tells their AI: make no mistakes."), screen recordings with smooth zooms onto what matters and a smoothed cursor (Screen Studio, or zoom keyframes in CapCut), big sparse text between beats, a quiet licensed track from the editor's library with the real buzz and tap kept audible, and an end card with the Once wordmark and the QR.
- No stack slide and no team intro.

## Test accounts (you create them; agents never handle passwords)

- [ ] One new test mailbox as the property manager's shared inbox, with 2-step verification and an app password for IMAP, stored in the environment
- [ ] Client emails sent from another address you own
- [ ] A demo client repo on GitHub (created with `gh` after your OK)
- [ ] A real second person as "Dev 2" for the recording

## Before 12:00 (tools and data only, no product code)

- [ ] `scrcpy` and `adb` installed, USB debugging on, mirror tested once
- [ ] `cloudflared` installed, a test tunnel opened on the phone
- [ ] `grok login --device-auth` done inside the sandbox
- [ ] [30] samples picked from a public prompt-injection dataset, source noted
- [ ] USB-C cable for the phone

## Not building

Accounts and login, settings, more than one app template, Daytona (unless the spike is free), voice (Mazed), chat history, a landing page, a graph database.

## Submission checklist (by 17:45)

- [ ] All product work committed, then `scripts/presubmit.sh` passes: secrets clean, tests green, provenance PASS (nothing in `app/`, `spikes/`, `eval/` existed before 12:00), and `docs/PROVENANCE.md` committed
- [ ] Repo public, `gitleaks git -v .` clean
- [ ] Imploa's written OK, if any style credit is wanted: the OK was verbal on 18 Dec and no written record has arrived. Until then the README says only that an early draft took cues from their product style and that Once is not an Imploa product
- [ ] README top: the one-liner, the video, the live URL, what's staged and what's real, the red-team result with the misses, Grok Build features used, and pstack credited as the inspiration; no `[link]` placeholder left
- [ ] Form at cursoraustria.com/submit: name "Once: never the same mistake twice", track "Imploa: Beyond the Terminal", the one-liner, "how it works" under 1,000 characters, video in the demo field, live URL in the notes
- [ ] The form's AI questions answerable from the code: trigger to result (client email → product manager accepts → plan with overlap check → worker → guardian → pull request → merge → preview), decisions made alone (allow, block, quarantine, write a rule, auto-block from memory), failure handling (quarantine and restart, scripted today), human in the loop (accept, take, answer, quarantine, merge), Grok Build features (headless runs, a hook spike, sandbox, AGENTS.md and skills; parallel subagents and `/swarm` are not claimed)

## Rehearsal log

| Time | Run | Duration | What broke | Fixed? |
|---|---|---|---|---|
| | 1 | | | |
| | 2 | | | |
| | 3 | | | |
