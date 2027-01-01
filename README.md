# 🎸 Low End Lab

An offline **bass and guitar** practice tool for everyone from **complete newcomers
to advanced** players. A guided **Learn** campaign takes you from your first note
to barre chords and walking bass. It also generates short, catchy licks (not boring
drills), shows them as an easy-to-read scrolling tab with a play-along sound,
listens to you play and scores you, and can transcribe what you play into tab.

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

Switch between **Bass** and **Guitar** in the top bar. Each instrument remembers its own
tuning (bass: 4-string, 5-string, drop D; guitar: standard, drop D, half step down, 7-string).

| Section | What you do there |
|---|---|
| **Learn** | The campaign: a guided path of units and lessons per instrument, from **Entry** ("never held one") through Beginner and Intermediate to **Advanced**. Lessons mix short explanations with fretboard diagrams, quick quizzes and play-alongs. Techniques and chords come in gradually: open strings → fretted notes → roots, fifths, octaves → pentatonic boxes → chords and progressions → slides, hammer-ons, ghost notes, bends → styles and modes → walking bass, barre chords, 16ths. Each unit ends with a **challenge** played at three tempos. You earn **XP**, **levels**, **stars**, a daily **streak**, a **daily goal** and **badges**. **Nothing is locked and there are no lives**, so any lesson can be replayed any time, and a 🔁 **Practice round** mixes reviews of what you have done. **Play-alongs make up most of every lesson, and they are verified with the mic.** Press 👂 Listen to hear it, then 🎯 Play along. The guide sound is off while you play, so the mic hears only you. The lick loops, every pass is scored (right notes, in time), and you move on after enough clean passes (usually two). Every loop is a new chance, and after a few misses it offers to slow down. There is no "I played it" button: wrong notes, a wrong chord or silence never pass. |
| **Practice** | Pick a topic and roll a lick 🎲. Topics: **Licks** (call-and-response riffs in twelve styles: rock, blues shuffle, Motown soul, reggae, funk, disco, metal, country, jazz swing, latin, neo-soul, punk), **Scales** (15 scales and modes played as melodic runs that end with a hook), **Speed** (repeating bursts plus a speed trainer), **Chord grooves** (lines over progressions), and on guitar **Chords & strumming** (power chords, open chords, 7ths, barre chords, strum patterns from whole notes to 16th funk). Four **levels**: Entry, Beginner, Intermediate, Advanced. Entry and beginner exercises show a **👣 step-by-step** guide that walks you through every note: which string, which finger, how long. |
| **Progressions** | **Key changes** (relative minor/major, up a whole/half step, up a fourth, pivot to the V key, parallel minor, ii–V–I chains) and **one-key progressions** (pop, 50s, rock, soul, circle, royal road, canon, minor, Andalusian, jazz ii–V–I, minor ii–V–i, dorian/mixolydian/phrygian/lydian vamps, major and minor 12-bar blues). Includes a roadmap, an explanation of why the key change works, and a circle of fifths. |
| **Play & Check** | Turn on the mic, play along, and every note turns green (on time), yellow (off time) or red (missed). You get a score, stars, rushing/dragging feedback, and your best score is kept in the library. Also includes a tuner and latency calibration. |
| **Transcribe** | Record from the mic (metronome and count-in) or open an audio file. You get tab with detected key and estimated tempo. Fix it up by changing the grid, nudging the timing or shifting the octave, then save, practise or check it like any other lick. |
| **Library** | Saved licks with tab previews, search, filters, star ratings, notes and best scores. Export/import as JSON, or save any lick as an image. |

Every exercise shows its **key, scale, shape/position, feel, techniques**,
**level with a difficulty rating (0–10)** and **tips**. The rating is computed from what the
exercise asks of you: speed, 16ths, syncopation, techniques, hand span and shifts, chord changes,
barres. Generators keep rolling until the rating fits the chosen level, so "beginner" always means
beginner, whichever generator made it (`js/core/difficulty.js`). A **suggestions** panel offers one-click **variations** (transpose,
new neck position, octave, rhythmic displacement, approach notes, ghost notes,
octave pops, parallel major/minor, simplify, swing), **progressions** to play
the lick over (spelled in its key) and **key changes** to explore.

### Reading the tab
* The top line is the highest string (G on bass, high e on guitar), as in standard tab. **Orange numbers are root notes.**
* Stacked numbers are played together (chords); ↓/↑ under the count are down- and up-strums.
* A curved arrow with "full" / "½" is a bend (guitar).
* The bar after a number shows how long the note rings. The count (`1 e & a`) sits under each note.
* `x` = ghost note, `h`/`p` = hammer-on/pull-off, slanted lines = slides.
* **Scroll** view: the playhead glides in, then the tab scrolls under it, and the next loop is always visible. **Page** view wraps bars like sheet music.
* The fretboard below shows the whole shape, the current note (filled) and the **next note** (ring). Labels can show scale degrees, note names or **which finger** to use (⚙ Settings).

