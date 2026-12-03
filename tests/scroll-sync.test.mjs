import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const bookmarklet = readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').trim();
const code = decodeURIComponent(bookmarklet.slice('javascript:'.length));

function fixture() {
  const channels = new Set();
  const messages = [];
  let sends = 0;
  class Channel extends EventTarget {
    constructor(name) { super(); this.name = name; channels.add(this); }
    postMessage(data) {
      assert.ok(channels.has(this));
      sends++;
      for (const peer of channels) if (peer !== this && peer.name === this.name) {
        messages.push(() => { if (channels.has(peer)) peer.dispatchEvent(new MessageEvent('message', { data })); });
      }
    }
    close() { channels.delete(this); }
  }
  function tab(top = 0, fallback = false) {
    const document = new EventTarget();
    const window = new EventTarget();
    let observer, notice;
    document.body = { append(element) { notice = element; } };
    document.documentElement = {};
    function makeNode(position) {
      return {
        scrollTop: position, scrollHeight: 3000, clientHeight: 400, isConnected: true,
        parentElement: document.body, matches: () => !fallback,
        scrollTo({ top }) {
          this.scrollTop = Math.max(0, Math.min(2600, top));
          messages.push(() => dispatchScroll(this));
        }
      };
    }
    let node = makeNode(top);
    const turn = { getClientRects: () => [1], clientHeight: 100, matches: () => false };
    document.querySelectorAll = selector => {
      if (selector.startsWith('[data-app-action')) return fallback ? [] : [node];
      turn.parentElement = node; return [turn];
    };
    document.getElementById = () => notice;
    document.createElement = () => ({ style: {}, setAttribute() {}, remove() { if (notice === this) notice = undefined; } });
    function dispatchScroll(target) {
      const event = new Event('scroll');
      Object.defineProperty(event, 'target', { value: target });
      document.dispatchEvent(event);
    }
    class MutationObserver {
      constructor(callback) { observer = callback; }
      observe() {}
      disconnect() { observer = undefined; }
    }
    const context = vm.createContext({ window, document, BroadcastChannel: Channel, AbortController, MutationObserver,
      getComputedStyle: element => ({ overflowY: element === node ? 'auto' : 'visible' }), setTimeout() {} });
    return {
      toggle: () => vm.runInContext(code, context),
      get enabled() { return Boolean(window.chatScrollSync?.stop); },
      get top() { return node.scrollTop; },
      move: top => { node.scrollTop = top; dispatchScroll(node); },
      unrelated: () => dispatchScroll({}),
      replace: () => { node.isConnected = false; node = makeNode(0); observer?.(); },
      hide: () => window.dispatchEvent(new Event('pagehide')),
      get observed() { return Boolean(observer); }
    };
  }
  function flush() {
    let count = 0;
    while (messages.length) { assert.ok(++count < 100, 'feedback loop'); messages.shift()(); }
  }
  return { tab, flush, get sends() { return sends; }, get channels() { return channels.size; } };
}

test('three tabs preserve offsets, scroll in either direction and avoid feedback', () => {
  const f = fixture(); const a = f.tab(100), b = f.tab(300), c = f.tab(500, true);
  for (const t of [a,b,c]) t.toggle();
  a.move(300); f.flush(); assert.deepEqual([a.top,b.top,c.top], [300,500,700]); assert.equal(f.sends, 1);
  b.move(400); f.flush(); assert.deepEqual([a.top,b.top,c.top], [200,400,600]); assert.equal(f.sends, 2);
  b.unrelated(); f.flush(); assert.equal(f.sends, 2);
});

test('toggle cleans up, disables both directions, and supports re-enabling', () => {
  const f = fixture(); const a = f.tab(), b = f.tab(); a.toggle(); b.toggle(); b.toggle();
  assert.equal(b.enabled,false); assert.equal(b.observed,false); assert.equal(f.channels,1);
  a.move(100); f.flush(); assert.equal(b.top,0);
  b.move(200); f.flush(); assert.equal(a.top,100);
  b.toggle(); a.move(150); f.flush(); assert.equal(b.top,250);
  b.hide(); assert.equal(b.enabled,false); assert.equal(f.channels,1);
});

test('replacement and clamping do not send remote scroll movement back', () => {
  const f = fixture(); const a = f.tab(100), b = f.tab(2500); a.toggle(); b.toggle();
  a.move(300); f.flush(); assert.equal(b.top,2600); assert.equal(a.top,300); assert.equal(f.sends,1);
  b.replace(); a.move(400); f.flush(); assert.equal(b.top,100); assert.equal(f.sends,2);
  b.move(50); f.flush(); assert.equal(a.top,350); assert.equal(f.sends,3);
});
