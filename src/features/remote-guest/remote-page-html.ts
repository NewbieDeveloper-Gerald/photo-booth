/**
 * The tablet/phone guest screen (F22). Served by the booth with zero external dependencies,
 * darkroom styling, and responsive layouts across portrait phones, landscape phones, and tablets.
 */
export type RemotePageOptions = {
  /** Base path of this screen, e.g. `/remote/<token>/`; every URL below is relative to it. */
  eventName: string;
};

export function renderRemotePage(options: RemotePageOptions): string {
  const title = options.eventName ? `${escapeHtml(options.eventName)} · Photo booth` : 'Photo booth';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0c0d10">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'">
<title>${title}</title>
<style>
  :root {
    --page:#0c0d10; --card:#14161b; --inset:#1d2027; --stage:#050608;
    --ink:#f4f5f7; --ink-soft:#d1d5de; --ink-muted:#9da4b2;
    --primary:#e5a93c; --on-primary:#111216; --accent:#2b2314;
    --line:#272b35; --line-strong:#3b4252; --danger:#f87171;
    color-scheme: dark;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; height: 100%; }
  body {
    display: flex; flex-direction: column; min-height: 100dvh; gap: 0;
    background: var(--page); color: var(--ink);
    font-family: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif;
    touch-action: manipulation; overscroll-behavior: none;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }
  header {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 92px 10px 16px; min-height: 48px; flex: none;
    background: var(--card); border-bottom: 1px solid var(--line);
  }
  header img { max-height: 30px; max-width: 34vw; border-radius: 5px; object-fit: contain; }
  header .name { font-size: 13px; font-weight: 700; letter-spacing: .04em; color: var(--ink); margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  main {
    flex: 1; display: grid; grid-template-rows: minmax(0, 1fr) auto;
    gap: 12px; padding: 12px 16px 16px; min-height: 0;
  }
  .stage {
    position: relative; border-radius: 12px; overflow: hidden;
    background: var(--stage); border: 1px solid var(--line);
    min-height: 160px; display: grid; place-items: center;
  }
  .preview { width: 100%; height: 100%; object-fit: cover; display: block; }
  .stage-overlay {
    position: absolute; inset: 0; display: grid; place-items: center;
    padding: 18px; text-align: center; background: #050608cf; color: #fff;
  }
  .stage-overlay[hidden] { display: none; }
  .stage-overlay.clear { background: none; }
  .stage-overlay .sub { color: #ffffffd6; }
  .stage-overlay .headline { text-shadow: 0 4px 24px #0009; }
  /* No paragraph margin: at this size a default 1em margin pushes the number out of the stage. */
  .countdown {
    margin: 0; font-size: clamp(68px, 18vmin, 180px); font-weight: 800; line-height: 1;
    color: #fff; font-variant-numeric: tabular-nums; text-shadow: 0 8px 40px #000a;
  }
  .headline { font-size: clamp(18px, 3.2vw, 28px); font-weight: 700; margin: 0 0 6px; letter-spacing: -.015em; }
  .sub { margin: 0; font-size: 14px; line-height: 1.45; color: var(--ink-muted); max-width: 44ch; }
  .actions { display: grid; gap: 10px; align-content: start; }
  .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
  button {
    min-height: 52px; border-radius: 10px; padding: 12px 16px; font: inherit; font-size: 15px; font-weight: 650;
    color: var(--ink); background: var(--inset); border: 1px solid var(--line-strong);
    cursor: pointer; touch-action: manipulation; transition: opacity .15s ease, border-color .15s ease;
  }
  button:active:not(:disabled) { opacity: .82; }
  button:disabled { opacity: .4; cursor: not-allowed; }
  button.primary { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  button.accent { background: var(--accent); color: var(--ink); border-color: var(--primary); }
  button.ghost { background: var(--card); color: var(--ink); border: 1px solid var(--line-strong); }
  button.danger { background: var(--danger); color: var(--on-primary); border-color: var(--danger); }
  .slots { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
  .slot { display: grid; gap: 6px; padding: 8px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); text-align: center; }
  .slot span { font-size: 12px; color: var(--ink-muted); }
  .slot button { min-height: 40px; font-size: 13px; padding: 8px 10px; }
  .notice { margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); font-size: 13px; line-height: 1.5; color: var(--ink-soft); max-height: 28vh; overflow: auto; }
  .share { margin: 0; }
  .share a {
    display: flex; align-items: center; justify-content: center; min-height: 44px; padding: 10px 14px;
    border-radius: 10px; border: 1px solid var(--line-strong); background: var(--card);
    color: var(--primary); font-size: 14px; font-weight: 600; text-decoration: none;
  }
  .conn { position: fixed; left: 0; right: 0; bottom: 0; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: #261e0d; color: #fbbf24; border-top: 1px solid #fbbf2444; font-weight: 650; text-align: center; font-size: 13px; }
  .conn[hidden] { display: none; }
  .stream-warning { margin: 8px 0 0; font-size: 13px; color: var(--danger); }

  /* Compact landscape phones: side-by-side so the camera stays tall and controls stay reachable */
  @media (orientation: landscape) and (max-height: 540px) {
    header { min-height: 42px; padding: 6px 92px 6px 14px; }
    main { grid-template-columns: minmax(0, 1.35fr) minmax(220px, .8fr); grid-template-rows: minmax(0, 1fr); gap: 12px; padding: 10px 14px 12px; }
    .actions { align-content: center; overflow-y: auto; }
    .row { grid-template-columns: 1fr; }
    button { min-height: 46px; font-size: 14px; }
  }

  /* Tablets and wide displays */
  @media (min-width: 900px) {
    main { grid-template-columns: minmax(0, 1.35fr) minmax(320px, .65fr); grid-template-rows: minmax(0, 1fr); padding: 16px 20px 20px; gap: 16px; }
    .actions { align-content: center; overflow: auto; }
  }
</style>
</head>
<body>
<header>
  <img id="logo" alt="" hidden>
  <p class="name" id="event-name">Photo booth</p>
</header>
<main>
  <section class="stage" aria-live="polite">
    <img class="preview" id="preview" src="stream.mjpg" alt="Live camera preview from the booth">
    <div class="stage-overlay" id="stage-overlay">
      <div>
        <p class="countdown" id="countdown" hidden></p>
        <h1 class="headline" id="headline">Connecting to the booth…</h1>
        <p class="sub" id="sub">Keep this page open; the booth does the work.</p>
        <p class="stream-warning" id="stream-warning" hidden></p>
      </div>
    </div>
  </section>
  <section class="actions" id="actions">
    <p class="notice" id="notice" hidden></p>
    <div class="slots" id="slots"></div>
    <div class="row" id="buttons"></div>
    <p class="share" id="share" hidden></p>
  </section>
</main>
<div class="conn" id="conn" hidden>Reconnecting to the booth…</div>
<script src="app.js"></script>
</body>
</html>
`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
}

/**
 * The tablet/phone behaviour. Plain script served from the booth's own origin with a strict CSP;
 * every command it sends is one the booth's command gate accepts for that stage.
 */
export const REMOTE_APP_JS = `(function () {
  'use strict';
  var el = function (id) { return document.getElementById(id); };
  var socket = null;
  var retryDelay = 1000;
  var retryTimer = null;
  var view = null;
  var lastCommandAt = 0;

  function send(type, extra) {
    // One touch per 600 ms: a double tap must not start two sessions.
    var now = Date.now();
    if (!socket || socket.readyState !== 1 || now - lastCommandAt < 600) return;
    lastCommandAt = now;
    var command = { type: type };
    if (extra) for (var key in extra) command[key] = extra[key];
    socket.send(JSON.stringify(command));
  }

  function setConnection(connected) {
    el('conn').hidden = connected;
  }

  function renderCountdown(value) {
    var node = el('countdown');
    if (value === null || value === undefined) { node.hidden = true; node.textContent = ''; return; }
    node.hidden = false;
    node.textContent = String(value);
  }

  function button(label, className, onClick, disabled) {
    var node = document.createElement('button');
    node.type = 'button';
    node.textContent = label;
    node.className = className;
    node.disabled = Boolean(disabled);
    node.addEventListener('click', onClick);
    return node;
  }

  function render(viewData) {
    view = viewData;
    el('event-name').textContent = viewData.eventName || 'Photo booth';
    var logo = el('logo');
    if (viewData.logoUrl) { logo.hidden = false; logo.src = viewData.logoUrl; } else { logo.hidden = true; logo.removeAttribute('src'); }
    var headline = viewData.stage === 'ready'
      ? (viewData.welcomeText || 'Ready when you are')
      : (viewData.stage === 'finished' ? (viewData.thankYouText || 'Your photos are ready') : (viewData.message || ''));
    el('headline').textContent = headline;
    var subText = viewData.stage === 'ready' || viewData.stage === 'finished' ? (viewData.message || '') : '';
    el('sub').textContent = subText && subText !== headline ? subText : '';
    var counting = viewData.stage === 'capturing' && viewData.countdown !== null;
    renderCountdown(counting ? viewData.countdown : null);
    // Counting down, the number sits on the live picture: the scrim steps aside so the guest sees
    // the pose being taken and not a grey box. Hiding the overlay would take the number with it.
    el('stage-overlay').classList.toggle('clear', counting);

    var notice = el('notice');
    if (viewData.stage === 'consent') {
      notice.hidden = false;
      notice.textContent = viewData.consentText || 'Photos stay on the booth, and the private link to them expires.';
    } else { notice.hidden = true; }

    var share = el('share');
    if (viewData.stage === 'finished' && viewData.shareUrl) {
      share.hidden = false;
      share.textContent = '';
      var link = document.createElement('a');
      link.href = viewData.shareUrl;
      link.textContent = 'Download photos';
      share.appendChild(link);
    } else { share.hidden = true; }

    var slots = el('slots');
    slots.textContent = '';
    if (viewData.stage === 'review') {
      viewData.slots.forEach(function (slot) {
        var card = document.createElement('div');
        card.className = 'slot';
        var label = document.createElement('span');
        label.textContent = slot.filled ? 'Photo ' + slot.slotNumber : 'Photo ' + slot.slotNumber + ' pending';
        card.appendChild(label);
        card.appendChild(button('Retake', 'ghost', function () { send('retake', { slotNumber: slot.slotNumber }); }, !slot.filled));
        slots.appendChild(card);
      });
    }

    var buttons = el('buttons');
    buttons.textContent = '';
    if (viewData.stage === 'ready') buttons.appendChild(button('Start session', 'primary', function () { send('start'); }));
    if (viewData.stage === 'consent') buttons.appendChild(button('I agree · start', 'primary', function () { send('consent'); }));
    if (viewData.stage === 'review') buttons.appendChild(button('Use these photos', 'primary', function () { send('continue'); }));
    if (viewData.stage === 'finished') {
      buttons.appendChild(button('Print another', 'ghost', function () { send('reprint'); }));
      buttons.appendChild(button('New session', 'primary', function () { send('done'); }));
    }
    if (viewData.stage === 'paused' || viewData.stage === 'busy' || viewData.stage === 'off') {
      buttons.appendChild(button('Try again', 'ghost', function () { reconnect(true); }));
    }
  }

  function connect() {
    var protocol = location.protocol === 'https:' ? 'wss://' : 'ws://';
    var ws = new WebSocket(protocol + location.host + location.pathname + 'ws');
    socket = ws;
    ws.addEventListener('open', function () {
      if (ws !== socket) return;
      retryDelay = 1000;
      setConnection(true);
    });
    ws.addEventListener('message', function (event) {
      if (ws !== socket) return;
      try { render(JSON.parse(event.data)); } catch (error) { /* ignore a malformed frame */ }
    });
    ws.addEventListener('close', function () {
      if (ws !== socket) return;
      setConnection(false);
      if (!view || view.stage === 'off') el('headline').textContent = 'Reconnecting…';
      scheduleReconnect();
    });
    ws.addEventListener('error', function () {
      if (ws !== socket) return;
      el('stream-warning').hidden = false;
      el('stream-warning').textContent = 'The booth link dropped. Photos are still kept on the booth.';
    });
  }

  function scheduleReconnect() {
    if (retryTimer) return;
    retryTimer = setTimeout(function () { retryTimer = null; connect(); }, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 8000);
  }

  function reconnect(immediate) {
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    var previous = socket;
    socket = null;
    if (previous) { try { previous.close(); } catch (error) { /* already closed */ } }
    if (immediate) { retryDelay = 1000; connect(); }
  }

  var preview = el('preview');
  preview.addEventListener('error', function () {
    var warning = el('stream-warning');
    warning.hidden = false;
    warning.textContent = 'The camera preview is unavailable. The booth screen still works, and photos are taken on the booth.';
  });
  preview.addEventListener('load', function () {
    var warning = el('stream-warning');
    warning.hidden = true;
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && (!socket || socket.readyState > 1)) reconnect(true);
  });

  connect();
})();
`;
