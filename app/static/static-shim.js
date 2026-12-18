// Runs before any page script. The pages talk to the Node server through EventSource('/stream') and POST fetches;
// here both go to the room host (a SharedWorker, so same-origin iframes share one room).
(() => {
  const BASE = new URL('./', document.currentScript.src).href;
  const ROUTES = ['accept', 'connect', 'take', 'answer', 'decide', 'merge', 'reset', 'clear-taint'];
  // The room without a name is the landing room: room-host.js plays its run through on its own.
  const LANDING = (new URLSearchParams(location.search).get('room') || 'demo') === 'demo';
  const ON_BOARD = /\/(?:index\.html)?$/.test(location.pathname);
  const BANNER = !LANDING
    ? 'Browser-only demo: the scripted run plays in your browser. Real agents connect to the full app over MCP (see the repo).'
    : ON_BOARD
      ? 'Browser-only demo: the scripted run plays through on its own here, as in the video; the page answers its prompts. After Restart, accept, quarantine and merge are yours; the page answers for Ana. Real agents connect over MCP (see the repo).'
      : 'Browser-only demo: the scripted run plays through on its own in your browser; Restart on the board hands it to you. Real agents connect to the full app over MCP (see the repo).';

  const routeOf = (input) => {
    const u = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (!u.href.startsWith(BASE)) return null;
    return { url: u, name: u.href.slice(BASE.length).split(/[?#]/)[0] };
  };

  let port = null;
  let detach = null;
  const reply = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const getPort = () => {
    if (port) return port;
    if ('SharedWorker' in window) {
      try {
        const w = new SharedWorker(`${BASE}room-worker.js?v=7`, { name: 'once-room-7' }); // versioned: a worker left running by an older tab must not host this build
        w.port.start();
        return (port = w.port);
      } catch (err) {
        console.warn('SharedWorker unavailable, hosting the room in the page', err);
      }
    }
    const ch = new MessageChannel();
    (window.top.__onceHostFor ?? window.__onceHostFor)().then((host) => (detach = host.attach(ch.port2)));
    return (port = ch.port1);
  };
  window.__onceHostFor = () => (window.__onceHost ??= import(`${BASE}room-host.js?v=7`).then((m) => m.createHost()));

  const streams = new Map();
  const pending = new Map();
  let seq = 0;
  const ensure = () => {
    const p = getPort();
    p.onmessage = (ev) => {
      const m = ev.data;
      if (m.t === 'frame') streams.get(m.sid)?.deliver(m.data);
      else if (m.t === 'res') {
        pending.get(m.id)?.(m);
        pending.delete(m.id);
      }
    };
    return p;
  };

  class OnceEventSource {
    constructor(url) {
      const r = routeOf(url);
      if (r?.name !== 'stream') throw new Error(`static build has no ${url}`);
      this.url = r.url.href;
      this.readyState = 1;
      this.onmessage = null;
      this.onerror = null;
      this.onopen = null;
      this.sid = ++seq;
      streams.set(this.sid, this);
      ensure().postMessage({ t: 'open', sid: this.sid, room: r.url.searchParams.get('room'), as: r.url.searchParams.get('as') });
    }
    deliver(data) {
      this.onmessage?.({ data });
    }
    addEventListener(type, fn) {
      if (type === 'message') this.onmessage = fn;
    }
    close() {
      if (this.readyState === 2) return;
      this.readyState = 2;
      streams.delete(this.sid);
      ensure().postMessage({ t: 'close', sid: this.sid });
    }
  }
  window.EventSource = OnceEventSource;

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const r = routeOf(input);
    if (!r) return realFetch(input, init);
    if (r.name.startsWith('live/')) {
      return Promise.resolve(reply({ error: 'not available in the browser-only demo' }, 404));
    }
    if ((init.method ?? 'GET').toUpperCase() !== 'POST' || !ROUTES.includes(r.name)) return realFetch(input, init);
    let body;
    try {
      body = JSON.parse(init.body || '{}');
    } catch {
      return Promise.resolve(reply({ error: 'body must be a JSON object' }, 400));
    }
    const id = ++seq;
    return new Promise((resolve) => {
      pending.set(id, (m) => resolve(reply(m.body, m.status)));
      ensure().postMessage({ t: 'post', id, path: r.name, room: r.url.searchParams.get('room'), body });
    });
  };

  addEventListener('pagehide', (e) => {
    // A message posted from an unloading page may never arrive, so the in-page host is told directly.
    if (detach) detach();
    else if (port) port.postMessage({ t: 'bye' });
    streams.clear();
  });
  addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });

  if (window.top === window) {
    addEventListener('DOMContentLoaded', () => {
      const bar = document.createElement('div');
      bar.id = 'static-banner';
      bar.setAttribute('role', 'note');
      bar.textContent = BANNER;
      bar.style.cssText =
        'position:fixed;left:50%;bottom:6px;transform:translateX(-50%);z-index:2147483647;max-width:calc(100vw - 16px);padding:4px 12px;border-radius:999px;' +
        'font:500 11px/1.4 system-ui,sans-serif;color:#e9edf8;background:rgba(6,9,20,.82);border:1px solid rgba(233,237,248,.2);pointer-events:none;text-align:center';
      document.body.append(bar);
    });
  }
})();
