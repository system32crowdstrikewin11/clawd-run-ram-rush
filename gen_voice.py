import base64, io, math, os, random, shutil, struct, subprocess, tempfile, wave

SR = 16000

def biquad_bandpass(samples, freq, q):
    w0 = 2.0 * math.pi * max(40.0, min(freq, SR * 0.45)) / SR
    alpha = math.sin(w0) / (2.0 * max(0.5, q))
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * math.cos(w0)
    a2 = 1.0 - alpha
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0
    x1 = x2 = y1 = y2 = 0.0
    out = [0.0] * len(samples)
    for i, x in enumerate(samples):
        y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1 = x1, x
        y2, y1 = y1, y
        out[i] = y
    return out

def make_radio_chirp():
    # Police whistle trill + short walkie-talkie squelch (0.18s)
    n = int(SR * 0.18)
    out = []
    rng = random.Random(42)
    for i in range(n):
        t = i / SR
        if t < 0.045:
            # Quick static burst
            env = math.sin(math.pi * t / 0.045)
            out.append((rng.uniform(-1, 1)) * 0.25 * env)
        else:
            # Police double-chirp beep
            tt = t - 0.045
            env = min(1.0, tt / 0.01) * max(0.0, 1.0 - tt / 0.135)
            f = 1650.0 if tt < 0.055 else 2180.0
            s = math.sin(2.0 * math.pi * f * tt) * 0.55 + math.sin(2.0 * math.pi * (f * 1.04) * tt) * 0.25
            out.append(s * env * 0.42)
    return out

def make_roger_beep():
    # Crisp walkie-talkie end chirp + click (0.11s)
    n = int(SR * 0.11)
    out = []
    rng = random.Random(99)
    for i in range(n):
        t = i / SR
        if t < 0.065:
            env = math.sin(math.pi * t / 0.065)
            out.append(math.sin(2.0 * math.pi * 1480.0 * t) * env * 0.28)
        else:
            tt = t - 0.065
            env = max(0.0, 1.0 - tt / 0.045)
            out.append(rng.uniform(-1, 1) * env * 0.22)
    return out

