#!/usr/bin/env python3
"""Felt-piano music bed for the "Once" film: deep pads, a sine sub, a sparse felt piano.

Every sound is synthesized here with numpy: no samples, no downloads.
Run:  uv run --no-project --python 3.12 --with numpy --with soundfile python -I scripts/music.py [out_dir]
Writes the master WAV, the MP3 and a spectrogram, and prints every measurement as JSON.
"""
import json
import re
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "media"
NAME = "once_felt_piano_bed"
SR = 44100
DUR = 130.0
N = int(round(DUR * SR))
TARGET_LUFS = -20.0
FADE_IN, FADE_OUT = 4.0, 8.0

# Harmony in D minor, one chord every 7.5 s, the last Dm9 held through the fade-out.
# Each chord: (sub-bass root, pad voicing) as MIDI notes, voiced low and close.
# A3 sits in every chord, so it rings through the whole piece as a quiet pedal.
CHORDS = {
    "Dm9": (38, [50, 53, 57, 60, 64]),     # D2  | D3 F3 A3 C4 E4
    "Bbmaj9": (34, [46, 53, 57, 60, 62]),  # Bb1 | Bb2 F3 A3 C4 D4
    "Gm9": (31, [46, 53, 57, 62, 67]),     # G1  | Bb2 F3 A3 D4 G4
    "A7sus4": (33, [45, 57, 62, 64, 67]),  # A1  | A2 A3 D4 E4 G4
}
PROGRESSION = ["Dm9", "Bbmaj9", "Gm9", "A7sus4"] * 4 + ["Dm9"]
STEP = 7.5
STARTS = [i * STEP for i in range(len(PROGRESSION))]

# Felt piano: (onset s, MIDI note, velocity). Chord tones only, onsets at least 2.6 s apart.
MELODY = [
    (4.6, 69, 0.60), (8.5, 65, 0.66), (15.8, 62, 0.62), (19.1, 69, 0.55),
    (23.5, 67, 0.62), (26.8, 64, 0.58),
    (30.7, 65, 0.68), (33.6, 64, 0.58), (38.3, 62, 0.64), (41.4, 72, 0.52),
    (45.8, 70, 0.58), (48.9, 62, 0.60), (53.3, 64, 0.62), (56.4, 62, 0.56),
    (60.6, 69, 0.70), (63.4, 72, 0.60), (68.1, 74, 0.55), (70.8, 69, 0.62),
    (73.4, 65, 0.60), (76.2, 67, 0.64), (79.4, 62, 0.60), (83.4, 64, 0.62),
    (86.6, 57, 0.58),
    (90.8, 65, 0.64), (94.0, 64, 0.55), (98.4, 62, 0.60), (101.7, 69, 0.55),
    (105.9, 70, 0.55), (109.1, 69, 0.52), (113.4, 67, 0.56), (116.7, 64, 0.52),
    (120.8, 62, 0.55), (124.2, 57, 0.45),
]

# Mix, in dB: sub and reverb relative to the pad's RMS (the piano shares the pad's reverb
# send); each piano note relative to the bed's level at that moment, shaded by its velocity.
SUB_DB, PIANO_DB, WET_DB = -5.0, -5.5, -3.5


