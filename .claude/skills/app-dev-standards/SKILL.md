---
name: app-dev-standards
description: Use whenever building, changing or debugging any of Christian's apps (repos under github.com/heldmanc): start from heldmanc/DEV-box, follow its Definition of Done, tests, CI and in-app diagnostics that report to GitHub issues.
---

# App development standards (all apps on github.com/heldmanc)

**Zentrale Anlaufstelle ist das Repo [heldmanc/DEV-box](https://github.com/heldmanc/DEV-box).** Dort liegen die Regeln, die Vorlagen, das Bootstrap-Skript und die übernommenen Entwickler-Skills. Referenz-App mit allem im Einsatz: `heldmanc/CH-journal-`.

## 0. Erster Schritt in jeder Sitzung an einer App
1. DEV-box klonen bzw. aktualisieren (`git clone --depth 1 https://github.com/heldmanc/DEV-box`) und `CLAUDE.md` dort lesen — sie hat Vorrang vor älteren Kopien.
2. App-Repo klonen/pullen, dessen `CLAUDE.md` lesen.
3. **Offene Diagnose-Berichte zuerst:** `curl -s "https://api.github.com/repos/heldmanc/<REPO>/issues?state=open&per_page=20"` (Titel beginnt mit `Diagnose`) und den letzten CI-Lauf `…/actions/runs?per_page=1`. Christian in ein, zwei Sätzen sagen, was offen ist, und das zuerst beheben (fehlschlagender Test → Fix → `Fixes #<n>`).

## 1. Neues Projekt oder App ohne Standards
`node <DEV-box>/scripts/bootstrap.mjs <app-ordner> --repo heldmanc/<REPO> --name "<App-Name>"` holt CLAUDE.md mit DoD, Testgerüst (Unit + Playwright für Android, Desktop, iPhone/WebKit in CI), CI-Workflow, Pre-Push-Hook, PR-Vorlage, `src/diagnostics.js` und alle Skills nach `.claude/skills/`. Danach die App in `APPS.md` der DEV-box eintragen.

## 2. Ablauf jeder Änderung
1. Test zuerst (Skill `test-driven-development`); Bugfix → Regressionstest, der ohne Fix fehlschlägt. Fehlersuche mit `systematic-debugging`.
2. Kleinste Änderung, die grün macht.
3. `npm test` komplett grün; nie Tests überspringen oder abschwächen. Vor „fertig“: `verification-before-completion` (echte Befehlsausgabe statt Behauptung).
4. App-Version und Service-Worker-Cache-Namen gemeinsam erhöhen.
5. Commit: was sich für den Nutzer ändert und warum; Push nur grün (Hook); CI danach prüfen.

## 3. Definition of Done
- Anforderung erfüllt und durch Tests abgedeckt; Bugfixes mit Regressionstest
- Unit + E2E grün lokal und in CI (android, desktop, iphone)
- Keine Konsolenfehler
- Datenschutz: Inhalte bleiben auf dem Gerät, verschlüsselt gespeichert; keine neuen Netz-Hosts außerhalb der CSP; flüchtige Daten (Transkripte, Chats) nur so lange wie nötig
- Handy zuerst: 360 px ohne seitliches Scrollen, hell + dunkel, Tippziele ≥ 40 px, nichts unter der unteren Navigation, Eingaben überleben Neuzeichnen, App lädt nie von selbst neu
- Speicher schonen: nie zwei schwere Modelle gleichzeitig, kleine Modelle auf Handys, Absturz-Merker mit Rückfall
- Fehler sichtbar: Status je Verarbeitungsschritt, Fehler ins Diagnose-Protokoll, nie nur Toast
- README und CLAUDE.md aktuell

## 4. Diagnose-Standard
`src/diagnostics.js` aus der Vorlage: `createDiagnostics({ repo, version, info })` → `logErr`, `text`, `reportUrl`, `pending`, `markReported`; `crashMarker(name)`. In den Einstellungen „Diagnose“ mit Text, **„Fehlerbericht an Claude senden“** (vorausgefülltes, öffentliches GitHub-Issue, nur Technik) und Kopieren; nach neuen Fehlern fragt die Startseite einmal. Keine Tokens im Client, keine fremden Fehler-Tracker ohne Christians ausdrücklichen Wunsch.

## 5. Weitere Skills (in DEV-box/skills/external, Lizenzen siehe SOURCES.md)
`test-driven-development`, `systematic-debugging`, `verification-before-completion`, `writing-plans`, `brainstorming`, `requesting-code-review`, `receiving-code-review` (obra/superpowers, MIT) · `webapp-testing`, `frontend-design`, `skill-creator` (anthropics/skills, Apache 2.0). Bei Widerspruch gelten diese Regeln hier.

## 6. Rückmeldung an Christian
Er spricht oft per Sprache und will nach Updates kurze Berichte: was sich für ihn ändert, ob Tests/CI grün sind, was auf seinem echten Gerät nicht testbar war, höchstens eine Frage. Auf Deutsch.
