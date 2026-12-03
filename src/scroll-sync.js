(() => {
  'use strict';

  const key = 'chatScrollSync';
  const channelName = 'blackhavenlabs.chatgpt-scroll-sync.v1';
  const timelineSelector = '[data-app-action-timeline-scroll]';
  const turnSelector = 'section[data-turn], [data-message-author-role]';

  // Keep status notices non-blocking, including when toggling rapidly.
  function notify(message) {
    document.getElementById('bh-scroll-sync-status')?.remove();
    const notice = document.createElement('div');
    notice.id = 'bh-scroll-sync-status';
    notice.setAttribute('role', 'status');
    notice.textContent = message;
    Object.assign(notice.style, {
      position: 'fixed', top: '16px', right: '16px', zIndex: '2147483647',
      background: '#222', color: '#fff', padding: '10px 14px',
      borderRadius: '8px', font: '14px system-ui, sans-serif',
      maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box',
      boxShadow: '0 2px 12px #0004', pointerEvents: 'none'
    });
    document.body.append(notice);
    setTimeout(() => notice.remove(), 2200);
  }

  const existing = window[key];
  if (existing) {
    if (typeof existing.stop === 'function') {
      existing.stop();
      notify('ChatGPT Scroll Sync: off');
    } else {
      notify('Refresh this tab to clear the older bookmarklet, then try again.');
    }
    return;
  }

  function scrollAncestor(element) {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (node === document.documentElement || !node.clientHeight) continue;
      const overflow = getComputedStyle(node).overflowY;
      if (/^(auto|scroll|overlay)$/.test(overflow)) return node;
      if (node.matches(timelineSelector) && overflow === 'hidden' && node.scrollHeight > node.clientHeight) return node;
    }
    return null;
  }

  function findScroller() {
    for (const timeline of document.querySelectorAll(timelineSelector)) {
      const found = scrollAncestor(timeline);
      if (found) return found;
    }
    for (const turn of document.querySelectorAll(turnSelector)) {
      if (!turn.getClientRects().length) continue;
      const found = scrollAncestor(turn);
      if (found) return found;
    }
    return null;
  }

  let scroller = findScroller();
  if (!scroller) {
    notify('ChatGPT Scroll Sync: conversation scroll area not found.');
    return;
  }

  let channel;
  try {
    channel = new BroadcastChannel(channelName);
  } catch {
    notify('ChatGPT Scroll Sync: this browser cannot open the sync channel.');
    return;
  }

  const controller = new AbortController();
  let lastTop = scroller.scrollTop;
  let stopped = false;

  // Cache the scroll container, rediscovering it if ChatGPT replaces it.
  function resolveScroller() {
    if (scroller?.isConnected && scroller.clientHeight) return scroller;
    scroller = findScroller();
    lastTop = scroller?.scrollTop ?? 0;
    return scroller;
  }

  function sendLocalDelta(node) {
    const top = node.scrollTop;
    const delta = top - lastTop;
    lastTop = top;
    if (Number.isFinite(delta) && delta !== 0) {
      channel.postMessage({ type: 'delta', delta });
    }
  }

  function onScroll(event) {
    const node = resolveScroller();
    if (node && event.target === node) sendLocalDelta(node);
  }

  function onMessage(event) {
    const data = event.data;
    if (stopped || data?.type !== 'delta' || !Number.isFinite(data.delta)) return;
    const node = resolveScroller();
    if (!node) return;

    // Preserve any local movement whose scroll event has not yet fired.
    sendLocalDelta(node);
    const target = Math.max(0, Math.min(node.scrollHeight - node.clientHeight, node.scrollTop + data.delta));
    node.scrollTo({ top: target, behavior: 'instant' });

    // Read the actual clamped position so the resulting scroll event does not echo.
    lastTop = node.scrollTop;
  }

  const observer = new MutationObserver(() => {
    if (!scroller?.isConnected) resolveScroller();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  function stop() {
    if (stopped) return;
    stopped = true;
    controller.abort();
    observer.disconnect();
    channel.close();
    if (window[key] === state) delete window[key];
  }

  const state = { stop };
  window[key] = state;
  document.addEventListener('scroll', onScroll, { capture: true, passive: true, signal: controller.signal });
  channel.addEventListener('message', onMessage, { signal: controller.signal });
  window.addEventListener('pagehide', stop, { once: true, signal: controller.signal });
  notify('ChatGPT Scroll Sync: on');
})();
