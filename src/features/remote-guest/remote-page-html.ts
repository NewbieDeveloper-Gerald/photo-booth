/**
 * Fullscreen landscape customer-facing booth screen (F22).
 *
 * Self-service flow: Home (large centered camera button) -> Template selection -> Capture
 * (countdown + shutter per slot) -> Review (tap any photo to Retake or Keep + Done/Continue) ->
 * Final result -> automatic reset to Home. Zero title bar, zero corner thumbnail, zero modals.
 */
export type RemotePageOptions = {
  /** Event name for the document title. */
  eventName: string;
};

export function renderRemotePage(options: RemotePageOptions): string {
  const title = options.eventName ? `${escapeHtml(options.eventName)} · Photo booth` : 'Photo booth';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#050608">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'none'">
<title>${title}</title>
<style>
  :root {
    --page:#050608; --card:#14161b; --inset:#1d2027; --stage:#050608;
    --ink:#f4f5f7; --ink-soft:#d1d5de; --ink-muted:#9da4b2;
    --primary:#e5a93c; --on-primary:#111216; --line:#272b35; --line-strong:#3b4252;
    --danger:#f87171;
    --slot-1:#f2704a; --slot-2:#cfe86b; --slot-3:#8fd3e8; --slot-4:#2f6f8f;
    color-scheme: dark;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  [hidden] { display: none !important; }
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; }
  body {
    position: relative; width: 100%; height: 100dvh;
    background: var(--page); color: var(--ink);
    font-family: "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif;
    touch-action: manipulation; overscroll-behavior: none; user-select: none;
  }

  /* Fullscreen optical camera background */
  .stage {
    position: fixed; inset: 0; background: var(--stage);
    display: grid; place-items: center; overflow: hidden;
  }
  .preview { width: 100%; height: 100%; object-fit: cover; display: block; transform: scaleX(-1); }
  .preview.dim { opacity: .22; transition: opacity .2s ease; }

  .stage-overlay {
    position: fixed; inset: 0; z-index: 2;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
    text-align: center; background: #050608c4; color: #fff;
  }
  .stage-overlay[hidden] { display: none; }
  .stage-overlay.clear { background: none; }
  .stage-overlay .sub { color: #ffffffd6; }
  .stage-overlay .headline { text-shadow: 0 4px 24px #0009; }

  /* Home screen: one large centered camera capture button */
  .home-wrap { display: grid; place-items: center; gap: 16px; }
  .shutter-btn {
    display: grid; place-items: center;
    width: clamp(112px, 28vmin, 176px); height: clamp(112px, 28vmin, 176px);
    border-radius: 50%; border: 4px solid #ffffff38; padding: 0;
    background: var(--primary); color: var(--on-primary);
    box-shadow: 0 20px 60px #000a; cursor: pointer;
    transition: transform .14s ease, opacity .14s ease;
  }
  .shutter-btn:active:not(:disabled) { transform: scale(.94); }
  .shutter-btn:disabled { opacity: .4; cursor: not-allowed; }
  .shutter-btn svg { width: 46%; height: 46%; }

  /* Capture HUD */
  .capture-hud { display: grid; place-items: center; gap: 10px; }
  .slot-pill {
    position: fixed; top: max(14px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%);
    padding: 6px 16px; border-radius: 999px; background: #14161be0; border: 1px solid var(--line-strong);
    color: var(--ink); font-size: clamp(12px, 2.2vmin, 15px); font-weight: 650; letter-spacing: .06em; text-transform: uppercase;
  }
  .pose-cue {
    margin: 0; padding: 5px 16px; border-radius: 999px;
    background: var(--primary); color: var(--on-primary);
    font-size: clamp(12px, 2.4vmin, 15px); font-weight: 800; letter-spacing: .12em; text-transform: uppercase;
  }
  /* No paragraph margin: at this size a default 1em margin pushes the number out of the stage. */
  .countdown {
    margin: 0; font-size: clamp(72px, 28vmin, 180px); font-weight: 800; line-height: 1;
    color: #fff; font-variant-numeric: tabular-nums; text-shadow: 0 8px 40px #000b;
  }

  .headline { font-size: clamp(18px, 4vmin, 28px); font-weight: 700; margin: 0 0 6px; letter-spacing: -.015em; }
  .sub { margin: 0; font-size: clamp(13px, 2.5vmin, 15px); line-height: 1.4; color: var(--ink-muted); max-width: 44ch; }
  .stream-warning { margin: 10px 0 0; font-size: 13px; color: var(--danger); }

  /* Template selection (landscape-optimized, zero overlap) */
  .panel-screen {
    position: fixed; inset: 0; z-index: 3;
    display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
    padding: max(14px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
    background: #050608e8;
  }
  .panel-screen[hidden] { display: none; }
  .panel-title { margin: 0; font-size: clamp(17px, 3.6vmin, 24px); font-weight: 700; text-align: center; color: var(--ink); }

  .template-list {
    flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center;
    gap: clamp(10px, 2vw, 18px); overflow-x: auto; overflow-y: hidden; padding: 4px 8px;
  }
  .tpl-card {
    flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; gap: 8px;
    width: clamp(128px, 22vw, 188px); max-height: 100%; padding: 10px;
    border-radius: 12px; border: 2px solid var(--line); background: var(--card); color: var(--ink);
    cursor: pointer; transition: border-color .15s ease, transform .14s ease;
  }
  .tpl-card:active { transform: scale(.97); border-color: var(--primary); }
  .tpl-card.selected { border-color: var(--primary); }
  .tpl-art {
    position: relative; height: clamp(108px, 44dvh, 220px); max-width: 100%;
    border-radius: 4px; background: #f4f5f7; overflow: hidden;
  }
  .tpl-box {
    position: absolute; display: grid; place-items: center; border-radius: 2px;
    font-size: 12px; font-weight: 800; color: #0c0d10;
  }
  .tpl-box.n1 { background: var(--slot-1); }
  .tpl-box.n2 { background: var(--slot-2); }
  .tpl-box.n3 { background: var(--slot-3); }
  .tpl-box.n4 { background: var(--slot-4); color: #f4f5f7; }
  .tpl-name { font-size: clamp(12px, 2.2vmin, 14px); font-weight: 650; text-align: center; line-height: 1.2; }
  .tpl-meta { font-size: 11px; color: var(--ink-muted); }

  /* Review screen: grid of all session photos + Done/Continue bar */
  .review-grid {
    flex: 1; min-height: 0; display: grid;
    grid-template-columns: repeat(auto-fit, minmax(clamp(120px, 22vw, 220px), 1fr));
    gap: clamp(10px, 1.8vw, 16px); align-items: center; justify-items: center;
    overflow: hidden;
  }
  .review-tile {
    position: relative; width: 100%; height: 100%; max-height: 62dvh;
    padding: 0; border-radius: 12px; border: 2px solid var(--line-strong);
    background: var(--card); overflow: hidden; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
  }
  .review-tile:active { border-color: var(--primary); transform: scale(.98); }
  .review-tile img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .review-badge {
    position: absolute; left: 8px; bottom: 8px; padding: 4px 10px;
    border-radius: 999px; background: #050608cc; color: #fff;
    font-size: 12px; font-weight: 650;
  }
  .review-footer {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex: none;
  }
  .review-hint { margin: 0; font-size: clamp(12px, 2.2vmin, 14px); color: var(--ink-muted); }

  /* Per-photo Retake / Keep dialog */
  .photo-modal {
    position: fixed; inset: 0; z-index: 6;
    display: flex; align-items: center; justify-content: center;
    padding: max(14px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
    background: #050608e6;
  }
  .photo-modal[hidden] { display: none; }
  .photo-modal-card {
    display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(180px, .65fr);
    align-items: center; gap: 16px; width: min(760px, 94vw); max-height: 88dvh;
    padding: 16px; border-radius: 14px; border: 1px solid var(--line-strong); background: var(--card);
  }
  .photo-modal-img { width: 100%; max-height: 76dvh; object-fit: contain; border-radius: 8px; background: var(--stage); }
  .photo-modal-actions { display: grid; gap: 10px; }
  .photo-modal-actions h2 { margin: 0 0 4px; font-size: clamp(16px, 3vmin, 20px); }

  /* Final Result screen: landscape 2-column split */
  .finished-grid {
    flex: 1; min-height: 0; display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(200px, .7fr);
    align-items: center; gap: clamp(14px, 2.5vw, 28px);
  }
  .finished-stage {
    height: 100%; min-height: 0; display: grid; place-items: center; overflow: hidden;
  }
  .finished-img {
    max-width: 100%; max-height: 78dvh; object-fit: contain;
    border-radius: 8px; box-shadow: 0 18px 48px #000a;
  }
  .finished-actions { display: grid; gap: 10px; align-content: center; }

  button.btn, a.btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    min-height: clamp(44px, 10dvh, 56px); padding: 10px 20px; border-radius: 10px;
    font: inherit; font-size: clamp(14px, 2.8vmin, 17px); font-weight: 700;
    color: var(--ink); background: var(--inset); border: 1px solid var(--line-strong);
    text-decoration: none; cursor: pointer; touch-action: manipulation;
  }
  button.btn:active:not(:disabled), a.btn:active { opacity: .82; }
  button.btn:disabled { opacity: .4; cursor: not-allowed; }
  button.btn.primary { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
  button.btn.ghost, a.btn.ghost { background: var(--card); color: var(--ink); }

  .conn {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
    padding: 8px 16px calc(8px + env(safe-area-inset-bottom));
    background: #261e0d; color: #fbbf24; border-top: 1px solid #fbbf2444;
    font-weight: 650; text-align: center; font-size: 13px;
  }
  .conn[hidden] { display: none; }
</style>
</head>
<body>
<section class="stage" aria-live="polite">
  <img class="preview" id="preview" src="stream.mjpg" alt="Live camera preview from the booth">
</section>

<div class="stage-overlay" id="stage-overlay">
  <div class="home-wrap" id="home-wrap" hidden>
    <button type="button" class="shutter-btn" id="home-capture" aria-label="Start photo session">
      <svg viewBox="0 0 48 36" aria-hidden="true" focusable="false">
        <rect x="2" y="8" width="44" height="26" rx="5" fill="none" stroke="currentColor" stroke-width="3.2"/>
        <path d="M16 8 18.6 3h10.8L32 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>
        <circle cx="24" cy="21" r="7.5" fill="none" stroke="currentColor" stroke-width="3.2"/>
      </svg>
    </button>
  </div>

  <div class="capture-hud" id="capture-hud" hidden>
    <div class="slot-pill" id="slot-pill"></div>
    <p class="pose-cue" id="pose-cue" hidden></p>
    <p class="countdown" id="countdown" hidden></p>
  </div>

  <div id="status-wrap">
    <h1 class="headline" id="headline">Connecting to the booth…</h1>
    <p class="sub" id="sub">Please wait a moment.</p>
    <p class="stream-warning" id="stream-warning" hidden></p>
    <div id="status-actions" style="margin-top:14px"></div>
  </div>
</div>

<section class="panel-screen" id="template-screen" hidden aria-label="Choose a template">
  <h1 class="panel-title">Choose a template</h1>
  <div class="template-list" id="template-list"></div>
</section>

<section class="panel-screen" id="review-screen" hidden aria-label="Review your photos">
  <h1 class="panel-title">Review your photos</h1>
  <div class="review-grid" id="slots"></div>
  <div class="review-footer">
    <p class="review-hint">Tap any photo to Retake or Keep</p>
    <button type="button" class="btn primary" id="review-continue">Done / Continue</button>
  </div>
</section>

<section class="panel-screen" id="finished-screen" hidden aria-label="Your finished photos">
  <div class="finished-grid">
    <div class="finished-stage">
      <img class="finished-img" id="finished-img" alt="Finished photo layout" hidden>
      <p class="headline" id="finished-fallback">Your photos are ready!</p>
    </div>
    <div class="finished-actions" id="buttons"></div>
  </div>
</section>

<div class="photo-modal" id="photo-modal" hidden role="dialog" aria-modal="true" aria-label="Photo options">
  <div class="photo-modal-card">
    <img class="photo-modal-img" id="photo-modal-img" alt="Selected photo">
    <div class="photo-modal-actions">
      <h2 id="photo-modal-title">Photo 1</h2>
      <button type="button" class="btn primary" id="modal-retake">Retake</button>
      <button type="button" class="btn ghost" id="modal-keep">Keep</button>
    </div>
  </div>
</div>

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
 * Customer screen controller: WebSocket state sync + whitelisted commands only.
 */
export const REMOTE_APP_JS = `(function () {
  'use strict';
  var el = function (id) { return document.getElementById(id); };
  var socket = null;
  var retryDelay = 1000;
  var retryTimer = null;
  var view = null;
  var lastCommandAt = 0;
  var selectedReviewSlot = null;

  function send(type, extra) {
    var now = Date.now();
    if (!socket || socket.readyState !== 1 || now - lastCommandAt < 500) return;
    lastCommandAt = now;
    var command = { type: type };
    if (extra) for (var key in extra) command[key] = extra[key];
    socket.send(JSON.stringify(command));
  }

  function setConnection(connected) {
    el('conn').hidden = connected;
  }

  function makeBtn(label, cls, onClick, disabled) {
    var node = document.createElement('button');
    node.type = 'button';
    node.textContent = label;
    node.className = 'btn ' + cls;
    node.disabled = Boolean(disabled);
    node.addEventListener('click', onClick);
    return node;
  }

  function closePhotoModal() {
    selectedReviewSlot = null;
    el('photo-modal').hidden = true;
  }

  function openPhotoModal(slotNumber, imgSrc) {
    selectedReviewSlot = slotNumber;
    el('photo-modal-title').textContent = 'Photo ' + slotNumber;
    el('photo-modal-img').src = imgSrc;
    el('photo-modal').hidden = false;
  }

  function renderTemplates(templates, selectedId) {
    var list = el('template-list');
    list.textContent = '';
    templates.forEach(function (tpl) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'tpl-card' + (tpl.id === selectedId ? ' selected' : '');
      card.setAttribute('aria-label', tpl.name + ', ' + tpl.shots + ' photos');

      var art = document.createElement('div');
      art.className = 'tpl-art';
      art.style.aspectRatio = String(tpl.pageAspect || 0.6667);
      (tpl.boxes || []).forEach(function (box, idx) {
        var b = document.createElement('span');
        var num = box.slotNumber || (idx + 1);
        b.className = 'tpl-box n' + (((num - 1) % 4) + 1);
        b.style.left = box.x + '%';
        b.style.top = box.y + '%';
        b.style.width = box.width + '%';
        b.style.height = box.height + '%';
        b.textContent = String(num);
        art.appendChild(b);
      });

      var name = document.createElement('span');
      name.className = 'tpl-name';
      name.textContent = tpl.name;

      var meta = document.createElement('span');
      meta.className = 'tpl-meta';
      meta.textContent = tpl.shots + (tpl.shots === 1 ? ' photo' : ' photos');

      card.appendChild(art);
      card.appendChild(name);
      card.appendChild(meta);
      card.addEventListener('click', function () {
        send('selectTemplate', { layoutId: tpl.id });
      });
      list.appendChild(card);
    });
  }

  function renderReview(slots) {
    var grid = el('slots');
    grid.textContent = '';
    slots.forEach(function (slot) {
      var tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'review-tile';
      tile.disabled = !slot.filled;
      tile.setAttribute('aria-label', 'Review photo ' + slot.slotNumber);
      var src = 'slot/' + slot.slotNumber + '.jpg?v=' + (slot.version || 0);
      if (slot.filled) {
        var img = document.createElement('img');
        img.src = src;
        img.alt = 'Photo ' + slot.slotNumber;
        tile.appendChild(img);
      }
      var badge = document.createElement('span');
      badge.className = 'review-badge';
      badge.textContent = slot.filled ? 'Photo ' + slot.slotNumber : 'Pending…';
      tile.appendChild(badge);
      tile.addEventListener('click', function () {
        if (slot.filled) openPhotoModal(slot.slotNumber, src);
      });
      grid.appendChild(tile);
    });
  }

  function renderFinished(viewData) {
    var img = el('finished-img');
    var fallback = el('finished-fallback');
    if (viewData.hasFinishedImage) {
      img.src = 'finished.jpg?t=' + viewData.updatedAt;
      img.hidden = false;
      fallback.hidden = true;
    } else {
      img.hidden = true;
      fallback.hidden = false;
      fallback.textContent = viewData.thankYouText || 'Your photos are ready!';
    }
    var buttons = el('buttons');
    buttons.textContent = '';
    buttons.appendChild(makeBtn('Print', 'ghost', function () { send('reprint'); }));
    if (viewData.shareUrl) {
      var link = document.createElement('a');
      link.className = 'btn ghost';
      link.href = viewData.shareUrl;
      link.textContent = 'Download photos';
      buttons.appendChild(link);
    }
    buttons.appendChild(makeBtn('Done', 'primary', function () { send('done'); }));
  }

  function render(viewData) {
    view = viewData;
    var stage = viewData.stage;
    var overlay = el('stage-overlay');
    var homeWrap = el('home-wrap');
    var captureHud = el('capture-hud');
    var statusWrap = el('status-wrap');
    var tplScreen = el('template-screen');
    var revScreen = el('review-screen');
    var finScreen = el('finished-screen');
    var preview = el('preview');

    if (stage !== 'review') closePhotoModal();

    homeWrap.hidden = stage !== 'ready';
    captureHud.hidden = stage !== 'capturing';
    tplScreen.hidden = stage !== 'template';
    revScreen.hidden = stage !== 'review';
    finScreen.hidden = stage !== 'finished';

    var showOverlay = stage === 'ready' || stage === 'capturing' || stage === 'busy' || stage === 'paused' || stage === 'off';
    overlay.hidden = !showOverlay;
    statusWrap.hidden = stage === 'ready' || stage === 'capturing';
    preview.classList.toggle('dim', stage === 'template' || stage === 'review' || stage === 'finished');

    var counting = stage === 'capturing' && viewData.countdown !== null;
    overlay.classList.toggle('clear', stage === 'ready' || counting);

    if (stage === 'capturing') {
      el('slot-pill').textContent = 'Photo ' + (viewData.currentShot || 1) + ' of ' + (viewData.shotCount || 1);
      var cd = el('countdown');
      var cue = el('pose-cue');
      if (counting) {
        cd.hidden = false;
        cd.textContent = String(viewData.countdown);
        cue.hidden = false;
        cue.textContent = viewData.countdown === 1 ? 'SMILE!' : 'GET READY';
      } else {
        cd.hidden = true;
        cd.textContent = '';
        cue.hidden = true;
      }
    } else if (stage === 'template') {
      renderTemplates(viewData.templates || [], viewData.selectedTemplateId || '');
    } else if (stage === 'review') {
      renderReview(viewData.slots || []);
    } else if (stage === 'finished') {
      renderFinished(viewData);
    } else if (stage === 'busy' || stage === 'paused' || stage === 'off') {
      el('headline').textContent = stage === 'busy' ? 'Setting up booth…' : (stage === 'paused' ? 'Booth paused' : 'Booth offline');
      el('sub').textContent = viewData.message || '';
      var acts = el('status-actions');
      acts.textContent = '';
      acts.appendChild(makeBtn('Retry', 'ghost', function () { reconnect(true); }));
    }
  }

  el('home-capture').addEventListener('click', function () { send('start'); });
  el('review-continue').addEventListener('click', function () { send('continue'); });
  el('modal-keep').addEventListener('click', closePhotoModal);
  el('modal-retake').addEventListener('click', function () {
    var slot = selectedReviewSlot;
    closePhotoModal();
    if (slot) send('retake', { slotNumber: slot });
  });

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
      try { render(JSON.parse(event.data)); } catch (error) { /* ignore malformed frame */ }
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
    el('stream-warning').hidden = true;
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && (!socket || socket.readyState > 1)) reconnect(true);
  });

  connect();
})();
`;
