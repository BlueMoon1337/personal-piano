# Piano

A personal piano app for Mac that works fully offline: no account, and no internet needed to play. The Concert grand is a recorded piano built into the app; the other sounds are synthesized live. The internet is only used to check for updates.

## Features

- **8 sounds:** grand piano, concert grand (recorded Yamaha C5 with 6 velocity layers), mellow grand, bright piano, electric piano, organ, warm pad, strings
- **Play it with** the mouse or trackpad (press lower on a key to play louder), your computer keyboard, or any USB/Bluetooth **MIDI keyboard**, including its sustain pedal
- **Sustain** (hold Space, use a MIDI pedal, or latch the Sustain button), plus reverb, volume and touch sensitivity
- **Transpose** ±6 semitones, octave shift, and 25 / 37 / 49 / 61 / 76 / 88 keys
- **Chord readout** that names what you're holding (Cmaj7, F/A, Dsus4…)
- **Metronome** in 2/4, 3/4, 4/4 or 6/8
- **Recorder:** record takes, play them back, and export them as MIDI files. Takes are saved between launches. A take recorded with the metronome on exports at its tempo and time signature, with the bar lines on the click.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Z` – `/` | lower octave (`S D G H J L ;` = black keys) |
| `Q` – `]` | upper octave (`2 3 5 6 7 9 0 =` = black keys) |
| `←` `→` | octave down / up |
| `↑` `↓` | harder / softer touch |
| `Space` (hold) | sustain pedal |
| `Esc` or `⌘ .` | all notes off |
| `⌘ R` / `⌘ P` / `⌘ K` / `⌘ L` | record / play / metronome / latch sustain |

## Installing

Download the latest build from the repository's **Releases** page (right-hand side on GitHub):
`Piano-mac-apple-silicon.zip` for Macs with an Apple chip (M1 or later), or `Piano-mac-intel.zip` for Intel Macs
(check  menu → About This Mac).

1. Unzip it and drag **Piano.app** into **Applications**.
2. Open Piano. macOS will say it can't verify the app. Click **Done**.
3. Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** next to Piano.
4. Confirm with **Open Anyway** (and your password if asked). After this first time it opens normally.

## Updates

Piano checks GitHub for a newer build when it starts and every few hours (turn this off under
**Piano → Check for Updates Automatically**). When one is available a banner offers **Update & Restart**:
Piano downloads the right version for your Mac, checks its SHA-256 checksum and code signature, swaps it in
and reopens. If anything fails, your current version is left as it was. You can also check any time with
**Piano → Check for Updates…**. Updates installed this way don't need **Open Anyway** again.

Builds are made automatically on a Mac by GitHub Actions (`.github/workflows/build-mac.yml`) whenever the app's code changes on `main`.
You can also start one by hand: **Actions → Build Mac app → Run workflow**.

## Building it yourself on a Mac

Requires Node.js 22.12 or later.

```bash
npm install
```

```bash
npm start
```

```bash
npm run build:mac
```

`npm start` runs it in development; `npm run build:mac` writes `Piano.app` for both chip types into `dist/`. You can also open `index.html` directly in an up-to-date Chrome or Edge to play in a browser.

## Credits

The **Concert grand** sound is the [Salamander Grand Piano](https://github.com/Tonejs/audio/tree/master/salamander)
(Yamaha C5) by **Alexander Holm**, licensed [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/).
It comes from a Korg Pa-series conversion of it (`Yamaha-C5-v6.SET`: 6 velocity layers × 30 notes, stereo),
turned into the files in `samples/` by `tools/build_c5.py`:

- The Korg samples are 8-bit first-difference data; `tools/korgpcm.py` reads and decodes them.
- Each note is trimmed, loudness-matched, and kept for 3.5 s plus a seamless loop whose decay is flattened;
  the app re-applies the measured decay while the loop plays, so held notes fade naturally.
- The softest layer is gently low-passed to remove 8-bit hiss.
- Layer loudness (about 5 dB per layer) is set by the app, since the Korg multisample map is compressed.

Regenerate with `python3 tools/build_c5.py path/to/Yamaha-C5-v6.SET samples` (needs numpy, scipy and ffmpeg).
All other sounds are synthesized by the app.
