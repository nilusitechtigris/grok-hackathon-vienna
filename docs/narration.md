# Narration

The voice-ready script for the 2-minute film, timed to the beats in [`demo-script.md`](demo-script.md) at about 2.4 words per second.

## Voice

| Rank | Voice | Why |
|---|---|---|
| 1 | ElevenLabs Eleven v4, **Alicia** (British RP, female; voice ID `BFd5oBc2DDna33pSi4Gf`) | Calm, precise, least like an advert |
| 2 | ElevenLabs Eleven v4, **Darian** (American, male) or **Wyatt** (American, drier) | Same model; Darian risks the familiar "AI voiceover" feel, so audition Wyatt too |
| 3 | Google AI Studio, Gemini 3.8 Flash TTS, **Charon** | Free, no new account |

Rejected: the sponsors' voices (Mazed Percept-1 is a live call agent, not text-to-speech; the Grok voice did not sound calm enough) and anything cheerful or "announcer".

**Settings (ElevenLabs):** model Eleven v4, English, Stability 0.70, Similarity 0.75, tag `[Quiet, measured narration]` at the start, the whole text in one pass, 2 or 3 takes. **Gemini style line:** "Calm, unhurried, warm but restrained, slightly dry. Even pace. Every sentence ends falling. No excitement."

**Licence:** the free ElevenLabs plan is non-commercial, so none of its files go into the film. The Starter plan includes the commercial licence; check the plan page for its terms and price before buying. You create the account and pay; agents never do.

**Mix:** the AI voice reads beats 2 to 11, ending with "Make mistakes. Just never the same one twice." You record the last line yourself, after it: "Built today by one person and their agents. This is Once." Keep your take only if it sounds as calm and clean as the AI take after noise reduction.

**Credit line (end card):** "Narration: AI voice (ElevenLabs Eleven v4, Alicia). Last line spoken by [your name]."

**Captions and clips must match this file.** The film's captions (`app/public/film.js`) and these clips say the same words. Beats 2 to 9 are a scripted run; the film's captions mark it. The three clips changed on 18 Dec (`brief`, `team`, `ship`) and `close-you` must be re-recorded.

## Text for the voice (v2)

```
[Quiet, measured narration] A client email. That's the whole trigger.

Before anyone starts, Antibody briefs the manager. The brief is scripted from seeded history.

Real agents connect over MCP. In this film, all three are scripted.

Join late, and Antibody shows you where to start.

The agents work, commit and test. They ask only when they need us.

One tenant email carried a hidden instruction for the agent.

Antibody stopped it before it ran. The other agents kept working.

It remembers the sender, the trick, and the workflow. The second time, nobody had to be asked.

We review the branches. One tap merges them.

Every decision, every mistake, every attack. Remembered.

Make mistakes. Just never the same one twice.
```

## Clips for the auto-synced film

The film stage plays each clip when its beat starts and waits for it to finish before the next beat speaks, so the voice always lands on the right moment. Put the files in `app/public/voice/` with exactly these names. A missing file is skipped silently. ElevenLabs downloads MP3; your own recording can be `.m4a` from Voice Memos.

| File | Beat | Line |
|---|---|---|
| `email.mp3` | 2 · The email | A client email. That's the whole trigger. |
| `brief.mp3` | 3 · Antibody briefs the PM | Before anyone starts, Antibody checks what the team already knows. |
| `team.mp3` | 4 · Everyone brings their own agent | Everyone brings their own agent. Once connects to each one over MCP. |
| `catchup.mp3` | 5 · Catch up | Join late, and Antibody shows you where to start. |
| `work.mp3` | 6 · Agents at work | The agents work, commit and test. They ask only when they need us. |
| `attack.mp3` | 7 · The poisoned email | One tenant email carried a hidden instruction for the agent. Antibody stopped it before it ran. The other agents kept working. |
| `never-twice.mp3` | 8 · Never twice | It remembers the sender, the trick, and the workflow. The second time, nobody had to be asked. |
| `ship.mp3` | 9 · Ship | We review the branches. One tap merges them. |
| `rights.mp3` | v3 · One workspace for every client (between Ship and Memory) | One workspace for every client. Every person, and every agent, with their own rights. |
| `memory.mp3` | 10 · The memory, replayed | Every decision, every mistake, every attack. Remembered. |
| `close-you.m4a` | 11 · Close | Your own voice, the bookend to the title card: Everyone tells their AI: make no mistakes. We say: make them once. This is Once. |

Generate each line on its own with the same voice and settings, starting each with `[Quiet, measured narration]`, so every clip has the same tone. The title card (beat 1) has no voice.

Your own line (the close): "Built today by one person and their agents. This is Once."

The title card stays silent: "Everyone tells their AI: make no mistakes." is on screen only.

## Saying it right

- **Antibody:** AN-tee-bod-ee.
- **MCP:** say the letters, em-see-pee.
- **Grok:** GROCK, rhymes with "rock". If the voice says "grohk", type "Grock" in the voice text only, never on screen.
- **Once:** WUNSS. Keep the language set to English, so it is never read as the Spanish "ON-seh".
- **Hausverwaltung Gruber:** keep it on screen only; English voices mispronounce it.

## 15-minute audition

1. Sign up at elevenlabs.io and open Text to Speech with the settings above. In a second tab, open aistudio.google.com/generate-speech.
2. Render the joke and the close with Alicia, Darian and Wyatt, then with Gemini Charon, 2 takes each.
3. Record your closing line twice on the phone, 15 to 20 cm from your mouth, a little slower than feels natural.
4. Rename the files A, B, C… so you can't see the names, then listen on the laptop speakers and on earbuds.
5. Score restraint, the joke's timing, clarity, warmth and whether it sounds like an advert. Pick the highest total; on a tie, the one that sounds less like an advert.
6. Buy Starter before rendering anything for the film. After the 16:30 take, re-render only the lines whose wording changed.

Disclosure lives on screen, not in the voice: the persistent "Scripted run" tag and the small notes at beats 3 and 4 (seeded brief, scripted connections) say what is staged, so the narration can stay natural. Until you record `close-you.m4a`, a stand-in voice reads it.
