# Retreat – engineering rules

The app is called „Retreat“ (until 2026-12-31 „Bullet Journal“ / „Journal“). Only the visible name changed: repo, path `/journal/`, storage keys, passkey names and the backup format keep the old identifiers.

Private, encrypted, offline-first PWA (vanilla JS, no build step) hosted on GitHub Pages.
These rules apply to **every** change, by humans or by Claude.

**Shared standards come from [heldmanc/DEV-box](https://github.com/heldmanc/DEV-box)** (rules, templates, skills in `.claude/skills/`). This app is the reference implementation; when DEV-box rules change, adopt them here.

## Architecture
| File | Responsibility |
|---|---|
| `index.html` | Shell, CSP (the network allowlist), manifest |
| `app.js` | UI, state, encryption, storage, event handling |
| `lib.js` | Pure helpers with no browser dependency (dates, German time parsing, periods, `.ics`). **New pure logic goes here** so it can be unit-tested. |
| `ai.js` | Local AI (WebLLM + Whisper). Has a localhost-only mock (`localStorage['bujo.mockAI']='1'`) used by tests |
| `home.js` | Journal auf dem Heimserver (Pfad `/journal/`): Mac erkennt und fasst zusammen (`/api/ai/listen`, `/api/ai/chat`), meldet Fehler (`/api/report`). Test-Schalter `localStorage['bujo.mockHome']='1'` |
| `feedback-client.js` | Feedback-Blase, Kopie aus DEV-box `bausteine/feedback` (dort ändern). Nur in `HOME`; schickt gesprochenen/geschriebenen Text und `diagText()` an den Mac, der daraus ein Ticket im privaten Repo macht. Nie Einträge mitschicken |
| `sprechen.js`, `mic.js` | Gesprächsmodus (nur `HOME`), Kopie aus DEV-box `bausteine/gespraech` (dort ändern): zuhören, Pause erkennen, Antwort mit der Mac-Stimme (`/api/ai/say`) vorlesen. Ablauf im Journal: `sprichRunde` in `app.js`. Mikrofon nie im Hintergrund, Text nur in `memChat` |
| `mitschreiben.js`, `sprache-teile.js` | Der Text läuft beim Sprechen mit (nur `HOME`, home-server #407). `mitschreiben.js` hört neben dem MediaRecorder auf dasselbe Mikrofon, `sprache-teile.js` teilt an Sprechpausen und fügt zusammen (Kopie aus home-server `heimserver/public/sprache-teile.js`, dort ändern, nur der Pfad zu `sprechen.js` ist anders). Die Aufnahme bleibt die Absicherung: Fehlt Ton oder ein Stück, erkennt `runSTT` sie am Stück oder wartet auf den Mac. Der Text steht nur im Speicher (`rec.text`, `ui.live`) |
| `sw.js` | Offline cache. Never reloads the page by itself |
| `tests/unit/` | `node:test` unit tests for `lib.js` |
| `tests/e2e/` | Playwright end-to-end tests, one spec per area, run on Android (Pixel 7) and desktop Chrome |

## Diagnostics from users (read these first)
- On the home server (`HOME`) new errors are reported automatically through the Mac (`autoReport`, the user asked for this on 2026-12-23); only technical text, never journal content. „Nothing heard“ and „Mac not reachable“ are not errors and are not reported.
- On GitHub Pages the app sends nothing by itself. After an error it asks once, and in Settings → Diagnose there is „Fehlerbericht an Claude senden“: it opens a prefilled GitHub issue (title starts with `Diagnose`, label `diagnose`) with version, device, AI state and the error log — never journal content.
- **At the start of every session on this repo, read open diagnostic issues first:**
  `curl -s "https://api.github.com/repos/heldmanc/CH-journal-/issues?state=open&per_page=20"` and look at titles starting with `Diagnose`.
- Fix each one following this workflow (reproduce as a failing test first), and mention `Fixes #<n>` in the commit so GitHub closes it.
- `VERSION` in `lib.js` and the cache name `V` in `sw.js` are bumped together (a unit test checks they match), so every report says which build it came from.

## Workflow for every change
1. **Write or update the test first** (or alongside): describe the expected behaviour as a test.
2. Implement the smallest change that makes it pass.
3. Run `npm test` (unit + E2E). Everything must be green. Never skip, `.only` or weaken a test to get green; if a test is wrong, fix the test and say why in the commit message.
4. Bump the cache version `V` in `sw.js` and `VERSION` in `lib.js` together when any shipped file changes; add new shipped files to `SHELL`.
5. Commit with a message that says what changed for the user and why. Push only when green (the pre-push hook enforces this: `npm run hooks` once per clone). CI runs the same suite on every push.

## Definition of Done
A change is done only when all of these hold:
- Acceptance criteria of the request are met and verified by an automated test.
- Every bug fix has a regression test that fails without the fix.
- `npm test` passes locally and CI is green on both projects (android, desktop).
- No JavaScript errors in the console (the test fixture fails on any).
- Privacy: the transcript is kept only as an encrypted buffer `entry.tmp` until to-dos and summary are done (so a crash can resume), then deleted (`clearTmp`); dialog text lives only in memory (`memChat`). Long-term only derived results (to-dos, summary points, insights) are stored; audio is deleted after processing unless `keepAudio`. Data at rest stays AES-GCM encrypted; no plaintext in IndexedDB or localStorage; no new network hosts outside the CSP allowlist; nothing user-specific leaves the device, except audio and text sent to the user's own Mac over Tailscale in `HOME` mode (the Mac stores neither).
- UX: works at 360 px width without sideways scrolling, in light and dark theme, touch targets ≥ 40 px, nothing hidden behind the bottom navigation, typed input survives re-renders, the app never reloads itself.
- Failures are visible: every processing step shows its status on the entry (`pipe`) and errors go to the diagnostics log (`logErr`), never only to a toast.
- Memory: in `HOME` mode the phone must never load a model or start an AI worker (issue #2). If the Mac is away, entries wait (`e.mac`) and `retryMac` continues; nothing is lost.
- Robustness: async work (AI, saving) never writes into stale state — always re-read by id (`entryById`); saving is immediate and flushed on `pagehide`.
- Docs: README updated when usage changes; this file updated when rules change.

## Coding conventions
- German UI copy, short and friendly; code comments may be German or English.
- Escape every user or model string with `esc()` before it goes into HTML.
- Render functions are pure string builders; state changes go through `mut()` (undo + save).
- Give interactive elements stable `id`s / `data-a` actions so tests can target them; give `<details>` an `id` so its open state survives re-renders.
- No new runtime dependencies without a reason in the commit message; vendor them under `vendor/`.

## Commands
- `npm test` — everything (unit + E2E)
- `npm run test:unit` — fast logic tests
- `npm run test:e2e` — Playwright (`npx playwright test --project=android -g "Kalender"` to filter)
- `npm run serve` — local server on http://localhost:4173
- `npm run hooks` — enable the pre-push test gate
