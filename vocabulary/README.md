# Word & Sense

[Play the 40-word pilot](https://dougsp345-lab.github.io/rep1/vocabulary/)

A small, static vocabulary game. Each sense has two meaning prompts, a sentence completion, two reading checks and an attributed passage. The game ships with 16 core, 19 advanced and 5 additional reading words. All 40 use the same review system.

## Playing

- Start with twelve placement questions, or skip placement to start with Core. With at least five confident answers in each band the opening mix favors Advanced. At least four in Core starts a mixed selection. Other results favor Core.
- Think of the meaning before the choices appear. Space reveals them early or continues after feedback. Use 1–3 for a choice or 0 to pass. Mark a lucky answer with **I guessed**.
- Practice in rounds of up to eight questions. Preview up to two new words before they appear in a question. An early cold start with too few familiar items can produce a shorter round.
- Look for saved passages in Library. The external link opens the English text on Project Gutenberg. Each entry includes a translator or edition, an eBook number and line numbers in the plain-text edition. Poetry has continuous line spacing. A quotation may contain an inflection or spelling variant.
- Try optional sentence completions from Progress. These are separate from the scheduled questions. Closing or refreshing discards an optional sentence round.

## Review rules

Dates follow the device's local calendar. Each sense starts due the next day. The first due answer sets the next interval. Success advances through 1, 3, 7, 14, 30, 60 and 120 days. Missing a scheduled review question or reporting a guess sets a next-day check and shortens the interval. Additional practice on the same day cannot increase the interval. When available, an optional question gives way to a changed retry after three intervening questions. Repeated misses pause the item for the day.

The game requests a self-checked definition on selected reviews. After at least seven days between scheduled checks, the first context question tests comprehension in an unfamiliar sentence. A second independent passage is reserved for another attempt. If both passages have been seen, further context attempts alternate them. In-context totals include these later successes. The game measures learning proxies, not working-memory use or standardized test scores. Placement, review intervals and mastery thresholds are pilot rules.

## Storage and development

There is one local learner. Browser storage uses the key `word-sense.v1`. The active question, choices, answer, settings, bookmarks and schedule are local to this browser and origin. To transfer progress or protect against clearing site data use Settings → Export, then Restore on the other device. No account, tracking, third-party script, remote font, or learning-data upload. External text links open only on request.

This directory is served directly by GitHub Pages. Run `python3 -m http.server 8000` from the repository root and visit `http://localhost:8000/vocabulary/`. JavaScript modules require a web server. Run the scheduler tests with `node --test vocabulary/tests/engine.test.mjs` on Node 22.12+.

- `words.js` stores the authored questions, quotations and stable sense IDs. The first item of each choices array is correct before display shuffling.
- `engine.js` handles placement, queues, calendar spacing and backup validation.
- `app.js` handles views, keyboard controls and local storage.
- `index.html`, `style.css`, `book.svg` and `valley.svg` supply the interface and local artwork.
