# Piano

A personal, fully offline piano app for Mac. All sound is synthesized live in the app: no samples, no internet, no account.

## Features

- **6 sounds:** grand piano, bright piano, electric piano, organ, warm pad, strings
- **Play it with** the mouse or trackpad (press lower on a key to play louder), your computer keyboard, or any USB/Bluetooth **MIDI keyboard**, including its sustain pedal
- **Sustain** (hold Space, use a MIDI pedal, or latch the Sustain button), plus reverb, volume and touch sensitivity
- **Transpose** ±6 semitones, octave shift, and 25 / 37 / 49 / 61 / 76 / 88 keys
- **Chord readout** that names what you're holding (Cmaj7, F/A, Dsus4…)
- **Metronome** in 2/4, 3/4, 4/4 or 6/8
- **Recorder:** record takes, play them back, and export them as MIDI files. Takes are saved between launches.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Z` – `/` | lower octave (`S D G H J L ;` = black keys) |
| `Q` – `]` | upper octave (`2 3 5 6 7 9 0 =` = black keys) |
| `←` `→` | octave down / up |
| `↑` `↓` | softer / harder touch |
| `Space` (hold) | sustain pedal |
| `Esc` or `⌘ .` | all notes off |
| `⌘ R` / `⌘ P` / `⌘ K` / `⌘ L` | record / play / metronome / latch sustain |

## Installing the prebuilt app

1. Unzip `Piano-mac-apple-silicon.zip` (M1/M2/M3/M4 Macs) or `Piano-mac-intel.zip` (older Intel Macs).
2. Drag **Piano.app** into **Applications**.
3. The build isn't signed by an Apple developer account, so once, in Terminal, run:

   ```bash
   xattr -cr /Applications/Piano.app && codesign --force --deep --sign - /Applications/Piano.app
   ```

   This removes the "downloaded from the internet" flag and gives the app a local signature. Without it, macOS reports that the app "is damaged".
4. Open Piano from Applications or Launchpad. If macOS asks about allowing MIDI devices, allow it.

## Building it yourself on a Mac

Requires Node.js 20 or later.

```bash
npm install
```

```bash
npm start
```

```bash
npm run build:mac
```

`npm start` runs it in development; `npm run build:mac` writes `Piano.app` for both chip types into `dist/`. You can also open `index.html` directly in Chrome or Edge to play in a browser.
