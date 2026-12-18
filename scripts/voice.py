import json
import pathlib
import re
import subprocess
import sys
import tempfile

import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = pathlib.Path(__file__).resolve().parents[1]
ROW = re.compile(r"^\| `([\w-]+)\.(mp3|m4a)` \| [^|]+ \| (.+) \|$")
SPOKEN = {"MCP": "M C P"}
# loudnorm measures in 3 s windows, so a shorter clip is padded to 3.5 s or it comes out quieter.
PAD = "adelay=60:all=1,apad=pad_dur=0.25,apad=whole_dur=3.5"
TARGET = "I=-16:TP=-1.5:LRA=11"
CODEC = {"mp3": ["-c:a", "libmp3lame", "-q:a", "2"], "m4a": ["-c:a", "aac", "-b:a", "160k"]}


def clips(doc):
    for row in doc.read_text().splitlines():
        if m := ROW.match(row):
            yield m[1], m[2], m[3]


def spoken(text):
    for written, said in SPOKEN.items():
        text = re.sub(rf"\b{written}\b", said, text)
    return text


def level(wav, out, ext):
    probe = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", wav, "-af", f"{PAD},loudnorm={TARGET}:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    ).stderr
    start = probe.rindex("{")
    m = json.loads(probe[start:probe.index("}", start) + 1])
    measured = f"measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true"
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", wav, "-af", f"{PAD},loudnorm={TARGET}:{measured}", "-ar", "44100", "-ac", "1", *CODEC[ext], out],
        check=True,
    )


def main(model_dir, voice="af_heart"):
    model_dir = pathlib.Path(model_dir)
    kokoro = Kokoro(str(model_dir / "kokoro-v1.0.onnx"), str(model_dir / "voices-v1.0.bin"))
    found = list(clips(ROOT / "docs/narration.md"))
    if not found:
        sys.exit("no clip rows found in docs/narration.md")
    with tempfile.TemporaryDirectory() as tmp:
        for name, ext, text in found:
            samples, rate = kokoro.create(spoken(text), voice=voice, speed=1.0, lang="en-us")
            wav = pathlib.Path(tmp) / f"{name}.wav"
            sf.write(wav, samples, rate)
            level(wav, ROOT / "app/public/voice" / f"{name}.{ext}", ext)
            print(f"{name}.{ext} {len(samples) / rate:.1f}s")


if __name__ == "__main__":
    main(*sys.argv[1:])
