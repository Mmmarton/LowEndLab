# 🎸 Low End Lab

An offline bass guitar practice tool for **beginner → intermediate** players.
It generates short, catchy licks (not boring drills), shows them as an
easy-to-read scrolling tab with a play-along sound, listens to you play and
scores you, and can transcribe what you play into tab.

* **100 % offline**: plain HTML + JavaScript, **zero dependencies**, no build step. The whole app is well under 1 MB.
* Runs in any modern browser (Chrome, Edge, Firefox) on an average machine.
* Everything you save stays in your browser (localStorage). Nothing is sent anywhere.

## Run it

```sh
./run.sh            # Linux / macOS  (or: python3 serve.py)
run.bat             # Windows        (needs Python 3)
```

Your browser opens at `http://localhost:8765`. Python's built-in web server is
only needed because browsers block ES modules and the microphone on `file://`
pages. Use another port with `python3 serve.py 9000`, or skip opening the
browser with `--no-browser`.

## What's inside

| Section | What you do there |
|---|---|
| **Practice** | Pick a topic and roll a lick 🎲. Topics: **Licks** (call-and-response riffs in six styles: funk, blues shuffle, rock, Motown soul, reggae, disco), **Scales** (shapes played as melodic runs that end with a hook), **Speed** (repeating bursts plus a speed trainer), **Chord grooves** (bass lines over progressions). |
| **Progressions** | **Key changes** (relative minor/major, up a whole/half step, up a fourth, pivot to the V key, parallel minor, ii–V–I chains) and **one-key progressions** (pop, 50s, rock, soul, minor, Andalusian, jazz, dorian/mixolydian vamps, 12-bar blues). Includes a roadmap, an explanation of why the key change works, and a circle of fifths. |
| **Play & Check** | Turn on the mic, play along, and every note turns green (on time), yellow (off time) or red (missed). You get a score, stars, rushing/dragging feedback, and your best score is kept in the library. Also includes a tuner and latency calibration. |
| **Transcribe** | Record from the mic (metronome and count-in) or open an audio file. You get tab with detected key and estimated tempo. Fix it up by changing the grid, nudging the timing or shifting the octave, then save, practise or check it like any other lick. |
| **Library** | Saved licks with tab previews, search, filters, star ratings, notes and best scores. Export/import as JSON, or save any lick as an image. |

Every exercise shows its **key, scale, shape/position, feel, techniques** and
**tips**. A **suggestions** panel offers one-click **variations** (transpose,
new neck position, octave, rhythmic displacement, approach notes, ghost notes,
octave pops, parallel major/minor, simplify, swing), **progressions** to play
the lick over (spelled in its key) and **key changes** to explore.

### Reading the tab
* The top line is the G string, as in standard tab. **Orange numbers are root notes.**
* The bar after a number shows how long the note rings. The count (`1 e & a`) sits under each note.
* `x` = ghost note, `h`/`p` = hammer-on/pull-off, slanted lines = slides.
* **Scroll** view: the playhead glides in, then the tab scrolls under it, and the next loop is always visible. **Page** view wraps bars like sheet music.
* The fretboard below shows the whole shape, the current note (filled) and the **next note** (ring).

### Player controls & shortcuts
Tempo slider plus 50/75/100 % buttons, loop, bass sound on/off, metronome on/off,
one-bar count-in, and a **speed trainer** (+N BPM every M loops up to a target).

`Space` play/stop · `N` new lick · `S` save · `L` loop · `+`/`−` tempo · `B` bass sound · `M` metronome · `R` record (Transcribe)

## Project layout

```
index.html, css/app.css     UI shell and styles
js/main.js                  bootstrap: pages, navigation, shortcuts, settings dialog
js/core/                    theory.js (notes, scales, keys, chords, tunings, key detection),
                            lick.js (the Lick data model), rng.js (seeded RNG), fingering.js
js/gen/                     generators: registry.js, styles.js, phrase.js (boxes, rhythm, melody,
                            techniques), licks.js, scales.js, speed.js, progressions.js
js/suggest/                 transforms.js (variations), suggest.js (what to suggest)
js/audio/engine.js          WebAudio scheduler, synth bass, metronome, swing, loops
js/analysis/                pitch.js (YIN), mic.js, scoring.js, transcribe.js
js/render/                  tab.js (canvas tab), fretboard.js, exportImage.js (PNG), ascii.js
js/store/                   settings.js, library.js, stats.js (localStorage)
js/ui/                      pages and widgets: player.js, practice.js, progressions.js, check.js,
                            transcribe.js, library.js, suggestions.js, micpanel.js, lickview.js
tests/                      Node unit tests + tests/browser (headless Firefox smoke tests)
```

Everything works through one data structure, the **Lick** (`js/core/lick.js`):
notes as `{t, d, string, fret, midi, tech}` in beats, plus key, tempo, chords,
key changes, info and tips. Anything that produces a lick (generators,
variations, transcription) works with everything that consumes one (player,
checking, library, PNG export, suggestions).

## Extending it

* **New style:** add an entry to `STYLES` in `js/gen/styles.js` with scales, rhythm cells, motion weights and techniques. It appears in the Style menu automatically.
* **New scale:** add it to `SCALES` in `js/core/theory.js`.
* **New exercise type:** write a module that calls `registerGenerator({ id, topic, name, options, generate(opts, rng) })` and returns `createLick(...)`, then import it in `js/gen/index.js`. Its options become UI controls. Use an existing topic or add one to `TOPICS` in `js/gen/registry.js`.
* **New progression / key change / bass pattern:** add to `PROGRESSIONS`, `TRANSITIONS` or `PATTERNS` in `js/gen/progressions.js`.
* **New variation:** add a transform in `js/suggest/transforms.js` (lick in → lick out) and list it in `variationSuggestions` in `js/suggest/suggest.js`.
* **New page:** create `js/ui/<page>.js` exporting `init(root) → { player?, enter?, leave?, shortcut? }`, register it in `js/ui/pages.js`, and add a `<section id="page-…">` plus a nav link in `index.html`.
* **New tuning:** add it to `TUNINGS` in `js/core/theory.js` (5-string and drop D are included).

## Tests

```sh
npm test                     # unit tests (Node ≥ 18): theory, generators, variations, pitch detection,
                             # scoring and transcription with synthesised bass audio
tests/browser/run-all.sh     # headless Firefox smoke tests of every page (fake microphone), screenshots in .shots/
```

## Tips for the mic features
* Use headphones when the guide bass or metronome is on, so the mic only hears your bass.
* Run **⏱ Calibrate** once on the Play & Check page so timing feedback matches your setup.
* Play single notes cleanly and mute the other strings. Detection covers the bass range (about 30–420 Hz).
