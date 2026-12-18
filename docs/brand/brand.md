# Once brand, draft 2

A draft to review in five minutes, not a brand book. Change anything; keep it consistent.

## Name and lines

| Use | Text |
|---|---|
| Product name | Once: the wordmark in the system font, semibold, with the Once mark (`once-mark.svg`): an open loop that stops at a dot before it repeats. App icon and favicon: `once-app-icon.svg` |
| Agent name | Antibody, the learning and guarding agent inside Once. The Y mark is its avatar |
| Title (form name field, video end card) | Once: never the same mistake twice |
| The joke | Make mistakes. Just never the same one twice. |
| Antibody's line | Never fooled twice. |
| Subtitle (form one-liner, README top) | A shared workspace for a team, its client and their coding agents. Antibody checks tool calls before they run and keeps a memory of attacks. |
| Video hook (spoken) | This is my phone. One of my AI agents just got hacked, by an email. |
| Memory beat (spoken) | Everyone tells their AI: make no mistakes. We say: make them once. |
| Video close (spoken) | AI voice: Make mistakes. Just never the same one twice. Then the founder: Built today by one person and their agents. This is Once. |

"Never fooled twice" means the same trick. New attacks can still get through: in the red-team eval (`eval/results.json`, branch `sandbox/red-team-eval`) each round blocked 11 of 20 and missed the same 9. The README says so; the film does not show the eval unless an end card is added.

## Personality

Calm, exact, a little dry. A good immune system doesn't panic: it notices, contains, remembers. We sound like the colleague who quietly caught the problem, not like a security vendor.

- Say: blocked, quarantined, learned, remembered, merged, live.
- Never say: military-grade, AI-powered, revolutionary, seamless, unleash, bulletproof, "the first". Never claim a swarm, a first, or a protection the code does not do.
- Numbers are always real, from a run. Unknown ones stay in [brackets] until they are.

## The mark

[`antibody-mark.svg`](antibody-mark.svg) is **Antibody's** avatar, not the product logo: a Y, the shape of a real antibody. Once itself is a plain wordmark. Two arms that catch, one stem that holds. It's drawn as lines with rounded ends, in one colour (`currentColor`), so it works at 16 px as a favicon and at 160 px on the end card.

Avoid the security clichés: no shields, padlocks, skulls, hooded hackers, green terminal text, or glowing circuits.

## Colour

Two themes, one system. Neutrals carry everything. Three story colours each mean exactly one thing and appear only when that thing happens.

**Superseded by v2 (below).** The first draft of the product UI took cues from Imploa AI's product style: white panels on a soft grey page, near-black text, grey status chips, a black chip only for "needs your attention", a left sidebar grouped into sections, round icon badges on list rows, and a numbered event timeline in the right panel. The Imploa team saw it at the event and said OK in person on 18 Dec. No written record has arrived. The current UI is the v2 dark glass look and is Once's own. **Never use their name or logo, and never present Once as their product.** The table below is the v1 palette.

| Role | Hex | Means |
|---|---|---|
| Page | `#f6f5f2` | Behind the panels |
| Surface | `#ffffff` | Panels, cards, rows |
| Line | `#e6e4df` | Borders, dividers |
| Ink | `#1b1b19` | Main text, the "needs input" chip |
| Muted text | `#5f5d56` | Secondary text (6.6:1 on white) |
| Chip | `#efeee9` | Neutral status chips, with ink text |
| Coral | `#b93d1f` text, `#fbe7e1` tint | Infected, blocked, danger |
| Teal | `#0b6b52` text, `#dcf2ea` tint | Protected, rule, immune |
| Gold | `#f2c45f` fill, `#1a1406` text | Merged, live, shipped (fill only, never gold text on white) |

**The video frame, overlays and end card: dark.** They frame the light product, so it pops.

| Role | Hex |
|---|---|
| Ground | `#0c0c0b` |
| Text | `#ecebe6` |
| Muted text | `#a8a69e` |
| Coral / teal / gold | `#ff8f73` / `#5fd0b2` / `#f2c45f` |

**Patterns worth borrowing:** a numbered timeline per task for an agent's events (status → progress → question → done), and one list of tasks with a status chip and a time per row.

**Positioning:** "Concept: how Once and its Antibody agent could fit a platform like Imploa's." Say it in the video and the README. Never present it as Imploa's own product, and never use their name or logo in the UI.

**README credit:** "An early draft of the UI took cues from Imploa AI's product style, shown to the Imploa team at the event. The current look is Once's own. Once is not an Imploa product." Restore any "used with permission" wording only once a written OK is kept in the repo.

## Type

- **The system face** (SF Pro on the recording Mac, Segoe UI on Windows), set in `app/public/tokens.css`, for everything people read: 400, 500, 600. No web fonts load.
- **The system mono** only for code, file names, hosts, logs and measured numbers. Never as decoration.
- Headings in sentence case. Tabular numbers for clocks, times and costs.

## Video

- Subtitles: white on 80% black, in a bottom band that never covers the product.
- Overlays (clock, scripted-agents tag): small, white on black, in a top band. The clock runs at a constant 8× real time in the scripted run.
- Real sounds only (the buzz, the tap). No stock music. One second of silence before the attack.
- End card: the title, three plain sentences, the scripted counts labelled as scripted, the QR. Add the red-team misses if the end card is extended. No stat tiles.

## Where it shows

The room UI, the README header, the favicon and the live URL's preview image, the video end card, and the form's name and one-liner. The storyboard artifact used the v1 colour and type system.

## v2 direction (from the founder, 18 Dec, after v1)

- **Much more modern UI.** Keep the story colours' meaning (infected, protected, live), but the palette may move cooler and more modern, like the reference boards: dark, deep surfaces, glass-like floating panels with real depth, soft light rather than flat fills, rounded pill controls, larger type with more air.
- **Ideas from the references worth taking:** named live cursors for teammates and agents on the board (the room becomes visibly multiplayer), the memory graph as a node canvas with curved connectors, floating panels over an atmospheric background.
- **Video:** the app floats on top of an atmospheric background image that matches it (for example a deep blue glow horizon), not on a flat black frame.
- Explore 2 or 3 directions side by side before choosing; keep contrast and the honesty tags intact.

## v2 visual system (built, 18 Dec afternoon)

- **Tokens:** `app/public/tokens.css` is the single source. Three palettes on one switch (`?theme=` or `<html data-theme>`): ocean (deep navy with a blue horizon glow, default), aurora (near-black with violet), graphite (neutral dark). Story colours keep their meaning in every palette: infected `#ff7a7a`, protected `#45e0b8`, live `#ffcb5c`.
- **Type:** the system face (SF Pro on the Mac that records the film, Segoe UI on Windows) for everything people read, the system mono only for code, hosts, branches, ids and numbers. This replaces IBM Plex; no Geist or Google Fonts is loaded. impeccable's guide recommends system stacks for operating surfaces, flags Geist as overused, and system fonts load offline.
- **Surfaces:** floating glass panels on an atmospheric background; light pill for the primary button; pills for chips.
- **Layout:** the board is the "Mission control bento" draft (`app/public/draft/d3-bento.html`): a hero tile for whatever needs you now, tiles sized by importance. The Memory view is a full node canvas.
- **Film:** the app floats above a deep blue horizon drawn in CSS, SVG and canvas (no image files).
- **Drafts:** `app/public/draft/index.html` is the canvas with all three directions (Figma's MCP limit was used up, so it runs locally).