def midi_hz(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


def smooth(x):
    """Raised-cosine step from 0 to 1 with zero slope at both ends."""
    return 0.5 - 0.5 * np.cos(np.pi * np.clip(x, 0.0, 1.0))


def swell(t, a0, alen, r0, rlen):
    """Equal-power swell in from a0 over alen seconds and out from r0 over rlen seconds."""
    return np.sin(0.5 * np.pi * smooth((t - a0) / alen)) * np.cos(0.5 * np.pi * smooth((t - r0) / rlen))


def pan_gains(p):
    th = (p + 1.0) * np.pi / 4.0
    return np.cos(th), np.sin(th)


def rms(x):
    return float(np.sqrt(np.mean(np.square(x))))


def balanced(x):
    """Equal RMS in both channels."""
    return x * np.sqrt(np.mean(x ** 2) / np.mean(x ** 2, axis=1, keepdims=True))


def lfo(rs, lo, hi, t):
    return np.sin(2 * np.pi * rs.uniform(lo, hi) * t + rs.uniform(0, 2 * np.pi))


# ---------------------------------------------------------------- pad
def pad_events():
    """One event per pad note; a pitch shared by consecutive chords is held, not re-struck."""
    events, held = [], {}
    for start, name in zip(STARTS, PROGRESSION):
        voicing = CHORDS[name][1]
        for m in [m for m in held if m not in voicing]:
            held.pop(m)["end"] = start
        for m in voicing:
            if m not in held:
                held[m] = {"m": m, "start": start, "end": DUR}
                events.append(held[m])
    return events


TABLE = 4096
GRID = np.arange(TABLE) / TABLE


def saw_table(f0, cutoff, phases):
    """One cycle of an additive saw whose top rolls off at about 18 dB/oct above cutoff."""
    n = np.arange(1, phases.size + 1)
    amp = (1.0 / n) / (1.0 + (n * f0 / cutoff) ** 3)
    cyc = amp @ np.sin(2 * np.pi * np.outer(n, GRID) + phases[:, None])
    return np.append(cyc, cyc[0])


def render_pad(rs):
    out = np.zeros((2, N))
    for ev in pad_events():
        f0 = midi_hz(ev["m"])
        phases = rs.uniform(0, 2 * np.pi, int(4500 / f0))
        dark, bright = saw_table(f0, 620.0, phases), saw_table(f0, 1250.0, phases)
        # A moving voice overlaps its successor for about 0.6 s (neighbours a step apart would rub)
        # while the summed power dips by under 1 dB.
        a0, alen = (0.0, 4.0) if ev["start"] == 0 else (ev["start"] - 1.0, 2.0)
        r0, rlen = (DUR + 1.0, 1.0) if ev["end"] >= DUR else (ev["end"] - 0.8, 1.4)
        i0, i1 = int(a0 * SR), min(N, int((r0 + rlen) * SR) + 1)
        t = np.arange(i0, i1) / SR
        amp = swell(t, a0, alen, r0, rlen) * (1.0 + 0.07 * lfo(rs, 0.03, 0.07, t))
        # Filter-like brightness: opens a little with the swell, settles, closes a little as it fades.
        x = t - a0
        b = 0.3 + 0.35 * smooth(x / (alen + 1.5)) * (0.55 + 0.45 * np.exp(-np.maximum(x - alen, 0.0) / 9.0))
        b = np.clip(b * (0.8 + 0.2 * amp) + 0.05 * lfo(rs, 0.05, 0.09, t), 0.0, 1.0)
        gain = float(np.clip(1.0 - 0.02 * (ev["m"] - 50), 0.66, 1.06))
        for det, pan in zip((-4.6, 0.4, 4.3), rs.permutation([-0.6, 0.0, 0.6])):
            cents = det + rs.normal(0, 0.5) + 1.3 * lfo(rs, 0.05, 0.11, t) + 0.6 * lfo(rs, 0.13, 0.23, t)
            cyc = rs.uniform() + np.cumsum(f0 * 2.0 ** (cents / 1200.0)) / SR
            pos = (cyc - np.floor(cyc)) * TABLE
            j = np.minimum(pos.astype(np.int64), TABLE - 1)
            fr = pos - j
            d = dark[j] + fr * (dark[j + 1] - dark[j])
            br = bright[j] + fr * (bright[j + 1] - bright[j])
            sig = (d + b * (br - d)) * amp * gain
            gl, gr = pan_gains(pan)
            out[0, i0:i1] += gl * sig
            out[1, i0:i1] += gr * sig
    return balanced(out)


# ---------------------------------------------------------------- sub
def render_sub(rs):
    out = np.zeros(N)
    for i, (start, name) in enumerate(zip(STARTS, PROGRESSION)):
        f0 = midi_hz(CHORDS[name][0])
        end = STARTS[i + 1] if i + 1 < len(STARTS) else DUR
        # Short overlap (0.3 s): two low sines a step apart would beat audibly.
        a0, alen = (0.0, 4.0) if start == 0 else (start - 0.5, 0.8)
        r0, rlen = (DUR + 1.0, 1.0) if end >= DUR else (end - 0.4, 0.6)
        i0, i1 = int(a0 * SR), min(N, int((r0 + rlen) * SR) + 1)
        t = np.arange(i0, i1) / SR
        ph = 2 * np.pi * f0 * t + rs.uniform(0, 2 * np.pi)
        tone = np.sin(ph) + 0.22 * np.sin(2 * ph + 0.4) + 0.05 * np.sin(3 * ph + 1.1)
        out[i0:i1] += swell(t, a0, alen, r0, rlen) * tone
    return out


# ---------------------------------------------------------------- felt piano
def felt_note(m, vel, rs):
    """Sine plus three quiet harmonics, soft 35 ms onset, ~2.5 s decay, top rolled off near 2.5 kHz."""
    f0 = midi_hz(m)
    length = 4.8
    t = np.arange(int(length * SR)) / SR
    note = np.zeros_like(t)
    for k, a, dk in ((1, 1.0, 1.0), (2, 0.32, 0.62), (3, 0.13, 0.43), (4, 0.055, 0.31)):
        fk = k * f0 * np.sqrt(1.0 + 0.0004 * k * k)
        level = a * vel ** (0.6 * (k - 1)) / np.sqrt(1.0 + (fk / 2500.0) ** 4)
        decay = 0.6 * np.exp(-t / (0.36 * dk)) + 0.4 * np.exp(-t / (1.0 * dk))
        onset = smooth(t / (0.035 + 0.012 * (k - 1)))
        ph = rs.uniform(0, 2 * np.pi)
        strings = (0.72 * np.sin(2 * np.pi * fk * 2 ** (-0.25 / 1200) * t + ph)
                   + 0.28 * np.sin(2 * np.pi * fk * 2 ** (0.25 / 1200) * t + ph + 0.3))
        note += level * decay * onset * strings
    note *= np.cos(0.5 * np.pi * smooth((t - (length - 1.4)) / 1.4))
    return note


def render_piano(rs, bed):
    """Each note's first 0.5 s sits PIANO_DB under the bed around it, plus its velocity in dB."""
    out = np.zeros((2, N))
    win = int(0.5 * SR)
    for t0, m, vel in MELODY:
        note = felt_note(m, vel, rs)
        i0 = int(round(t0 * SR))
        i1 = min(N, i0 + note.size)
        bed_power = np.mean(bed[:, i0:i0 + win] ** 2)
        level_db = PIANO_DB + 20 * np.log10(vel / 0.6)
        level = np.sqrt(2 * bed_power / np.mean(note[:win] ** 2)) * 10 ** (level_db / 20)
        gl, gr = pan_gains(np.clip((m - 64) / 20.0, -1.0, 1.0) * 0.25)
        out[0, i0:i1] += gl * level * note[: i1 - i0]
        out[1, i0:i1] += gr * level * note[: i1 - i0]
    return out


# ---------------------------------------------------------------- reverb
def make_ir(rs, seconds=7.0, predelay=0.028):
    """Two independent noise tails (left, right) with frequency-dependent decay: long and dark."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    f = np.fft.rfftfreq(n, 1 / SR)
    centers = np.log2([90, 200, 450, 1000, 2200, 4500, 9000])
    rt60 = [3.0, 4.8, 5.4, 4.4, 3.0, 1.8, 1.0]
    lf = np.log2(np.maximum(f, 1.0))
    masks = []  # raised-cosine crossovers in log frequency; they sum to 1
    for i, c in enumerate(centers):
        m = np.zeros_like(f)
        if i == 0:
            m[lf <= c] = 1.0
        else:
            lo = centers[i - 1]
            s = (lf > lo) & (lf <= c)
            m[s] = 0.5 - 0.5 * np.cos(np.pi * (lf[s] - lo) / (c - lo))
        if i == len(centers) - 1:
            m[lf > c] = 1.0
        else:
            hi = centers[i + 1]
            s = (lf > c) & (lf <= hi)
            m[s] = 0.5 + 0.5 * np.cos(np.pi * (lf[s] - c) / (hi - c))
        masks.append(m)
    tone = (f / 130.0) ** 2 / np.sqrt(1 + (f / 130.0) ** 4) / np.sqrt(1 + (f / 2800.0) ** 4)
    pd, ramp, tail = int(predelay * SR), int(0.07 * SR), int(0.4 * SR)
    irs = []
    for _ in range(2):
        spec = np.fft.rfft(rs.standard_normal(n))
        ir = sum(np.fft.irfft(spec * m, n) * np.exp(-6.9078 * t / r) for m, r in zip(masks, rt60))
        ir = np.fft.irfft(np.fft.rfft(ir) * tone, n)
        ir[:pd] = 0.0
        ir[pd:pd + ramp] *= smooth(np.arange(ramp) / ramp)
        ir[-tail:] *= 1.0 - smooth(np.arange(tail) / tail)
        irs.append(ir / np.sqrt(np.sum(ir ** 2)))
    return irs


def fft_convolve(x, h):
    nfft = 1 << int(np.ceil(np.log2(x.size + h.size - 1)))
    return np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(h, nfft), nfft)[: x.size]


# ---------------------------------------------------------------- master
def master_eq(x):
    """Zero-phase: 30 Hz high-pass, gentle 5 kHz low-pass, 3 dB dip around 1.75 kHz for the voice."""
    nfft = 1 << int(np.ceil(np.log2(x.shape[1] + SR)))
    f = np.fft.rfftfreq(nfft, 1 / SR)
    hp = (f / 30.0) ** 2 / np.sqrt(1 + (f / 30.0) ** 4)
    lp = 1 / np.sqrt(1 + (f / 5000.0) ** 6)
    dip_db = -3.0 * np.exp(-0.5 * (np.log2(np.maximum(f, 1.0) / 1750.0) / 0.7) ** 2)
    h = hp * lp * 10 ** (dip_db / 20)
    return np.stack([np.fft.irfft(np.fft.rfft(ch, nfft) * h, nfft)[: x.shape[1]] for ch in x])


def ffmpeg_loudness(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path),
                        "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, check=True)
    s = r.stderr[r.stderr.rfind("Summary:"):]
    get = lambda pat: float(re.search(pat, s).group(1))
    return {"I": get(r"I:\s+(-?[\d.]+) LUFS"), "LRA": get(r"LRA:\s+(-?[\d.]+) LU"),
            "TP": get(r"Peak:\s+(-?[\d.]+) dBFS")}


def ffmpeg_loudnorm(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
                        "loudnorm=I=-20:TP=-2:LRA=7:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True, check=True)
    js = json.loads(r.stderr[r.stderr.rfind("{"): r.stderr.rfind("}") + 1])
    return {"input_i": float(js["input_i"]), "input_tp": float(js["input_tp"]), "input_lra": float(js["input_lra"])}


def decode(path):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2",
                        "-ar", str(SR), "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype="<f4").reshape(-1, 2).T.astype(np.float64)


def band_energy_db(x, lo, hi):
    spec = np.fft.rfft(x, axis=1)
    f = np.fft.rfftfreq(x.shape[1], 1 / SR)
    p = np.sum(np.abs(spec) ** 2, axis=0)
    return float(10 * np.log10(np.sum(p[(f >= lo) & (f < hi)]) + 1e-30))


def checks(x):
    """Clipping, clicks, DC, band balance on a (2, n) signal."""
    d = np.abs(np.diff(x, axis=1))
    jump_i = np.unravel_index(np.argmax(d), d.shape)
    mid = band_energy_db(x, 100, 500)
    # Clicks are broadband: look for any 1024-sample frame with energy above 8 kHz.
    nfft = 1 << int(np.ceil(np.log2(x.shape[1])))
    f = np.fft.rfftfreq(nfft, 1 / SR)
    hf = np.fft.irfft(np.fft.rfft(x, nfft, axis=1) * (f >= 8000), nfft, axis=1)[:, : x.shape[1]]
    frames = hf[:, : hf.shape[1] // 1024 * 1024].reshape(2, -1, 1024)
    hf_db = 10 * np.log10(np.mean(frames ** 2, axis=(0, 2)) + 1e-30)
    return {
        "samples": int(x.shape[1]),
        "peak_abs": float(np.max(np.abs(x))),
        "clipped_samples": int(np.sum(np.abs(x) >= 0.999)),
        "max_jump": float(d.max()),
        "max_jump_at_s": round(jump_i[1] / SR, 3),
        "jump_p99_99": float(np.quantile(d, 0.9999)),
        "dc_offset": [float(np.mean(x[0])), float(np.mean(x[1]))],
        "lr_correlation": float(np.corrcoef(x[0], x[1])[0, 1]),
        "lr_balance_db": float(20 * np.log10(rms(x[0]) / rms(x[1]))),
        "band_db_rel_100_500": {
            "40-100": band_energy_db(x, 40, 100) - mid,
            "500-1k": band_energy_db(x, 500, 1000) - mid,
            "1k-3k": band_energy_db(x, 1000, 3000) - mid,
            "3k-6k": band_energy_db(x, 3000, 6000) - mid,
            "above_6k": band_energy_db(x, 6000, SR / 2 + 1) - mid,
        },
        "hf8k_frame_db_max": float(hf_db.max()),
        "hf8k_frame_db_median": float(np.median(hf_db)),
    }


def render_buses(seed=20261218):
    """Every part at its mix level, before the master EQ: pad, sub, piano and their reverb."""
    rs = np.random.default_rng(seed)
    pad = render_pad(rs)
    pad *= 0.1 / rms(pad)
    sub = render_sub(rs)
    sub *= 0.1 * 10 ** (SUB_DB / 20) / rms(sub)
    irs = make_ir(rs)
    wet_pad = balanced(np.stack([fft_convolve(pad[c], irs[c]) for c in range(2)]))
    send = rms(pad) * 10 ** (WET_DB / 20) / rms(wet_pad)
    wet_pad *= send
    piano = render_piano(rs, pad + wet_pad)
    wet_piano = send * balanced(np.stack([fft_convolve(piano[c], irs[c]) for c in range(2)]))
    return {"pad": pad, "sub": np.stack([sub, sub]), "piano": piano,
            "wet_pad": wet_pad, "wet_piano": wet_piano}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    t_start = time.time()
    mix = balanced(sum(render_buses().values()))

    pre_eq = mix
    mix = master_eq(mix)
    dip_1k3k = band_energy_db(mix, 1000, 3000) - band_energy_db(pre_eq, 1000, 3000)
    del pre_eq

    t = np.arange(N) / SR
    mix *= smooth(t / FADE_IN) * smooth((DUR - t) / FADE_OUT)
    render_s = time.time() - t_start

    raw = OUT / "_measure.wav"
    sf.write(raw, mix.T, SR, subtype="FLOAT")
    gain_db = TARGET_LUFS - ffmpeg_loudness(raw)["I"]
    raw.unlink()

    wav, mp3 = OUT / f"{NAME}.wav", OUT / f"{NAME}.mp3"
    for _ in range(3):
        master = mix * 10 ** (gain_db / 20)
        sf.write(wav, master.T, SR, subtype="PCM_24")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-c:a", "libmp3lame",
                        "-q:a", "2", "-ar", str(SR), "-ac", "2", str(mp3)], check=True)
        loud = ffmpeg_loudness(mp3)
        if abs(loud["I"] - TARGET_LUFS) <= 0.1:
            break
        gain_db += TARGET_LUFS - loud["I"]

    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(mp3), "-lavfi",
                    "showspectrumpic=s=1600x600", str(OUT / "spectrogram.png")], check=True)

    probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                                       "format=duration,bit_rate:stream=codec_name,sample_rate,channels",
                                       "-of", "json", str(mp3)],
                                      capture_output=True, text=True, check=True).stdout)
    report = {
        "render_seconds": round(render_s, 1),
        "gain_db": round(gain_db, 2),
        "eq_dip_1k_3k_db": round(dip_1k3k, 2),
        "mp3_probe": {**probe["format"], **probe["streams"][0]},
        "mp3_ebur128": loud,
        "mp3_loudnorm": ffmpeg_loudnorm(mp3),
        "wav_ebur128": ffmpeg_loudness(wav),
        "wav_checks": checks(sf.read(wav, always_2d=True)[0].T),
        "mp3_checks": checks(decode(mp3)),
        "piano_notes": len(MELODY),
        "min_piano_gap_s": round(min(b[0] - a[0] for a, b in zip(MELODY, MELODY[1:])), 2),
    }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
