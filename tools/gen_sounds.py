import math, wave, struct, os, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "sounds")
os.makedirs(OUT, exist_ok=True)
SR = 44100

def write(name, samples):
    peak = max(1e-9, max(abs(s) for s in samples))
    g = 0.82 / peak
    with wave.open(os.path.join(OUT, name), "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s * g)) * 32767)) for s in samples))
    print("wrote", name, len(samples) / SR, "s")

def bell_hit(freq, dur, t0, buf, amp=1.0):
    """Inharmonic struck-bell partials with per-partial decay."""
    parts = [(1.0, 1.0, 1.0), (2.01, 0.5, 1.7), (2.98, 0.34, 2.2),
             (4.16, 0.22, 3.0), (5.43, 0.13, 4.0), (6.79, 0.07, 5.2)]
    n0 = int(t0 * SR)
    for i in range(int(dur * SR)):
        if n0 + i >= len(buf): break
        t = i / SR
        v = 0.0
        for r, a, dk in parts:
            v += a * math.sin(2 * math.pi * freq * r * t) * math.exp(-dk * t / (dur * 0.42))
        atk = min(1.0, t / 0.004)
        buf[n0 + i] += v * atk * amp

def blank(sec): return [0.0] * int(sec * SR)

# ---- bell: single warm struck bell
b = blank(4.2); bell_hit(523.25, 4.2, 0.0, b); write("bell.wav", b)

# ---- chime: gentle 4-note ascending arpeggio (C E G C)
b = blank(5.0)
for i, f in enumerate([523.25, 659.25, 783.99, 1046.50]):
    bell_hit(f, 5.0 - i * 0.45, i * 0.42, b, 0.9 - i * 0.08)
write("chime.wav", b)

# ---- marimba: soft mallet triplet
b = blank(3.0)
for i, f in enumerate([440.0, 554.37, 659.25]):
    n0 = int(i * 0.26 * SR)
    for j in range(int(1.6 * SR)):
        if n0 + j >= len(b): break
        t = j / SR
        env = math.exp(-7.5 * t) * min(1.0, t / 0.002)
        b[n0 + j] += env * (math.sin(2 * math.pi * f * t) + 0.32 * math.sin(2 * math.pi * f * 4 * t) * math.exp(-16 * t))
write("marimba.wav", b)

# ---- beep: polite double tone
b = blank(1.6)
for i in range(2):
    n0 = int(i * 0.35 * SR)
    for j in range(int(0.18 * SR)):
        t = j / SR
        env = min(1.0, t / 0.008) * min(1.0, (0.18 - t) / 0.03)
        b[n0 + j] += env * math.sin(2 * math.pi * 880.0 * t) * 0.9
write("beep.wav", b)

# ---- takbir_tone: long solemn call-style tone sequence (placeholder for real azan)
b = blank(11.0)
seq = [(392.00, 0.0, 1.5), (440.00, 1.4, 1.2), (523.25, 2.5, 1.8),
       (440.00, 4.2, 1.2), (392.00, 5.3, 2.0), (523.25, 7.2, 1.5), (392.00, 8.6, 2.4)]
for f, t0, d in seq:
    n0 = int(t0 * SR)
    for j in range(int(d * SR)):
        if n0 + j >= len(b): break
        t = j / SR
        env = min(1.0, t / 0.09) * min(1.0, (d - t) / 0.35)
        vib = 1 + 0.006 * math.sin(2 * math.pi * 5.2 * t)
        b[n0 + j] += env * 0.6 * (math.sin(2 * math.pi * f * t * vib)
                                  + 0.34 * math.sin(2 * math.pi * f * 2 * t * vib)
                                  + 0.16 * math.sin(2 * math.pi * f * 3 * t * vib))
write("call_tone.wav", b)
