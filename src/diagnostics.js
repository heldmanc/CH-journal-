// Diagnose-Standard für alle Apps (aus heldmanc/DEV-box).
// Sammelt Fehlermeldungen (nie Nutzerinhalte), baut den Diagnose-Text und einen Link zu einem
// vorausgefüllten GitHub-Issue. Es wird nichts automatisch gesendet: der Nutzer tippt auf GitHub „Submit“.

/** Link zu einem vorausgefüllten GitHub-Issue (Titel beginnt mit „Diagnose“, Label „diagnose“). */
export function issueUrl(repo, title, body, max = 6000) {
  const b = String(body).length > max ? String(body).slice(0, max) + '\n…(gekürzt)' : String(body);
  return `https://github.com/${repo}/issues/new?` + new URLSearchParams({ labels: 'diagnose', title, body: b });
}

/**
 * @param {object} o
 * @param {string} o.repo     z. B. 'heldmanc/MeineApp'
 * @param {string} o.version  App-Version (gleich dem Service-Worker-Cache-Namen halten)
 * @param {() => string[]} [o.info]  zusätzliche Zeilen (Modelle, Zähler …) — keine Inhalte!
 * @param {Storage} [o.storage]      localStorage (für Tests austauschbar)
 * @param {string} [o.key]           Speicher-Präfix
 */
export function createDiagnostics({ repo, version, info = () => [], storage = globalThis.localStorage, key = 'app', max = 15 }) {
  const K = `${key}.diag`, R = `${key}.reported`;
  const read = (k, d) => { try { return JSON.parse(storage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { storage.setItem(k, JSON.stringify(v)); } catch {} };
  const errors = read(K, []);
  const nav = globalThis.navigator || {};

  function logErr(step, err) {
    errors.push(`${new Date().toISOString().slice(0, 19)} ${step}: ${String(err?.message || err).slice(0, 200)}`);
    while (errors.length > max) { errors.shift(); write(R, Math.max(0, read(R, 0) - 1)); }
    write(K, errors);
  }
  function text() {
    return [
      `Version: ${version} · Cache ${nav.serviceWorker?.controller ? 'aktiv' : 'aus'}`,
      `Browser: ${String(nav.userAgent || '?').replace(/\s*\(KHTML[^)]*\)/, '').slice(0, 160)}`,
      `Arbeitsspeicher: ${nav.deviceMemory ? nav.deviceMemory + ' GB' : 'unbekannt'}`,
      ...info(),
      'Letzte Fehler:', ...(errors.length ? errors.slice(-8) : ['keine'])
    ].join('\n');
  }
  const reportUrl = () => issueUrl(repo, `Diagnose ${version}: ${errors.length ? errors[errors.length - 1].slice(20, 90) : 'Bericht'}`,
    '<!-- Automatischer Bericht aus der App. Enthält keine Inhalte. Optional unten beschreiben, was passiert ist. -->\n\n```\n' + text() + '\n```\n\nWas ist passiert?\n');
  /** Neue, noch nicht gemeldete Fehler vorhanden? (Startseite fragt dann einmal nach) */
  const pending = () => errors.length > read(R, 0);
  const markReported = () => write(R, errors.length);
  return { errors, logErr, text, reportUrl, pending, markReported };
}

/** Merker für Absturzerkennung: vor riskanten Schritten setzen, danach löschen. Steht er beim Start noch da → Absturz. */
export function crashMarker(name, storage = globalThis.localStorage) {
  const k = `crash.${name}`;
  let found = null; try { found = storage.getItem(k); storage.removeItem(k); } catch {}
  return { found, set: v => { try { storage.setItem(k, String(v)); } catch {} }, clear: () => { try { storage.removeItem(k); } catch {} } };
}
