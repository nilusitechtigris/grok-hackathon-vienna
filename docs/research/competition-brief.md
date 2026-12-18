# Competition brief: what actually wins

Researched 18 Dec 2026, morning. Each fact links to its source. Anything we infer is marked **inferred**.

## How we are scored

Judges **score remotely**, from our submission and not from a stage pitch. The submission form's demo question says: "A 2-minute video (Loom or YouTube) or a live URL. Judges score remotely, so this is what they see of your demo." ([submission fields](https://github.com/Julian-AT/cursor-hackathon/blob/main/src/lib/submission/fields.ts))

The official criteria, each scored 1–10 by several judges and averaged ([criteria.ts](https://github.com/Julian-AT/cursor-hackathon/blob/main/src/lib/judging/criteria.ts)):

| Weight | Criterion | The judge's prompt |
|---|---|---|
| **30%** | Agent capability | How much real work the agent does on its own, and how well it's built |
| **25%** | Usefulness & impact | Would someone use this next week? How big is the problem? |
| 15% | Use of Grok Build | How well the team used Grok Build to build it |
| 15% | Creativity | An original idea, or a fresh take on a known one |
| 15% | Demo & pitch | Clear story, working demo, honest about limits |

The demo itself is only 15%. It is also the only window onto the other 85%, so it has to *show* autonomy, usefulness and Grok Build.

## What judges read

The form at [cursoraustria.com/submit](https://www.cursoraustria.com) asks for a GitHub sign-in, a **public** repo, and these fields ([fields.ts](https://github.com/Julian-AT/cursor-hackathon/blob/main/src/lib/submission/fields.ts)):

- Name (60 characters) and a **one-liner (140 characters): "the first sentence a judge reads"**.
- Track: exactly one of Open, Mazed, Imploa: Beyond the Terminal, or Crypto. Every team also competes for 1st place ([tracks.ts](https://github.com/Julian-AT/cursor-hackathon/blob/main/src/lib/tracks.ts)).
- "What does it do, and how does it work?" (1,000 characters), the demo link, and notes.
- **5–6 questions an AI writes from our packed repo** ([generate.ts](https://github.com/Julian-AT/cursor-hackathon/blob/main/src/lib/submission/generate.ts)). Two or three are about the agent: what it does "from trigger to result", which decisions it makes alone, its tools and models, "how it handles failures or bad output", and "where a human stays in the loop". Three are about Grok Build: plan mode, parallel subagents, AGENTS.md and skills, MCP servers, hooks, and headless runs. The prompt tells the model to "point at concrete things in the repo", so our README, AGENTS.md and agent code are read and quoted. The form can be edited until 18:00.

## Prizes

From the [Luma event page](https://luma.com/spacexai-vienna) and the [team1 hub](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w):

| Prize | Amount | Asks for |
|---|---|---|
| 1st place (SpaceXSI) | €1,500 | "the best overall AI agent" |
| Mazed challenge | €1,000 + €500 credits | a voice or video call agent powered by Mazed |
| **Imploa: Beyond the Terminal** | €1,000 | "the best shared workspace where a team and their AI coding agents run a client project together, no terminal needed" |
| Crypto challenge | €500 | the best project in the crypto space |

## Who judges

16 judges ([Judges.tsx](https://github.com/Julian-AT/cursor-hackathon/blob/main/src/components/sites/verity/Judges.tsx)), mostly founders and builders. They include Parahelp (AI support agents), Olostep (a sponsor), Softermii (a software agency), a YC W27 cybersecurity founder, Recurrent Research, Arcus Labs, datAInsights, TU Wien and WU Wien. **Inferred:** they will spot a mocked demo, and they reward working agents with honest limits.

## Who Imploa is

From [imploa.ai](https://imploa.ai): an AI implementation partner for family businesses and the Mittelstand in DACH, based in Freiburg and founded in 2026. Clients include Swiss Life, Lavazza Professional and GMM Pfaudler. Their process runs **potential workshop → pilot ("one process, real data, clear KPIs", usually live after 4 weeks) → rollout → operation**. They build voice, email and document agents, with EU hosting. **Inferred:** their pain is running many client pilots at once with a small team, and keeping the client in the loop without a terminal.

## Rules that limit preparation

- "The core functionality must be developed during the hackathon. Existing libraries, frameworks, and APIs may be used." ([team1 hub](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w)). So we prepare research, scripts and tooling, not product code.
- Teams of up to 4, locked at 12:00. Build 12:00–18:00. Judging 18:00–19:30. Winners and demos 19:30–20:30.
- Credits on site: all Grok models, Grok Build, Grok Bot, Mazed. "Spend them all."

## Imploa's challenge brief (from the challenge page, 18 Dec)

Summary of the official text, with their words in quotes:

- **Their picture of success:** a small team where each person builds one function with their own agent (their example mixes Grok Build, Claude Code and OpenCode). Every task shows who is on it, which agent, and a status: done, in progress, "needs input", up next. When an agent asks a question, a teammate answers "with one click in the interface, and the agent continues". "Anyone who opens the project sees at a glance who is working on which function, with which agent, and where help is needed."
- **Their example scenario:** a property manager's shared mailbox: connect the mailbox, sort incoming tenant emails, draft replies from the knowledge base, test with 50 real tenant emails.
- **Their build tips:** fake it first with a mock agent that emits events, then make it real. "Treat an agent as a stream of events, not as a terminal": status, progress, question and done are enough to start. Show waiting states clearly. Test with two laptops or two browsers side by side.
- **What a strong demo shows:** two people on two laptops, one shared project, live; an agent asks a question and a teammate answers it from the interface; every task shows who, which agent and live status; at least one real coding agent connected, not only mock data.
- **Their starter prompt** wasn't captured (the page's code block hadn't loaded). Copy it from the challenge page before relying on it.
