"""Synthesise VANTA's original sound design (numpy only).

Outputs 16-bit WAVs to .shots/audio-wav/, later encoded to MP3 by ffmpeg.
Design language: dark, tactile, glassy — chartreuse light turned into sound.
"""
import os
import wave
import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, ".shots", "audio-wav")
os.makedirs(OUT, exist_ok=True)


# ---------------------------------------------------------------- helpers
def rng(seed):
    return np.random.default_rng(seed)


def smoothstep(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def spectral(x, shape):
    """Circular (FFT-domain) filtering — keeps periodic loops seamless."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1.0 / SR)
    X = X * shape(f)
    return np.fft.irfft(X, len(x))


def log_band(x, fc, width=0.6):
    def shape(f):
        out = np.zeros_like(f)
        m = f > 5.0
        out[m] = np.exp(-0.5 * (np.log(f[m] / fc) / width) ** 2)
        return out

    return spectral(x, shape)


def reverb_stereo(sig, tau=1.6, mix=0.3, seed=7, lp=5200.0, predelay_ms=18.0):
    """Circular convolution reverb (works seamlessly for loops)."""
    n = sig.shape[1]
    wet = np.zeros_like(sig)
    for ch in range(2):
        noise = rng(seed + ch * 17).standard_normal(n)
        tt = np.arange(n) / SR
        ir = noise * np.exp(-tt / tau)
        # soften the tail + very short pre-delay feel
        ir = spectral(ir, lambda f: 1.0 / (1.0 + (f / lp) ** 2))
        pre = int(predelay_ms / 1000.0 * SR)
        if pre > 0:
            ir = np.roll(ir, pre)
        ir /= np.sqrt(np.sum(ir * ir)) + 1e-12
        wet[ch] = np.fft.irfft(np.fft.rfft(sig[ch]) * np.fft.rfft(ir), n)
    wet *= np.sqrt(np.mean(sig[ch] ** 2)) / (np.sqrt(np.mean(wet ** 2)) + 1e-12)
    return sig * (1.0 - mix) + wet * mix


def fade_out(x, ms=12.0):
    k = min(len(x), int(ms / 1000.0 * SR))
    if k > 1:
        w = np.cos(np.linspace(0, np.pi / 2, k)) ** 2
        if x.ndim == 1:
            x[-k:] *= w
        else:
            x[:, -k:] *= w
    return x


def attack(x, ms=3.0):
    k = int(ms / 1000.0 * SR)
    w = 1.0 - np.exp(-np.arange(len(x)) / max(k, 1))
    return x * w if x.ndim == 1 else x * w[None, :]


def normalize(x, peak):
    x = x - np.mean(x, axis=-1, keepdims=(x.ndim == 2))
    m = np.max(np.abs(x)) + 1e-12
    return x * (peak / m)


def write_wav(name, x):
    path = os.path.join(OUT, name + ".wav")
    data = np.asarray(x, dtype=np.float64)
    stereo = data.ndim == 2
    if stereo:
        data = data.T  # (n, 2)
    pcm = np.int16(np.clip(data, -1.0, 1.0) * 32767.0)
    with wave.open(path, "wb") as w:
        w.setnchannels(2 if stereo else 1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    rms = np.sqrt(np.mean(data ** 2))
    print(f"{name:8s} {len(data)/SR:5.2f}s  ch={2 if stereo else 1}  peak={np.max(np.abs(data)):.2f}  rms={rms:.3f}")


# ---------------------------------------------------------------- 1. ambient loop
def make_ambient(duration=24.0):
    n = int(duration * SR)
    t = np.arange(n) / SR
    D = duration

    def q(f):  # quantise so every partial completes whole cycles over the loop
        return np.round(f * D) / D

    L = np.zeros(n)
    R = np.zeros(n)

    # A minor 9 / add9 spread: sub, root, fifth, colour tones
    notes = [
        (55.00, 0.30, 2),
        (110.00, 0.20, 3),
        (164.81, 0.16, 2),
        (246.94, 0.085, 4),
        (261.63, 0.10, 3),
        (329.63, 0.08, 4),
        (440.00, 0.035, 5),
        (523.25, 0.022, 3),
        (659.25, 0.014, 4),
        (880.00, 0.012, 2),
    ]
    detunes = [-1.0 / 6.0, 0.0, 1.0 / 6.0]  # ±0.1667 Hz (multiples of 1/D)
    pans = [0.32, 0.5, 0.68]
    for i, (f, a, cyc) in enumerate(notes):
        for k, det in enumerate(detunes):
            env = 0.6 + 0.4 * np.sin(2 * np.pi * (cyc / D) * t + i * 1.31 + k * 0.9)
            vib = 0.65 * np.sin(2 * np.pi * (1.0 / D) * t + i * 0.73 + k * 1.13)
            ph = i * 0.61 + k * 2.1
            sig = np.sin(2 * np.pi * q(f + det) * t + vib + ph)
            sig += 0.2 * np.sin(2 * np.pi * q(2 * (f + det)) * t + 0.4 * vib + ph * 0.5)
            if k == 1:
                sig += 0.08 * np.sin(2 * np.pi * q(3 * (f + det)) * t + 0.2 * vib + ph)
            gL = np.cos(pans[k] * np.pi / 2)
            gR = np.sin(pans[k] * np.pi / 2)
            L += a * env * sig * gL * 0.75
            R += a * env * sig * gR * 0.75

    # airy noise bed — band-limited, circular, slow breathing LFOs
    for ch, (arr, seed, lfo_phase) in enumerate([(L, 11, 0.3), (R, 29, 1.9)]):
        nz = rng(seed).standard_normal(n)
        air = log_band(nz, 720.0, 1.05) + 0.22 * log_band(nz, 2600.0, 0.55)
        air *= 0.6 + 0.4 * np.sin(2 * np.pi * (2.0 / D) * t + lfo_phase)
        arr += air * 0.065

    stereo = np.vstack([L, R])
    stereo = reverb_stereo(stereo, tau=2.4, mix=0.3, seed=101, lp=4200.0, predelay_ms=25.0)
    stereo = normalize(stereo, 0.78)
    return stereo


# ---------------------------------------------------------------- 2. UI hover tick
def make_hover():
    dur = 0.095
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = (
        0.6 * np.sin(2 * np.pi * 1680 * t) * np.exp(-t * 88)
        + 0.24 * np.sin(2 * np.pi * 2520 * t + 0.4) * np.exp(-t * 135)
        + 0.3 * log_band(rng(3).standard_normal(n), 5200.0, 0.45) * np.exp(-t * 240)
    )
    sig *= 1.0 - np.exp(-t * 2400)
    sig = fade_out(sig, 8)
    return normalize(sig, 0.36)


# ---------------------------------------------------------------- 3. tactile click
def make_click():
    dur = 0.2
    n = int(dur * SR)
    t = np.arange(n) / SR
    f0, f1, tau = 235.0, 84.0, 0.026
    phase = 2 * np.pi * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau)))
    body = np.sin(phase) * np.exp(-t * 23)
    tick = log_band(rng(5).standard_normal(n), 2500.0, 0.7) * np.exp(-t * 190)
    low = np.sin(2 * np.pi * 62 * t) * np.exp(-t * 14)
    sig = (0.85 * body + 0.45 * tick + 0.3 * low) * (1 - np.exp(-t * 2000))
    sig = fade_out(sig, 14)
    return normalize(sig, 0.56)


# ---------------------------------------------------------------- 4. transition whoosh
def make_whoosh():
    dur = 1.35
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    env = smoothstep(t / 0.42) * (1.0 - smoothstep((t - 0.5) / 0.78))

    centers = [130, 200, 310, 480, 740, 1120, 1700, 2600, 3900, 5600]
    nb = len(centers)
    shared = rng(13).standard_normal(n)
    bands = np.zeros((2, n))
    for i, fc in enumerate(centers):
        tc = 0.10 + 0.56 * (i / (nb - 1)) ** 0.9
        w = np.exp(-0.5 * ((t - tc) / 0.21) ** 2)
        g = 0.55 + 0.45 * (1.0 - i / (nb - 1))
        for ch in range(2):
            nz = 0.55 * shared + 0.8 * rng(100 + i * 2 + ch).standard_normal(n)
            bands[ch] += log_band(nz, float(fc), 0.55) * w * g

    pan = -0.72 + 1.44 * smoothstep(u * 1.08)
    theta = (pan + 1.0) * np.pi / 4.0
    gainL = np.cos(theta)
    gainR = np.sin(theta)
    out = np.vstack([bands[0] * gainL, bands[1] * gainR]) * env
    sub = np.sin(2 * np.pi * 82 * t) * env * 0.05
    out += np.vstack([sub, sub])
    out = reverb_stereo(out, tau=0.55, mix=0.16, seed=55, lp=3600.0, predelay_ms=8.0)
    out = fade_out(out, 20)
    return normalize(out, 0.5)


# ---------------------------------------------------------------- 5. success chime
def make_chime():
    dur = 2.9
    n = int(dur * SR)
    out = np.zeros((2, n))
    notes = [
        (880.00, 0.00, 1.0, 0.34),   # A5
        (1108.73, 0.11, 0.85, 0.62), # C#6
        (1318.51, 0.22, 0.8, 0.44),  # E6
        (1760.00, 0.36, 0.62, 0.56), # A6
    ]
    partials = [(1.0, 1.0, 3.2), (2.0, 0.42, 4.6), (2.76, 0.28, 6.0),
                (4.07, 0.13, 8.4), (5.43, 0.07, 10.8), (0.5, 0.2, 2.5)]
    for j, (f, start, amp, pan) in enumerate(notes):
        off = int(start * SR)
        m = n - off
        tt = np.arange(m) / SR
        bell = np.zeros(m)
        for ratio, pa, dec in partials:
            bell += pa * np.sin(2 * np.pi * f * ratio * tt + ratio + j) * np.exp(-tt * dec)
        bell *= 1 - np.exp(-tt * 950)
        gL = np.cos(pan * np.pi / 2)
        gR = np.sin(pan * np.pi / 2)
        out[0, off:] += amp * bell * gL
        out[1, off:] += amp * bell * gR
    out = reverb_stereo(out, tau=1.25, mix=0.36, seed=71, lp=6200.0, predelay_ms=16.0)
    out = fade_out(out, 90)
    return normalize(out, 0.55)


# ---------------------------------------------------------------- 6. soft error tone
def make_error():
    dur = 0.52
    n = int(dur * SR)
    sig = np.zeros(n)
    for j, (f, start, amp) in enumerate([(311.13, 0.0, 1.0), (261.63, 0.16, 0.9)]):
        off = int(start * SR)
        m = int(0.3 * SR)
        tt = np.arange(m) / SR
        tone = (np.sin(2 * np.pi * f * tt) + 0.28 * np.sin(2 * np.pi * 2 * f * tt + 0.3)) * np.exp(-tt * 14)
        tone *= 1 - np.exp(-tt * 220)
        sig[off:off + m] += amp * tone
    sig = fade_out(sig, 30)
    return normalize(sig, 0.26)


# ---------------------------------------------------------------- 7. cinematic impact
def make_impact():
    dur = 2.5
    n = int(dur * SR)
    t = np.arange(n) / SR
    # sub sweep 82 -> 34 Hz
    f1, f2, tau = 82.0, 34.0, 0.5
    phase = 2 * np.pi * (f2 * t + (f1 - f2) * tau * (1 - np.exp(-t / tau)))
    sub = np.sin(phase) * np.exp(-t * 1.7) + 0.35 * np.sin(2 * phase) * np.exp(-t * 3.4)
    sub *= 1 - np.exp(-t * 120)
    out = np.vstack([sub, sub]) * 0.9
    # air bloom
    for ch in range(2):
        nz = rng(300 + ch * 7).standard_normal(n)
        bloom = log_band(nz, 360.0, 0.95) * smoothstep(t / 0.07) * np.exp(-t * 1.6)
        air = log_band(nz, 2400.0, 0.6) * smoothstep(t / 0.05) * np.exp(-t * 3.2)
        out[ch] += bloom * 0.32 + air * 0.07
    out = reverb_stereo(out, tau=1.7, mix=0.28, seed=91, lp=3200.0, predelay_ms=20.0)
    out = fade_out(out, 80)
    return normalize(out, 0.72)


if __name__ == "__main__":
    write_wav("ambient", make_ambient(24.0))
    write_wav("hover", make_hover())
    write_wav("click", make_click())
    write_wav("whoosh", make_whoosh())
    write_wav("chime", make_chime())
    write_wav("error", make_error())
    write_wav("impact", make_impact())
    print("done ->", OUT)
