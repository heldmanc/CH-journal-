// Baustein „feedback“ (DEV-box/bausteine/feedback): Blase unten rechts, über die man per Sprache oder Text etwas melden kann.
// AppFeedback({ app: 'haushalt', send: 'api/feedback', listen: 'api/feedback/listen', logs: () => diagText(), person: () => name, view: () => 'heute', bottom: 20 })
// → { show(true|false), open() }. Eigenes Schatten-DOM, damit es in jeder App gleich aussieht und nichts stört.
(function (root) {
  const CSS = `:host{all:initial}*{box-sizing:border-box;font:17px/1.45 system-ui,sans-serif}[hidden]{display:none!important}
.w{--bg:#fffdf8;--ink:#23302a;--soft:#5c6a62;--line:#d5d0c3;--acc:#23302a;--on:#fff;--rec:#c0392b;color:var(--ink)}
@media(prefers-color-scheme:dark){.w{--bg:#252a27;--ink:#e9ece6;--soft:#a3aea7;--line:#465049;--acc:#e9ece6;--on:#1b1e1c;--rec:#ff8a7a}}
button{min-height:48px;padding:0 18px;border:0;border-radius:12px;background:var(--acc);color:var(--on);font-weight:600;cursor:pointer}
button:disabled{opacity:.5}button.g{background:none;color:var(--ink);border:1px solid var(--line)}:focus-visible{outline:3px solid #4a90d9;outline-offset:2px}
.b{position:fixed;right:calc(14px + env(safe-area-inset-right));z-index:8;width:48px;height:48px;padding:0;border-radius:50%;display:grid;place-items:center;box-shadow:0 2px 8px #0004;opacity:.92}
.o{position:fixed;inset:0;z-index:60;background:#0008;display:flex;align-items:flex-end;justify-content:center}
.s{width:100%;max-width:520px;max-height:92vh;overflow:auto;background:var(--bg);border-radius:20px 20px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom))}
@media(min-width:600px){.o{align-items:center}.s{border-radius:20px}}
.r{display:flex;gap:10px;align-items:center;margin-top:12px}.r>*{flex:1}.h{margin:0}.r>.x{flex:none}h2{font-size:21px;font-weight:700;margin:0;flex:1}
.k[aria-pressed=true]{background:var(--acc);color:var(--on)}.rec{width:100%;margin-top:14px;min-height:60px}.rec.on{background:var(--rec);color:#fff}
textarea{width:100%;min-height:110px;margin-top:12px;padding:12px;border:1px solid var(--line);border-radius:12px;background:none;color:var(--ink);resize:vertical}
p{margin:10px 0 0;color:var(--soft);font-size:14.5px}p.m{color:var(--ink);font-size:16px}`;
  const ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5" stroke-linecap="round"/></svg>';

  const NICHTS = 'Ich habe nichts gehört. Versuch es noch einmal.';
  /** Aufnahme → 16 kHz, mono, 16 Bit: das Format, das der Mac versteht */
  async function toPcm(blob) {
    const Ctx = root.AudioContext || root.webkitAudioContext, c = new Ctx();
    let a; try { a = await c.decodeAudioData(await blob.arrayBuffer()); } catch (e) { throw new Error(NICHTS); /* zu kurz: leer oder nicht lesbar */ } finally { c.close(); }
    const o = new OfflineAudioContext(1, Math.max(1, Math.ceil(a.duration * 16000)), 16000), s = o.createBufferSource(); s.buffer = a; s.connect(o.destination); s.start();
    const f = (await o.startRendering()).getChannelData(0), out = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) out[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
    return out;
  }

  root.AppFeedback = function ({ app, send = '/api/feedback', listen = '/api/ai/listen', logs = () => '', person = () => '', view = () => '', bottom = 20, maxSeconds = 180 }) {
    const host = document.createElement('div'), sh = host.attachShadow({ mode: 'open' }), $ = s => sh.querySelector(s);
    try { const css = new CSSStyleSheet(); css.replaceSync(CSS); sh.adoptedStyleSheets = [css]; } catch (e) { const st = document.createElement('style'); st.textContent = CSS; sh.append(st); }
    const box = document.createElement('div'); box.className = 'w'; box.hidden = true;
    box.innerHTML = `<button class="b" aria-label="Feedback geben">${ICON}</button><div class="o" hidden><div class="s" role="dialog" aria-modal="true" aria-labelledby="t">
      <div class="r h"><h2 id="t">Was möchtest du melden?</h2><button class="g x">Schließen</button></div>
      <div class="r"><button class="g k" data-k="idee" aria-pressed="true">Idee</button><button class="g k" data-k="problem" aria-pressed="false">Problem</button></div>
      <button class="rec">Tippen und sprechen</button>
      <textarea aria-label="Deine Meldung" placeholder="Oder hier schreiben"></textarea>
      <p class="m" role="status"></p><p>App, Ansicht und technische Protokolle gehen automatisch mit.</p>
      <div class="r"><button class="go">Absenden</button></div></div></div>`;
    sh.append(box); document.body.append(host);
    $('.b').style.bottom = `calc(${bottom}px + env(safe-area-inset-bottom))`;
    const text = $('textarea'), say = m => { $('.m').textContent = m || ''; };
    let kind = 'idee', rec = null, busy = false, back = null;

    const paint = () => { sh.querySelectorAll('.k').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind)); $('.rec').classList.toggle('on', !!rec); $('.rec').textContent = rec ? 'Fertig gesprochen' : 'Tippen und sprechen'; $('.rec').disabled = busy; $('.go').disabled = busy || !!rec; };
    async function post(url, body, type) {
      let r; try { r = await root.fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': type }, body, signal: AbortSignal.timeout(180000) }); } catch (e) { throw new Error('Der Mac ist gerade nicht erreichbar. Dein Text bleibt hier stehen.'); }
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Das hat nicht geklappt.'); return j;
    }
    async function record() {
      if (rec) return rec.stop();
      if (busy) return; busy = true; paint(); say('');
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { busy = false; paint(); return say('Das Mikrofon ist nicht freigegeben. Du kannst auch schreiben.'); }
      busy = false;
      if ($('.o').hidden) { stream.getTracks().forEach(t => t.stop()); return paint(); }
      const parts = [], r = rec = new MediaRecorder(stream), stop = setTimeout(() => r.state === 'recording' && r.stop(), maxSeconds * 1000);
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = async () => {
        clearTimeout(stop); stream.getTracks().forEach(t => t.stop()); rec = null; if (r.drop) return paint();
        busy = true; paint(); say('Dein Mac schreibt mit …');
        try { const t = (await post(listen, await toPcm(new Blob(parts, { type: r.mimeType })), 'application/octet-stream')).text; if (t) text.value = (text.value.trim() + ' ' + t).trim(); say(t ? 'Stimmt das so? Du kannst es noch ändern.' : NICHTS); }
        catch (e) { say(/erreichbar/.test(e.message) ? 'Der Mac ist gerade nicht erreichbar. Du kannst auch schreiben.' : e.message); }
        busy = false; paint();
      };
      r.start(); say('Ich höre zu.'); paint();
    }
    async function submit() {
      const t = text.value.trim(); if (busy || rec) return; if (!t) return say('Sprich oder schreib kurz, worum es geht.');
      busy = true; paint(); say('Wird gesendet …');
      const safe = f => { try { return String(f() || ''); } catch (e) { return ''; } };
      try { await post(send, JSON.stringify({ app, kind, text: t, person: safe(person), view: safe(view), logs: safe(logs) }), 'application/json'); text.value = ''; say('Danke! Deine Meldung ist angekommen.'); setTimeout(() => { if (!text.value && !rec) close(); }, 1800); }
      catch (e) { say(e.message); }
      busy = false; paint();
    }
    function open() { back = document.activeElement; $('.o').hidden = false; say(''); paint(); $('.rec').focus(); }
    function close() { if (rec) { rec.drop = true; rec.stop(); } $('.o').hidden = true; if (back && back.focus) back.focus(); }
    sh.addEventListener('click', e => {
      e.stopPropagation(); const b = e.target.closest('button');
      if (e.target.classList.contains('o') || (b && b.classList.contains('x'))) return close();
      if (!b) return;
      if (b.classList.contains('b')) open(); else if (b.dataset.k) { kind = b.dataset.k; paint(); } else if (b.classList.contains('rec')) record(); else if (b.classList.contains('go')) submit();
    });
    sh.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    return { open, close, show(on) { box.hidden = !on; if (!on) close(); } };
  };
})(typeof self !== 'undefined' ? self : globalThis);
