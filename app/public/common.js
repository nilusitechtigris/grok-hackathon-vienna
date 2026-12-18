const q = new URLSearchParams(location.search);
export const ROOM = q.get('room') || 'demo';
export const MIRROR = q.get('mirror') === '1';
export const FILM = q.get('film') === '1';
export const AS = MIRROR ? null : q.get('as') || 'you';

export const THEME = ['ocean', 'aurora', 'graphite'].includes(q.get('theme')) ? q.get('theme') : null;

if (THEME) document.documentElement.dataset.theme = THEME;
if (FILM) document.documentElement.classList.add('film');
if (MIRROR) document.documentElement.classList.add('mirror');

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const api = (path, body) =>
  fetch(`${path}?room=${encodeURIComponent(ROOM)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });

export function setHtml(el, html) {
  if (el._h === html) return;
  el._h = html;
  el.innerHTML = html;
}

export function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// Keeps one DOM node per key so click targets are never replaced while their data is unchanged.
export function keyed(parent, items, key, make, update) {
  const map = (parent._keyed ??= new Map());
  const live = new Set();
  let prev = null;
  for (const item of items) {
    const k = key(item);
    live.add(k);
    let el = map.get(k);
    if (!el) {
      el = make(item);
      el.classList.add('enter');
      map.set(k, el);
    }
    update(el, item);
    const want = prev ? prev.nextSibling : parent.firstChild;
    if (el !== want) parent.insertBefore(el, want);
    prev = el;
  }
  for (const [k, el] of map)
    if (!live.has(k)) {
      el.remove();
      map.delete(k);
    }
}

export function connect(onMessage, onStatus) {
  let tries = 0;
  const open = () => {
    const url = `/stream?room=${encodeURIComponent(ROOM)}${AS ? `&as=${encodeURIComponent(AS)}` : ''}`;
    const source = new EventSource(url);
    source.onmessage = (m) => {
      tries = 0;
      onStatus(true);
      onMessage(JSON.parse(m.data));
    };
    source.onerror = () => {
      source.close();
      onStatus(false);
      setTimeout(open, Math.min(5000, 400 * 2 ** tries++));
    };
  };
  open();
}

export function bindActions() {
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled || MIRROR) return;
    const { act, id, value } = b.dataset;
    const by = AS;
    const call = {
      accept: () => api('/accept', { jobId: id, by }),
      take: () => api('/take', { taskId: id, personId: by }),
      answer: () => api('/answer', { questionId: id, answer: value, by }),
      decide: () => api('/decide', { holdId: id, decision: value, by }),
      merge: () => api('/merge', { by }),
      reset: () => api('/reset'),
    }[act];
    if (!call) return;
    b.disabled = true;
    try {
      const r = await call();
      if (!r.ok || act === 'reset') b.disabled = false;
    } catch {
      b.disabled = false;
    }
  });
}

export const VENDOR = { 'grok-build': 'xAI', 'claude-code': 'Anthropic' };

export function connChip() {
  let el = document.getElementById('conn');
  if (!el) {
    el = h('<span id="conn" class="conn" role="status" hidden>Reconnecting</span>');
    document.body.append(el);
  }
  return (ok) => (el.hidden = ok);
}

export function publish(state, event) {
  window.onceLast = { state, event };
  window.dispatchEvent(new CustomEvent('once:paint', { detail: window.onceLast }));
}

export function viewerPerson(state) {
  return state.people.find((p) => p.id === AS);
}
export const isPM = (state) => !MIRROR && viewerPerson(state)?.role === 'product_manager';
