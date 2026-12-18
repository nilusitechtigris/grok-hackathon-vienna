# Narration

The film's voice: one clip per beat, timed to the beats in [`demo-script.md`](demo-script.md).

## Voice

Rendered on this laptop with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 (Apache-2.0), voice `af_heart` (American, female), through `kokoro-onnx` 0.6.1. It needs no account and costs nothing, and the clips may be published. Until 18 Dec the clips were stand-ins made with Apple's built-in voices. Apple licenses those for personal use only, so none of them ships.

Rebuild every clip from this file with one command. It downloads the model once, checks its checksums, renders each line, and levels the loudness:

```bash
scripts/voice.sh
```

`scripts/voice.sh bf_emma` renders the same lines in a British voice.

**Credit (end card or README):** "Narration: Kokoro-82M (Apache-2.0), voice af_heart."

**Captions and clips must match this file.** The film's captions (`app/public/film.js`) and these clips say the same words. Beats 2 to 9 are a scripted run; the film's captions mark it.

## Clips

The film stage plays each clip when its beat starts and waits for it to finish before the next beat speaks, so the voice always lands on the right moment. `scripts/voice.sh` renders the Line column into `app/public/voice/` under the File name. A missing file is skipped silently. Another voice works too, as long as it keeps the file names.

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
| `close-you.m4a` | 11 · Close, the bookend to the title card (your own recording can replace it under the same name) | Everyone tells their AI: make no mistakes. We say: make them once. This is Once. |

The title card (beat 1) has no voice: "Everyone tells their AI: make no mistakes." is on screen only.

## Saying it right

- **Antibody:** AN-tee-bod-ee.
- **MCP:** say the letters, em-see-pee. The renderer sends "M C P" to the voice.
- **Grok:** GROCK, rhymes with "rock".
- **Once:** WUNSS. The renderer keeps the language on English, so it is never read as the Spanish "ON-seh".
- **Hausverwaltung Gruber:** keep it on screen only; English voices mispronounce it.

Disclosure lives on screen, not in the voice: the persistent "Scripted run" tag and the small notes at beats 3 and 4 (seeded brief, scripted connections) say what is staged, so the narration can stay natural.