### Player controls & shortcuts
**Play / Pause** and **Stop**. Pausing keeps your place. Click the tab (or drag it, or use the
position slider) to **move the cursor** and play from there. **⛶ Focus** shows the player full
screen with a big tab. Tempo slider plus 50/75/100 % buttons, loop, sound on/off, metronome on/off,
one-bar count-in, and a **speed trainer** (+N BPM every M loops up to a target).
Play & Check always runs a take from the top, so it has no pause.

`Space` play/pause · `Shift+Space` stop · `←`/`→` move cursor a beat (`Shift`: a bar) · `Home` back to start · `F` focus mode · `Esc` leave focus · `N` new lick · `S` save · `L` loop · `+`/`−` tempo · `B` sound · `M` metronome · `R` record (Transcribe)

### Profiles
The 👤 button in the top bar manages **profiles**. Each one keeps its own campaign progress, XP,
streak, library and settings, which helps when several people share a computer. Export a profile
as a JSON backup and import it on another machine. Everything stays in the browser.

## Project layout

```
index.html, css/app.css     UI shell and styles
js/main.js                  bootstrap: pages, navigation, shortcuts, settings dialog
js/core/                    theory.js (notes, scales, keys, chords, instruments & tunings, key detection),
                            lick.js (the Lick data model, levels), rng.js (seeded RNG), fingering.js,
                            difficulty.js (0–10 rating + level bands), guide.js (step-by-step text)
js/gen/                     generators: registry.js, styles.js, phrase.js (boxes, rhythm, melody,
                            techniques), licks.js, scales.js, speed.js, progressions.js,
                            chords.js (guitar chord shapes + strumming)
js/campaign/                course.js (units & lessons per instrument), quiz.js (question generators),
                            progress.js (XP, levels, stars, streak, badges)
js/suggest/                 transforms.js (variations), suggest.js (what to suggest)
js/audio/engine.js          WebAudio scheduler, synth bass, metronome, swing, loops
js/analysis/                pitch.js (YIN), mic.js, scoring.js, transcribe.js
js/render/                  tab.js (canvas tab), fretboard.js, exportImage.js (PNG), ascii.js
js/store/                   profiles.js, settings.js, library.js, stats.js (localStorage, per profile)
js/ui/                      pages and widgets: player.js, learn.js, practice.js, progressions.js, check.js,
                            transcribe.js, library.js, suggestions.js, micpanel.js, lickview.js
tests/                      Node unit tests + tests/browser (headless Firefox smoke tests)
```

Everything works through one data structure, the **Lick** (`js/core/lick.js`):
notes as `{t, d, string, fret, midi, tech}` in beats (several strings may sound together for chords), plus key, tempo, chords,
key changes, info and tips. Anything that produces a lick (generators,
variations, transcription) works with everything that consumes one (player,
checking, library, PNG export, suggestions).

## Extending it

* **New style:** add an entry to `STYLES` in `js/gen/styles.js` with per-level (beginner / intermediate / advanced) scales, rhythm cells and tempos, plus motion weights, techniques and tips for bass and guitar. Entry level is derived from beginner. It appears in the Style menu automatically.
* **New lesson:** add it to a unit in `js/campaign/course.js` (steps: `learn`, `quiz`, `play`). Exercises can use any generator (`gen(id, opts)`) or a hand-written tab (`fixed(...)`). `tests/campaign.test.js` checks every exercise on every tuning.
* **New scale:** add it to `SCALES` in `js/core/theory.js`.
* **New exercise type:** write a module that calls `registerGenerator({ id, topic, name, options, generate(opts, rng) })` and returns `createLick(...)`, then import it in `js/gen/index.js`. Its options become UI controls. Use an existing topic or add one to `TOPICS` in `js/gen/registry.js`.
* **New progression / key change / bass pattern:** add to `PROGRESSIONS`, `TRANSITIONS` or `PATTERNS` in `js/gen/progressions.js`.
* **New variation:** add a transform in `js/suggest/transforms.js` (lick in → lick out) and list it in `variationSuggestions` in `js/suggest/suggest.js`.
* **New page:** create `js/ui/<page>.js` exporting `init(root) → { player?, enter?, leave?, shortcut? }`, register it in `js/ui/pages.js`, and add a `<section id="page-…">` plus a nav link in `index.html`.
* **New tuning:** add it to `TUNINGS` in `js/core/theory.js` with its `instrument`.

## Tests

```sh
npm test                     # unit tests (Node ≥ 18): theory, generators, variations, pitch detection,
                             # scoring and transcription with synthesised bass audio
tests/browser/run-all.sh     # headless Firefox smoke tests of every page incl. Learn and guitar mode
                             # (fake microphone), screenshots in .shots/
```

## Tips for the mic features
* Use headphones when the guide sound or metronome is on, so the mic only hears your instrument.
* Run **⏱ Calibrate** once on the Play & Check page so timing feedback matches your setup.
* Play single notes cleanly and mute the other strings. Detection follows the instrument: bass about 30–420 Hz, guitar about 70–1400 Hz. For strummed chords, most of the pitches heard must belong to the chord, and the strum must be on time.
