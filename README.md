# Retreat – Tagebuch, privat, mit lokaler KI

Retreat (früher „Bullet Journal“) ist ein Bullet Journal für dein Handy: Sprachnotizen, Daily Log, Wochen-, Monats- und Jahresziele,
Routinen-Tracker und Challenges. Alles bleibt verschlüsselt auf deinem Gerät.

## Was die App kann
- **Sprachnotizen**: großer Mikrofon-Knopf, frei reinsprechen. Beim Stopp werden daraus sofort Aufgaben (mit Datum, wenn genannt). Der erkannte Text wird nicht gespeichert, nur Aufgaben und Zusammenfassung. Die Aufnahme wird danach gelöscht (optional behalten).
- **Lokale Spracherkennung** (Whisper) wandelt die Aufnahme in Text um – auf dem Handy.
- **Lokale Zusammenfassung** (Qwen3) mit Themen und erkannten Vorhaben, die du per Tipp zum Wochenziel machst.
- **Systemischer Dialog**: Auf Wunsch geht die lokale KI deinen Eintrag mit systemischen Fragen mit dir durch
- **Gespräch** (auf dem Heimserver): einmal antippen und freihändig reden. Die App merkt, wann du fertig bist, und antwortet mit der Stimme des Macs. Antippen unterbricht, „Halt das fest“ speichert die Erkenntnisse, „Fertig“ beendet
  (zirkuläre Fragen, Wechselwirkungen, Ausnahmen, Ressourcen) und hält am Ende Erkenntnisse fest.
- **Ziele** für Woche, Monat, Jahr – mit Bullet-Journal-Zeichen (• offen, × erledigt, > verschoben, – gestrichen),
  Ziel-Check für offen gebliebene Ziele und „Alle übernehmen“.
- **Kalender-Erinnerungen** als .ics-Datei für Ziele, Routinen (wiederkehrend) und Challenges.
- **Routinen-Tracker** (Woche, Monat, Jahr) mit Serien und **Challenges** (7–100 Tage).

## Privatsphäre
- Daten liegen AES-256-verschlüsselt in IndexedDB. Der Schlüssel entsteht aus deinem Passwort (PBKDF2, 400.000 Runden)
  und existiert nur im Arbeitsspeicher, solange die App entsperrt ist. Nach 5 Minuten im Hintergrund sperrt sie sich.
- Eine Content-Security-Policy im Code verbietet jede Verbindung außer zur eigenen Seite und den Modell-Downloads
  (Hugging Face, GitHub). Es gibt keinen Server, kein Konto, kein Tracking.
- Vorlesen nutzt nur Offline-Stimmen des Geräts.
- Passwort vergessen = Daten weg. Mach ab und zu ein Backup (Einstellungen → Backup). Auch das Backup ist verschlüsselt.

## Online stellen (einmalig, ca. 5 Minuten)
Die App braucht eine https-Adresse, damit Mikrofon und KI im Handy-Browser funktionieren.
Der Server liefert nur den Programmcode aus – deine Einträge sieht er nie.

**GitHub Pages (kostenlos):**
1. Auf github.com ein neues Repository anlegen, z. B. `journal`.
2. „Add file → Upload files“, den **Inhalt** dieses Ordners hineinziehen (index.html muss oben liegen), „Commit“.
3. Settings → Pages → Branch `main`, Ordner `/ (root)` → Save.
4. Nach einer Minute ist die App unter `https://DEINNAME.github.io/journal/` erreichbar.

## Aufs Handy
- **Android**: Adresse in Chrome öffnen → Menü ⋮ → „Zum Startbildschirm hinzufügen“.
- **iPhone**: Adresse in Safari öffnen → Teilen → „Zum Home-Bildschirm“.
- Dann in der App: Benutzer und Passwort anlegen → „Los geht's“. Die KI lädt einmalig im Hintergrund (am besten im WLAN).

## Voraussetzungen für die KI
- Spracherkennung läuft in jedem aktuellen Browser.
- Zusammenfassung und Dialog brauchen WebGPU: aktuelles Chrome auf Android (neueres Handy) oder Safari ab iOS 26.
- Modelle: Leicht (ca. 0,5 GB), Standard (ca. 1,1 GB), Gründlich (ca. 2,3 GB, nur Top-Handys).
  Kleine lokale Modelle sind deutlich einfacher als große Cloud-KIs – für Zusammenfassen und Nachfragen reicht es.

## Entwicklung & Tests
Jede Änderung wird automatisch getestet (Regeln und Definition of Done: `CLAUDE.md`).

```bash
npm install
npm run hooks      # einmalig: Push nur, wenn alle Tests grün sind
npm test           # Unit-Tests (Logik) + End-to-End-Tests (Android und Desktop)
```

Die End-to-End-Tests nutzen ein simuliertes Mikrofon und eine simulierte KI (nur auf localhost aktiv) und decken ab:
Anmeldung und Konto, Sprechen → Stichpunkte → Aufgaben, Kalenderfrage, Rückfragen-Dialog, Tagebuch,
Ziele, Routinen, Challenges, Einstellungen, Verschlüsselung, Netzwerk-Abschottung, Stabilität und Darstellung.
Auf GitHub laufen dieselben Tests bei jedem Push (Reiter „Actions“).

## Fehler melden
Einstellungen → Diagnose → „Fehlerbericht an Claude senden“ öffnet ein fertig ausgefülltes GitHub-Issue
(nur Technik und Fehlermeldungen, keine Einträge). Nach einem Fehler fragt die App einmal von selbst nach.

## Auf dem Heimserver
Unter `/journal/` auf dem eigenen Mac übernimmt der Mac Spracherkennung und Zusammenfassung. Das Handy lädt keine Modelle. Der Text läuft schon beim Sprechen mit, nach dem Stopp fehlt nur noch das letzte Stück. Ist der Mac nicht erreichbar, bleibt die Aufnahme verschlüsselt auf dem Handy und wird später automatisch ausgewertet. Fehler werden als technischer Bericht automatisch gemeldet.
