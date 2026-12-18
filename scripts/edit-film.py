"""Cuts a screen recording of the film stage to about two minutes and lays the narration and music under it.

Usage: uv run --no-project --python 3.12 --with numpy python -I scripts/edit-film.py TAKE.mov [OUT.mp4]

The take must carry the system audio (Cmd+Shift+5, Options, Include System Audio): each narration clip is
found in it by cross-correlation, and the edit is planned around those moments. The film's own clips, not the
re-recorded system sound, become the voice track, so a stray notification never reaches the edit. Lines play at
normal speed; long silent stretches speed up just enough to reach the target length.
"""
import json
import pathlib
import subprocess
import sys
import tempfile

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[1]
CLIPS = ["email", "brief", "team", "catchup", "work", "attack", "never-twice", "ship", "rights", "memory", "close-you"]
MUSIC = ROOT / "media/once-felt-piano-under-voice.mp3"
SR = 48000  # audio rate of the edit
FIND_SR = 8000  # rate used to find the clips in the take
# Per cut: seconds from the Start click to the first line (less 0.1 s), seconds from the start of the close
# line to the end of the last card, and the target length. The full cut was measured in a SPEED=2 rehearsal
# on 18 Dec 16:47; the short cut (?cut=short, from 'rights' on) was measured on the stage at SPEED=20.
CUTS = {
    "full": {"title": 7.0, "tail": 21.2, "target": 118.0, "max": 4.0, "caps": {"title": 1.25, "tail": 1.5}},
    # the short cut runs about 54 s and plays at real speed: the target sits above its length, so nothing is sped up
    "short": {"title": 4.5, "tail": 9.3, "target": 60.0, "max": 2.0, "caps": {"title": 1.0, "tail": 1.0}},
}
MATCH = 0.6  # a clip that matches less than this is not in the take
HANDLE = 0.5  # seconds kept at normal speed around every line
SHORT = 3.0  # silent stretches up to this long stay at normal speed
DUCK_DB = 4.0  # the music dips this much under the voice


def decode(path, rate, channels):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", str(channels), "-ar", str(rate), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, channels)


def clip_path(name):
    return ROOT / "app/public/voice" / (f"{name}.m4a" if name == "close-you" else f"{name}.mp3")


def locate(take, clip):
    """Sample offset (at FIND_SR) where `clip` best matches `take`, and the normalized score."""
    seg = take
    size = 1 << (len(seg) + len(clip)).bit_length()
    corr = np.fft.irfft(np.fft.rfft(seg, size) * np.conj(np.fft.rfft(clip, size)), size)[: len(seg) - len(clip) + 1]
    power = np.concatenate([[0.0], np.cumsum(seg.astype(np.float64) ** 2)])
    energy = np.sqrt(np.maximum(power[len(clip):] - power[: -len(clip)], 1e-12)) * np.linalg.norm(clip)
    score = corr / energy
    i = int(np.argmax(score))
    return i, float(score[i])


def plan(lines, take_end, cut):
    """Segments (start, end, kind) in take time, covering the film from the title card to the last card."""
    start = max(0.0, lines[0][0] - cut["title"])
    end = min(take_end, lines[-1][0] + cut["tail"])
    cuts = [(start, "title")]
    for a, b in lines:
        cuts += [(a - HANDLE, "line"), (b + HANDLE, "gap")]
    cuts[-1] = (cuts[-1][0], "tail")
    segs = []
    for (a, kind), (b, _) in zip(cuts, cuts[1:] + [(end, None)]):
        if b - a > 0.05:
            segs.append((a, b, kind))
    return segs


def speeds(segs, f, cut):
    out = []
    for a, b, kind in segs:
        if kind == "line" or (kind == "gap" and b - a <= SHORT):
            out.append(1.0)
        else:
            out.append(min(f, cut["caps"].get(kind, cut["max"])))
    return out


def solve(segs, cut):
    total = lambda f: sum((b - a) / s for (a, b, _), s in zip(segs, speeds(segs, f, cut)))
    if total(1.0) <= cut["target"]:
        return 1.0, total(1.0)
    lo, hi = 1.0, cut["max"]
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if total(mid) > cut["target"] else (lo, mid)
    return hi, total(hi)


def crop_for(width, height):
    """Centered 16:9 crop: the stage letterboxes itself inside the screen."""
    if width * 9 > height * 16:
        w = height * 16 // 9 // 2 * 2
        return f"crop={w}:{height}:{(width - w) // 2}:0"
    h = width * 9 // 16 // 2 * 2
    return f"crop={width}:{h}:0:{(height - h) // 2}"


def smooth_gain(voice, seconds):
    """Music gain that dips DUCK_DB under the voice: 10 ms blocks, fast attack, slow release."""
    block = SR // 100
    n = len(voice) // block + 1
    padded = np.zeros(n * block, np.float32)
    padded[: len(voice)] = np.abs(voice).max(axis=1)
    present = (padded.reshape(n, block).max(axis=1) > 0.01).astype(np.float64)
    env, level = np.empty(n), 0.0
    for i, p in enumerate(present):
        level += (p - level) * (0.5 if p > level else 0.025)
        env[i] = level
    gain = 10 ** (-DUCK_DB * env / 20)
    return np.repeat(gain, block)[:seconds]


