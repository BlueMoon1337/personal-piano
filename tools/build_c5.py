"""Convert the Korg Pa 'Yamaha-C5-v6.SET' samples into compact files for the app.

For every (velocity layer, note position): decode left and right, trim the
silence before the attack, match loudness across notes, and for long notes
keep CAP seconds plus a seamless loop whose decay has been flattened (the app
re-applies the measured decay rate while the loop plays). Each sample is
encoded as Ogg Opus and written, base64, into samples/c5-layerN.js together
with its loop start, loop end and decay rate.
"""
import sys, os, json, base64, subprocess, tempfile
import numpy as np, scipy.io.wavfile as wf
sys.path.insert(0, os.path.dirname(__file__))
import korgpcm

SET, OUT = sys.argv[1], sys.argv[2]
SR = 44100
CAP = 3.5          # seconds of untouched sample before the loop
XF = 0.12          # loop crossfade, seconds
K = korgpcm.load_set(os.path.join(SET, 'PCM'))

def envelope_db(y, t0, t1):
    s = y[int(t0 * SR):int(t1 * SR)]
    w = int(0.05 * SR)
    frames = [np.sqrt(np.mean(s[i:i + w] ** 2)) + 1e-12 for i in range(0, len(s) - w, w)]
    return np.arange(len(frames)) * 0.05 + t0, 20 * np.log10(frames)

def prepare(layer, pos):
    st = np.stack([korgpcm.decode(K[(layer, pos, 'L')]), korgpcm.decode(K[(layer, pos, 'R')])], 1)
    n = min(len(st[:, 0]), len(st[:, 1])); st = st[:n]
    mono = np.abs(st).max(1); start = max(0, int(np.argmax(mono > mono.max() * 0.02)) - int(0.002 * SR))
    st = st[start:]
    # equal loudness across notes: first 0.3 s RMS to a common target
    m = 21 + 3 * pos
    if layer == 6:
        # the softest layer carries more 8-bit hiss; a soft note has little real
        # content up there, so roll off above ~10x the fundamental (5-12 kHz)
        import scipy.signal as sg
        fc = min(max(10 * 440 * 2 ** ((m - 69) / 12), 5000), 12000)
        st = sg.sosfiltfilt(sg.butter(2, fc / (SR / 2), output='sos'), st, axis=0)
    st *= 10 ** (-20 / 20) / (np.sqrt(np.mean(st[:int(0.3 * SR)] ** 2)) + 1e-12)
    loop_len = 0.8 if m < 48 else 0.6
    dur = len(st) / SR
    if dur <= CAP + loop_len + 0.6:
        # short (high) notes: keep whole, fade the last 0.3 s
        f = int(0.3 * SR); st[-f:] *= np.linspace(1, 0, f)[:, None]
        return st, None, None, None
    ls, le = CAP, CAP + loop_len
    mono_sig = st.mean(1)
    t, db = envelope_db(mono_sig, CAP - 1.0, le)
    rate = -np.polyfit(t, db, 1)[0]                     # dB per second of decay
    rate = float(np.clip(rate, 1.5, 40))
    body = st[:int(le * SR)].copy()
    i0 = int(ls * SR)
    tt = (np.arange(len(body) - i0) / SR)[:, None]
    body[i0:] *= 10 ** (rate * tt / 20)                 # flatten the decay inside the loop
    x = int(XF * SR); a = np.linspace(0, 1, x)[:, None]
    e0, s0 = len(body) - x, i0 - x                      # equal-power crossfade into the loop start
    body[e0:] = body[e0:] * np.cos(a * np.pi / 2) + body[s0:i0] * np.sin(a * np.pi / 2)
    return body, ls, le, rate

def opus(st):
    with tempfile.TemporaryDirectory() as d:
        w, o = os.path.join(d, 'a.wav'), os.path.join(d, 'a.ogg')
        wf.write(w, SR, np.clip(st, -1, 1).astype(np.float32))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on',
                        '-application', 'audio', o], check=True)
        return open(o, 'rb').read()

os.makedirs(OUT, exist_ok=True)
total = 0
for layer in range(1, 7):
    data = {}
    for pos in range(30):
        st, ls, le, rate = prepare(layer, pos)
        b = opus(st); total += len(b)
        data[21 + 3 * pos] = [base64.b64encode(b).decode(), ls, le, None if rate is None else round(rate, 2)]
    path = os.path.join(OUT, f'c5-layer{layer}.js')
    with open(path, 'w') as f:
        f.write(f'// Yamaha C5 grand, velocity layer {layer} of 6 (1 = loudest).\n')
        f.write('// Salamander Grand Piano by Alexander Holm, CC-BY 3.0, from a Korg Pa conversion (Yamaha-C5-v6.SET).\n')
        f.write('// note number -> [Ogg Opus base64, loop start s, loop end s, tail decay dB/s]\n')
        f.write(f'(window.C5_LAYERS=window.C5_LAYERS||{{}})[{layer}]=')
        json.dump(data, f, separators=(',', ':'))
        f.write(';\n')
    print(f'layer {layer}: {os.path.getsize(path) // 1024} KB', flush=True)
print(f'total Opus audio {total / 1e6:.1f} MB')
