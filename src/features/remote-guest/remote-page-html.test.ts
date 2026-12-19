import { describe, expect, it } from 'vitest';
import { REMOTE_APP_JS, renderRemotePage } from './remote-page-html';

describe('the customer remote page (F22)', () => {
  const page = renderRemotePage({ eventName: 'Ana & Ben' });

  it('is a fullscreen page with a strict policy and no inline script', () => {
    expect(page).toContain('viewport-fit=cover');
    expect(page).toContain('100dvh');
    expect(page).toContain('env(safe-area-inset-top)');
    expect(page).toContain("default-src 'self'");
    expect(page).toContain("script-src 'self'");
    expect(page).toContain('<script src="app.js"></script>');
    expect(page).not.toMatch(/<script>[^<]/);
    expect(page).toContain('class="preview"');
  });

  it('titles the page from the event and escapes it', () => {
    expect(page).toContain('<title>Ana &amp; Ben · Photo booth</title>');
    expect(renderRemotePage({ eventName: '' })).toContain('<title>Photo booth</title>');
  });

  it('includes the full self-service flow with zero consent/privacy modals or top-left thumbnail', () => {
    for (const id of ['preview', 'home-capture', 'template-screen', 'countdown', 'slots', 'review-screen', 'photo-modal', 'modal-retake', 'modal-keep', 'review-continue', 'finished-screen', 'buttons', 'conn', 'stream-warning']) {
      expect(page).toContain(`id="${id}"`);
    }
    expect(page).not.toMatch(/admin|PIN|settings|consent|Privacy & photo|Please read and agree/i);
    expect(page).not.toContain('<header');
    expect(page).not.toContain('corner-thumb');
  });

  it('points the preview at the booth stream, relative to its own token path', () => {
    expect(page).toMatch(/<img class="preview" id="preview" src="stream\.mjpg"/);
  });

  it('keeps the countdown inside the stage on a clear live preview', () => {
    expect(page).toMatch(/\.countdown \{\s*margin: 0;/);
    expect(page).toMatch(/\.stage-overlay \{[\s\S]*?color: #fff;/);
    expect(page).toContain('.stage-overlay.clear { background: none; }');
  });

  it('sends only whitelisted self-service commands and reconnects cleanly', () => {
    expect(REMOTE_APP_JS).toContain("new WebSocket(protocol + location.host + location.pathname + 'ws')");
    expect(page).toContain('Reconnecting to the booth…');
    expect(REMOTE_APP_JS).toContain("el('headline').textContent = 'Reconnecting…'");
    expect(REMOTE_APP_JS).toContain('The camera preview is unavailable');
    const sent = [...REMOTE_APP_JS.matchAll(/send\('([A-Za-z]+)'/g)].map((match) => match[1]);
    expect(new Set(sent)).toEqual(new Set(['start', 'selectTemplate', 'retake', 'continue', 'reprint', 'done']));
  });
});