def main(take_path, out_path=ROOT / "media/once-film.mp4"):
    take_path, out_path = pathlib.Path(take_path), pathlib.Path(out_path)
    probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration",
                                       "-of", "json", str(take_path)], check=True, capture_output=True, text=True).stdout)
    streams = probe["streams"]
    if not any(s["codec_type"] == "audio" for s in streams):
        sys.exit("The take has no audio. Record again with Options, Include System Audio, so the voice can be found.")
    video = next(s for s in streams if s["codec_type"] == "video")
    take_end = float(probe["format"]["duration"])

    take = decode(take_path, FIND_SR, 1)[:, 0]
    found = []  # each clip is searched in the whole take: the short cut plays them in another order
    for name in CLIPS:
        clip = decode(clip_path(name), FIND_SR, 1)[:, 0]
        at, score = locate(take, clip)
        if score < MATCH:
            print(f"{name:12s} not in the take (best match {score:.2f})")
            continue
        found.append((at / FIND_SR, (at + len(clip)) / FIND_SR, name))
        print(f"{name:12s} at {at / FIND_SR:7.2f}s  match {score:.2f}")
    found.sort()
    if any(b1 > a2 for (_, b1, _), (a2, _, _) in zip(found, found[1:])):
        sys.exit("Two clips overlap in the take; this is not a film recording.")
    names = [n for _, _, n in found]
    lines = [(a, b) for a, b, _ in found]
    kind = "full" if names and names[0] == "email" else "short"
    if len(names) < 3 or names[-1] != "close-you":
        sys.exit(f"Found only {names}. Was the system audio recorded, and did the film run to its close?")
    cut = CUTS[kind]
    print(f"{kind} cut, aiming for {cut['target']:.0f}s")

    segs = plan(lines, take_end, cut)
    f, total = solve(segs, cut)
    rate = speeds(segs, f, cut)
    print(f"silent stretches at {f:.2f}x, edit {total:.1f}s from {segs[-1][1] - segs[0][0]:.1f}s")

    starts, t = [], 0.0
    for (a, b, _), s in zip(segs, rate):
        starts.append(t)
        t += (b - a) / s
    n_out = int(round(total * SR))
    voice = np.zeros((n_out, 2), np.float32)
    placed = []
    for name, (a, _) in zip(names, lines):
        k = next(i for i, (sa, sb, kind) in enumerate(segs) if kind == "line" and sa <= a < sb)
        at = int(round((starts[k] + (a - segs[k][0])) * SR))
        clip = decode(clip_path(name), SR, 2)[: n_out - at]
        voice[at:at + len(clip)] += clip
        placed.append((name, at / SR))
    music = decode(MUSIC, SR, 2)
    if len(music) < n_out:
        sys.exit(f"The music bed is {len(music) / SR:.0f}s, shorter than the {total:.0f}s edit.")
    music = music[:n_out].copy()
    ramp = lambda n: 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))
    music[: 2 * SR] *= ramp(2 * SR)[:, None]
    music[-6 * SR:] *= ramp(6 * SR)[::-1, None]
    music *= smooth_gain(voice, n_out)[:, None]
    mix = voice + music

    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / "mix.f32"
        mix.astype(np.float32).tofile(wav)
        raw_audio = ["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", str(wav)]
        measure = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *raw_audio, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
                                  "-f", "null", "-"], check=True, capture_output=True, text=True).stderr
        j = measure.rindex("{")
        m = json.loads(measure[j:measure.index("}", j) + 1])
        loud = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
                f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
        k = len(segs)
        trims = ";".join(f"[v{i}]trim=start={a:.4f}:end={b:.4f},setpts=(PTS-STARTPTS)/{s:.6f}[c{i}]" for i, ((a, b, _), s) in enumerate(zip(segs, rate)))
        graph = (f"[0:v]{crop_for(video['width'], video['height'])},scale=1920:1080:flags=lanczos,split={k}" + "".join(f"[v{i}]" for i in range(k))
                 + ";" + trims + ";" + "".join(f"[c{i}]" for i in range(k)) + f"concat=n={k}:v=1:a=0,fps=30,format=yuv420p[v];[1:a]{loud},aresample=48000[a]")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", "-y", "-i", str(take_path), *raw_audio, "-filter_complex", graph,
                        "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-c:a", "aac", "-b:a", "192k",
                        "-movflags", "+faststart", "-t", f"{total:.3f}", str(out_path)], check=True)

    sheet = out_path.with_name(out_path.stem + "-check.png")
    picks = "+".join(f"eq(n\\,{int((at + 1.0) * 30)})" for _, at in placed)
    subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", "-y", "-i", str(out_path), "-vf", f"select='{picks}',scale=480:-1,tile=4x3",
                    "-frames:v", "1", "-fps_mode", "vfr", str(sheet)], check=True)
    print(json.dumps({"out": str(out_path), "seconds": round(total, 2), "speed": round(f, 2),
                      "lines": {name: round(at, 2) for name, at in placed}, "check": str(sheet)}, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:])