def try_espeak():
    exe = shutil.which('espeak-ng') or shutil.which('espeak')
    if not exe:
        return None
    tmp = tempfile.NamedTemporaryFile(suffix='.wav', delete=False)
    tmp.close()
    try:
        subprocess.run(
            [exe, '-v', 'en-us', '-p', '38', '-s', '168', '-a', '190', '-w', tmp.name, 'Give me your RAM!'],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        with wave.open(tmp.name, 'rb') as wf:
            src_sr = wf.getframerate()
            ch = wf.getnchannels()
            sw = wf.getsampwidth()
            frames = wf.readframes(wf.getnframes())
        if sw != 2:
            return None
        total = len(frames) // 2
        vals = struct.unpack(f'<{total}h', frames)
        mono = [vals[i] / 32768.0 for i in range(0, total, ch)]
        # Linear resample to SR
        ratio = src_sr / SR
        out_len = max(1, int(len(mono) / ratio))
        resamp = []
        for i in range(out_len):
            pos = i * ratio
            idx = int(pos)
            frac = pos - idx
            a = mono[min(idx, len(mono) - 1)]
            b = mono[min(idx + 1, len(mono) - 1)]
            resamp.append(a + (b - a) * frac)
        print(f"Voice source: {exe} (crisp TTS -> megaphone DSP)")
        return resamp
    except Exception:
        return None
    finally:
        if os.path.exists(tmp.name):
            os.unlink(tmp.name)

def synth_formant_ram_voice():
    # Pure-Python 3-Formant Glottal Synthesizer for "GIVE ME YOUR RAM!"
    # Segments: (dur_sec, f0_start, f0_end, voiced, noise, (F1, F2, F3), amp)
    segs = [
        (0.045, 130, 140, 0.45, 0.55, (300, 1750, 2400), 0.75),  # G
        (0.095, 145, 155, 1.00, 0.04, (410, 1980, 2550), 0.95),  # IH
        (0.065, 140, 135, 0.55, 0.45, (350, 1400, 2200), 0.70),  # V
        (0.025, 130, 130, 0.00, 0.00, (300, 1200, 2200), 0.00),  # gap
        (0.070, 140, 148, 0.85, 0.03, (280, 1100, 2200), 0.72),  # M
        (0.115, 152, 162, 1.00, 0.03, (285, 2280, 3000), 0.95),  # EE
        (0.025, 145, 145, 0.00, 0.00, (300, 1200, 2200), 0.00),  # gap
        (0.065, 150, 142, 0.95, 0.05, (320, 2100, 2800), 0.85),  # Y
        (0.115, 142, 134, 1.00, 0.04, (520,  920, 1850), 0.92),  # OR
        (0.035, 130, 130, 0.00, 0.00, (300, 1200, 2200), 0.00),  # gap
        (0.085, 148, 168, 0.95, 0.08, (430, 1260, 1580), 0.90),  # R
        (0.215, 172, 194, 1.00, 0.06, (690, 1740, 2450), 1.15),  # AE (stressed RAM!)
        (0.125, 165, 130, 0.85, 0.03, (285, 1080, 2200), 0.78),  # M
    ]
    rng = random.Random(1337)
    raw = []
    phase = 0.0

    # Time-varying 3 parallel resonant formant filters
    st = [[0.0, 0.0, 0.0, 0.0] for _ in range(3)]  # x1, x2, y1, y2
    qs = [7.5, 10.0, 12.0]
    gains = [1.0, 0.75, 0.42]

    for dur, f0a, f0b, voiced, n_amt, (f1, f2, f3), amp in segs:
        n = int(SR * dur)
        freqs = [f1, f2, f3]
        coeffs = []
        for k in range(3):
            w0 = 2.0 * math.pi * freqs[k] / SR
            alpha = math.sin(w0) / (2.0 * qs[k])
            a0 = 1.0 + alpha
            coeffs.append((alpha / a0, 0.0, -alpha / a0, (-2.0 * math.cos(w0)) / a0, (1.0 - alpha) / a0))

        for i in range(n):
            u = i / max(1, n - 1)
            f0 = f0a + (f0b - f0a) * u
            phase = (phase + f0 / SR) % 1.0
            # Rosenberg-like bright glottal pulse
            if phase < 0.40:
                gl = 0.5 * (1.0 - math.cos(math.pi * phase / 0.40))
            elif phase < 0.56:
                gl = math.cos(math.pi * (phase - 0.40) / 0.32)
            else:
                gl = 0.0
            gl = gl * 2.0 - 0.55
            exc = gl * voiced + rng.uniform(-1.0, 1.0) * n_amt

            env = min(1.0, i / max(1.0, SR * 0.012)) * min(1.0, (n - 1 - i) / max(1.0, SR * 0.015))
            y_sum = 0.0
            for k in range(3):
                b0, b1, b2, a1, a2 = coeffs[k]
                x1, x2, y1, y2 = st[k]
                y = b0 * exc + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
                st[k] = [exc, x1, y, y1]
                y_sum += y * gains[k]
            raw.append(y_sum * env * amp)
    print("Voice source: Pure-Python 3-Formant Glottal Megaphone Synthesizer")
    return raw

def megaphone_dsp(samples):
    # Bandpass telephone/megaphone EQ + warm overdrive + peak normalize
    bp1 = biquad_bandpass(samples, 1150.0, 0.85)
    bp2 = biquad_bandpass(samples, 2250.0, 1.35)
    mix = [bp1[i] * 0.78 + bp2[i] * 0.52 + samples[i] * 0.14 for i in range(len(samples))]
    peak = max((abs(v) for v in mix), default=1.0) or 1.0
    out = [math.tanh((v / peak) * 2.1) * 0.88 for v in mix]
    return out

voice = try_espeak()
if voice is None:
    voice = synth_formant_ram_voice()

voice = megaphone_dsp(voice)
full = make_radio_chirp() + [0.0] * int(SR * 0.03) + voice + [0.0] * int(SR * 0.025) + make_roger_beep()

# Normalize cleanly to 92% peak
pk = max((abs(v) for v in full), default=1.0) or 1.0
pcm = bytearray()
for v in full:
    s16 = max(-32767, min(32767, int((v / pk) * 30000)))
    pcm.extend(struct.pack('<h', s16))

buf = io.BytesIO()
with wave.open(buf, 'wb') as wf:
    wf.setnchannels(1)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(pcm)

wav_bytes = buf.getvalue()
b64 = base64.b64encode(wav_bytes).decode('ascii')

with open('js/default_voice.js', 'w', encoding='utf-8') as f:
    f.write("(() => {\n  'use strict';\n  const CR = (window.CR = window.CR || {});\n")
    f.write(f"  CR.DEFAULT_RAM_VOICE_B64 = 'data:audio/wav;base64,{b64}';\n")
    f.write("})();\n")

print(f"READY-MADE VOICE OK -> js/default_voice.js ({len(wav_bytes):,} bytes WAV, {len(full)/SR:.2f}s)")
