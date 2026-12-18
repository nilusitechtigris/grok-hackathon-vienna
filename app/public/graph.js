const SVG = 'http://www.w3.org/2000/svg';

const GLYPH = {
  project: 'M2.5 4.5h4l1.5 1.5h6v6.5h-11.5z',
  module: 'M8 2l5 2.5v7L8 14l-5-2.5v-7zM3 4.5l5 2.5 5-2.5M8 7v7',
  decision: 'M8 2.5v4M8 6.5l-4 4M8 6.5l4 4M4 10.5v2M12 10.5v2',
  rule: 'M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z',
  lesson: 'M3 3h4a1 1 0 0 1 1 1v9a1.8 1.8 0 0 0-1.8-1.5H3zM13 3H9a1 1 0 0 0-1 1v9a1.8 1.8 0 0 1 1.8-1.5H13z',
  person: 'M8 7.2a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM3 14c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5',
  agent: 'M2.5 3.5h11v9h-11zM5 6.5l2 1.5-2 1.5M8.5 10h3',
  task: 'M3 4h1.5M7 4h6M3 8h1.5M7 8h6M3 12h1.5M7 12h6',
  email: 'M2 4h12v8H2zM2.5 4.5L8 9l5.5-4.5',
  sender: 'M8 10.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM10.8 8v.8a1.6 1.6 0 0 0 3.2 0V8a6 6 0 1 0-2.4 4.8',
  attachment: 'M10.5 5.5l-4 4a1.2 1.2 0 0 0 1.7 1.7l4.3-4.3a2.8 2.8 0 0 0-4-4L4.2 7.4a4.4 4.4 0 0 0 6.2 6.2',
  workflow: 'M3 2.5h4v3.5H3zM9 10h4v3.5H9zM5 6v2.5a1 1 0 0 0 1 1h3',
  host: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM2 8h12M8 2c2.2 2 2.2 10 0 12M8 2c-2.2 2-2.2 10 0 12',
  incident: 'M8 2.5l6 10.5H2zM8 7v3M8 11.6v.1',
  antibody: 'M3 3l5 6 5-6M8 9v5',
};

const VERB = { sent: 'sent', contains: 'contains', read: 'read', called: 'called', blocked: 'blocked', wrote: 'wrote', applies_to: 'applies to', decided: 'decided', reused: 'reused', learned: 'learned', owns: 'owns' };

// Cell grid per kind: [column, row, columns, rows]. Slots fill row by row; overflow adds rows. Antibody has its own slot.
const ZONE = {
  project: [0, 0, 1, 2],
  module: [0, 2, 1, 2],
  decision: [1, 0, 1, 4],
  rule: [3, 1, 1, 3],
  incident: [4, 1, 1, 2],
  lesson: [4, 3, 1, 2],
  sender: [5, 0, 1, 2],
  email: [5, 2, 1, 3],
  host: [6, 0, 1, 2],
  attachment: [6, 2, 1, 2],
  workflow: [6, 4, 1, 2],
  task: [2, 5, 4, 2],
  agent: [2, 7, 5, 2],
  person: [0, 5, 1, 4],
};
const ANTIBODY_SLOT = [3, 0];

const GEO = {
  full: { cw: 190, ch: 76, w: 172, h: 46, jx: 3, jy: 9, min: 0.45, max: 1.2, pad: 28, bottom: 44, font: 14, chars: 17 },
  compact: { cw: 60, ch: 34, w: 24, h: 24, jx: 0, jy: 0, min: 0.4, max: 1.15, pad: 12, bottom: 30, font: 14, chars: 12 },
};

const QUIET = new Set(['owns', 'applies_to']);
const TONE_KINDS = { blocked: 1, learned: 1, applies_to: 1, reused: 1 };

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.append(n);
  return n;
};

function hash(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
}

function ensureStyles() {
  if (document.querySelector('link[data-graph-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./graph.css', import.meta.url).href;
  link.dataset.graphCss = '';
  document.head.append(link);
}

const isProtected = (n) => n.kind === 'rule' || n.id === 'antibody' || n.id.startsWith('rule-');

function tones(graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const infected = new Set();
  for (const n of graph.nodes) if (['attachment', 'host', 'incident'].includes(n.kind)) infected.add(n.id);
  for (const e of graph.edges) if (e.kind === 'blocked' && byId.has(e.to) && !isProtected(byId.get(e.to))) infected.add(e.to);
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of graph.edges) {
      if (e.kind !== 'sent' && e.kind !== 'contains') continue;
      for (const [a, b] of [[e.from, e.to], [e.to, e.from]]) {
        if (infected.has(a) && !infected.has(b) && byId.has(b) && !isProtected(byId.get(b))) {
          infected.add(b);
          grew = true;
        }
      }
    }
  }
  const node = new Map();
  for (const n of graph.nodes) {
    node.set(n.id, isProtected(n) ? 'protected' : infected.has(n.id) ? 'infected' : n.kind === 'person' || n.kind === 'agent' ? 'accent' : '');
  }
  const edge = (e) => {
    const a = node.get(e.from);
    const b = node.get(e.to);
    if (a === 'infected' && b === 'infected') return 'infected';
    if (TONE_KINDS[e.kind] && (a === 'protected' || b === 'protected')) return 'protected';
    if ((e.kind === 'read' || e.kind === 'called') && (a === 'infected' || b === 'infected')) return 'infected';
    return '';
  };
  return { node, edge, infected };
}

function layout(nodes, g) {
  const used = new Map();
  const pos = new Map();
  for (const n of nodes) {
    let col;
    let row;
    if (n.id === 'antibody') [col, row] = ANTIBODY_SLOT;
    else {
      const [zc, zr, zw] = ZONE[n.kind] ?? ZONE.task;
      const i = used.get(n.kind) ?? 0;
      used.set(n.kind, i + 1);
      col = zc + (i % zw);
      row = zr + Math.floor(i / zw);
    }
    const h = hash(n.id);
    const jx = ((h & 255) / 255 - 0.5) * 2 * g.jx;
    const jy = (((h >> 8) & 255) / 255 - 0.5) * 2 * g.jy;
    pos.set(n.id, { x: col * g.cw + g.cw / 2 + jx, y: row * g.ch + g.ch / 2 + jy });
  }
  return pos;
}

function wrap(text, max) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > max) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) {
    lines.length = 2;
    lines[1] = lines[1].slice(0, max - 1).replace(/[\s,.;:]+$/, '') + '…';
  }
  return lines.map((l) => (l.length > max ? l.slice(0, max - 1) + '…' : l));
}

const shortLabel = (n, max) => {
  const head = n.label.split(':')[0];
  const t = head.length <= 4 && head !== n.label ? head : n.label;
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
};

const isKey = (n) => ['rule', 'incident', 'host'].includes(n.kind) || n.id === 'antibody';

function edgePath(a, b, g) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const horizontal = Math.abs(dx) * (g.h / g.w + 0.35) >= Math.abs(dy) * 0.7;
  if (horizontal) {
    const sx = Math.sign(dx) || 1;
    const x1 = a.x + (sx * g.w) / 2;
    const x2 = b.x - (sx * g.w) / 2;
    const k = Math.max(Math.abs(x2 - x1) * 0.5, 24);
    return { d: `M${x1} ${a.y}C${x1 + sx * k} ${a.y} ${x2 - sx * k} ${b.y} ${x2} ${b.y}`, mx: (x1 + x2) / 2, my: (a.y + b.y) / 2 };
  }
  const sy = Math.sign(dy) || 1;
  const y1 = a.y + (sy * g.h) / 2;
  const y2 = b.y - (sy * g.h) / 2;
  const k = Math.max(Math.abs(y2 - y1) * 0.5, 20);
  return { d: `M${a.x} ${y1}C${a.x} ${y1 + sy * k} ${b.x} ${y2 - sy * k} ${b.x} ${y2}`, mx: (a.x + b.x) / 2, my: (y1 + y2) / 2 };
}

export function mountGraph(host, { mode = 'compact' } = {}) {
  ensureStyles();
  const full = mode === 'full';
  const g = GEO[full ? 'full' : 'compact'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const root = document.createElement('div');
  root.className = `gx gx-${full ? 'full' : 'compact'}`;
  root.dataset.dir = 'graph';
  const svg = el('svg', { class: 'gx-svg', role: 'img', 'aria-label': 'Knowledge graph' });
  const world = el('g', { class: 'gx-world' }, svg);
  const edgeLayer = el('g', { class: 'gx-edges' }, world);
  const nodeLayer = el('g', { class: 'gx-nodes' }, world);
  const counter = document.createElement('div');
  counter.className = 'gx-counter';
  counter.dataset.dir = 'graph-counter';
  counter.setAttribute('aria-live', 'off');
  root.append(svg, counter);
  if (full) root.append(legend());
  host.append(root);

  let graph = { nodes: [], edges: [] };
  let pos = new Map();
  let toneOf = tones(graph);
  const nodes = new Map();
  const edges = new Map();
  let cam = { x: 0, y: 0, s: 1 };
  let camTween = null;
  let frame = 0;
  let replaying = null;
  let pending = null;
  let focusId = null;
  const size = { w: 0, h: 0 };
  const timers = new Set();

  function legend() {
    const box = document.createElement('div');
    box.className = 'gx-legend';
    box.setAttribute('aria-label', 'Legend');
    for (const [cls, text] of [['protected', 'Rules and Antibody'], ['infected', 'The attack'], ['accent', 'People and agents'], ['seeded', 'Seeded history']]) {
      const item = document.createElement('span');
      item.className = `gx-key gx-key-${cls}`;
      item.innerHTML = '<i></i>';
      item.append(text);
      box.append(item);
    }
    return box;
  }

  const later = (fn, ms) => {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  };

  function setCounter() {
    counter.textContent = `${nodes.size} nodes · ${edges.size} edges`;
  }

  function buildNode(n) {
    const grp = el('g', { class: 'gx-node', 'data-dir': `node:${n.id}` });
    const pop = el('g', { class: 'gx-pop' }, grp);
    if (full) {
      el('rect', { class: 'gx-bg', x: -g.w / 2, y: -g.h / 2, width: g.w, height: g.h, rx: 14 }, pop);
      el('rect', { class: 'gx-chip', x: -g.w / 2, y: -g.h / 2, width: g.w, height: g.h, rx: 14 }, pop);
      const gl = el('g', { class: 'gx-glyph', transform: `translate(${-g.w / 2 + 11} -8)` }, pop);
      el('path', { d: GLYPH[n.kind] ?? GLYPH.task }, gl);
      el('text', { class: 'gx-label', x: -g.w / 2 + 36, y: 0 }, pop);
      const tag = el('g', { class: 'gx-seed-tag', transform: `translate(${g.w / 2 - 52} ${-g.h / 2 - 8})` }, pop);
      el('rect', { width: 50, height: 17, rx: 8.5 }, tag);
      const t = el('text', { x: 25, y: 12.5 }, tag);
      t.textContent = 'seeded';
      grp.setAttribute('tabindex', '0');
      grp.setAttribute('role', 'button');
    } else {
      el('circle', { class: 'gx-bg', r: g.w / 2 }, pop);
      el('circle', { class: 'gx-chip', r: g.w / 2 }, pop);
      const gl = el('g', { class: 'gx-glyph', transform: 'translate(-7 -7) scale(0.875)' }, pop);
      el('path', { d: GLYPH[n.kind] ?? GLYPH.task }, gl);
      el('text', { class: 'gx-label', x: 0, y: 5 }, pop);
    }
    el('title', {}, grp);
    grp.click = () => grp.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return grp;
  }

  function paintNode(rec, n) {
    const t = toneOf.node.get(n.id);
    const grp = rec.grp;
    const p = pos.get(n.id);
    const cls = `gx-node k-${n.kind}${t ? ` t-${t}` : ''}${n.seeded ? ' is-seeded' : ''}${rec.enter ? ' enter' : ''}${rec.dim ? ' dim' : ''}${rec.hot ? ` hot hot-${rec.hot}` : ''}`;
    if (grp.getAttribute('class') !== cls) grp.setAttribute('class', cls);
    const tr = `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;
    if (grp.getAttribute('transform') !== tr) grp.setAttribute('transform', tr);
    const text = grp.querySelector('.gx-label');
    const label = full ? n.label : isKey(n) ? shortLabel(n, g.chars) : '';
    if (text.dataset.src !== label) {
      text.dataset.src = label;
      text.replaceChildren();
      if (full) {
        const lines = wrap(label, g.chars);
        lines.forEach((ln, i) => {
          const ts = el('tspan', { x: -g.w / 2 + 36, dy: i === 0 ? (lines.length > 1 ? '-0.55em' : '0.34em') : '1.2em' }, text);
          ts.textContent = ln;
        });
      } else text.textContent = label;
    }
    if (!full) {
      const side = n.kind === 'rule' ? 'left' : n.kind === 'incident' ? 'below' : n.kind === 'host' ? 'below-end' : 'right';
      const at = { left: [-(g.w / 2 + 5), 5, 'end'], right: [g.w / 2 + 5, 5, 'start'], below: [0, g.w / 2 + 14, 'middle'], 'below-end': [g.w / 2, g.w / 2 + 14, 'end'] }[side];
      text.setAttribute('x', at[0]);
      text.setAttribute('y', at[1]);
      text.setAttribute('text-anchor', at[2]);
    }
    grp.querySelector('title').textContent = `${n.kind}: ${n.label}${n.seeded ? ' (seeded)' : ''}`;
  }

  function addNode(n, index = 0) {
    const grp = buildNode(n);
    const rec = { grp, node: n, enter: true, hot: '' };
    grp.style.setProperty('--d', `${Math.min(index * 70, 560)}ms`);
    grp.addEventListener('animationend', (ev) => {
      if (ev.target === grp.firstChild && rec.enter) {
        rec.enter = false;
        paintNode(rec, rec.node);
      }
    });
    nodes.set(n.id, rec);
    nodeLayer.append(grp);
    paintNode(rec, n);
    return rec;
  }

  const edgeKey = (e) => `${e.from}>${e.to}:${e.kind}`;
  const endSeeded = (e) => !!(graph.nodes.find((n) => n.id === e.from)?.seeded && graph.nodes.find((n) => n.id === e.to)?.seeded);

  function addEdge(e, delay = 0, animate = true) {
    const grp = el('g', { class: 'gx-edge' });
    const path = el('path', { pathLength: 1 }, grp);
    if (full && !QUIET.has(e.kind)) el('text', { class: 'gx-elabel' }, grp).textContent = VERB[e.kind] ?? e.kind;
    grp.style.setProperty('--d', `${delay}ms`);
    const rec = { grp, path, edge: e, enter: animate };
    grp.addEventListener('animationend', (ev) => {
      if (ev.target === path || ev.target === grp) {
        rec.enter = false;
        grp.classList.remove('enter');
      }
    });
    edges.set(edgeKey(e), rec);
    edgeLayer.append(grp);
    paintEdge(rec);
  }

  function paintEdge(rec) {
    const e = rec.edge;
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    const t = toneOf.edge(e);
    const seeded = endSeeded(e);
    const cls = `gx-edge${t ? ` t-${t}` : ''}${seeded ? ' is-seeded' : ''}${rec.enter ? ' enter' : ''}${rec.dim ? ' dim' : ''}`;
    if (rec.grp.getAttribute('class') !== cls) rec.grp.setAttribute('class', cls);
    const { d, mx, my } = edgePath(a, b, g);
    if (rec.d !== d) {
      rec.d = d;
      rec.path.setAttribute('d', d);
      const lab = rec.grp.querySelector('.gx-elabel');
      if (lab) {
        lab.setAttribute('x', mx.toFixed(1));
        lab.setAttribute('y', (my + 4).toFixed(1));
      }
    }
  }

  function sync(target, { animate }) {
    const base = nodes.size;
    graph = target;
    pos = layout(graph.nodes, g);
    toneOf = tones(graph);
    const ids = new Set(graph.nodes.map((n) => n.id));
    let changed = false;
    for (const [id, rec] of nodes) {
      if (ids.has(id)) continue;
      rec.grp.remove();
      nodes.delete(id);
      changed = true;
    }
    let fresh = 0;
    for (const n of graph.nodes) {
      const rec = nodes.get(n.id);
      if (rec) {
        rec.node = n;
        paintNode(rec, n);
      } else {
        const r = addNode(n, animate ? fresh++ : 0);
        changed = true;
        if (!animate) {
          r.enter = false;
          paintNode(r, n);
        }
      }
    }
    const keys = new Set();
    let freshEdges = 0;
    for (const e of graph.edges) {
      const k = edgeKey(e);
      if (!pos.has(e.from) || !pos.has(e.to) || !nodes.has(e.from) || !nodes.has(e.to)) continue;
      keys.add(k);
      const rec = edges.get(k);
      if (rec) paintEdge(rec);
      else {
        addEdge(e, 240 + Math.min(freshEdges++ * 60, 700), animate);
      }
    }
    for (const [k, rec] of edges) {
      if (!keys.has(k)) {
        rec.grp.remove();
        edges.delete(k);
      }
    }
    setCounter();
    if (changed || host.clientWidth !== size.w || host.clientHeight !== size.h) refit(base > 0 && animate);
  }

  function target(ids = [...nodes.keys()]) {
    const w = host.clientWidth || (full ? 1280 : 420);
    const h = host.clientHeight || (full ? 800 : 300);
    if (!ids.length) return { x: w / 2, y: h / 2, s: 1 };
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const id of ids) {
      const p = pos.get(id);
      x0 = Math.min(x0, p.x - g.w / 2);
      x1 = Math.max(x1, p.x + g.w / 2);
      y0 = Math.min(y0, p.y - g.h / 2 - (full ? 8 : 0));
      y1 = Math.max(y1, p.y + g.h / 2 + (full ? 0 : 18));
    }
    const bw = Math.max(x1 - x0, 60);
    const bh = Math.max(y1 - y0, 40);
    const availW = w - g.pad * 2;
    const availH = h - g.pad * 2 - g.bottom;
    const s = Math.min(g.max, Math.max(g.min, Math.min(availW / bw, availH / bh)));
    return { x: w / 2 - ((x0 + x1) / 2) * s, y: (h - g.bottom) / 2 - ((y0 + y1) / 2) * s, s };
  }

  function applyCam() {
    world.setAttribute('transform', `translate(${cam.x.toFixed(2)} ${cam.y.toFixed(2)}) scale(${cam.s.toFixed(4)})`);
    if (full) {
      root.style.backgroundPosition = `${cam.x}px ${cam.y}px`;
      root.style.backgroundSize = `${28 * cam.s}px ${28 * cam.s}px`;
    }
  }

  function refit(animate) {
    size.w = host.clientWidth;
    size.h = host.clientHeight;
    const to = target();
    cancelAnimationFrame(frame);
    camTween = null;
    const near = Math.abs(to.x - cam.x) + Math.abs(to.y - cam.y) + Math.abs(to.s - cam.s) * 400 < 0.5;
    if (near) return;
    if (!animate || reduced.matches) {
      cam = to;
      applyCam();
      return;
    }
    camTween = { from: { ...cam }, to, t0: performance.now(), ms: 800 };
    frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (!camTween) return;
    const { from, to, t0, ms } = camTween;
    const p = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - p, 4);
    cam = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s: from.s + (to.s - from.s) * e };
    applyCam();
    if (p < 1) frame = requestAnimationFrame(tick);
    else camTween = null;
  }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => refit(nodes.size > 0)) : null;
  ro?.observe(host);

  function setFocus(id) {
    focusId = focusId === id ? null : id;
    const near = new Set();
    if (focusId) {
      near.add(focusId);
      for (const e of graph.edges) {
        if (e.from === focusId) near.add(e.to);
        if (e.to === focusId) near.add(e.from);
      }
    }
    root.classList.toggle('has-focus', !!focusId);
    for (const [nid, rec] of nodes) {
      rec.dim = !!focusId && !near.has(nid);
      paintNode(rec, rec.node);
    }
    for (const rec of edges.values()) {
      rec.dim = !!focusId && rec.edge.from !== focusId && rec.edge.to !== focusId;
      paintEdge(rec);
    }
  }

  if (full) {
    nodeLayer.addEventListener('click', (ev) => {
      const grp = ev.target.closest('.gx-node');
      if (grp) setFocus(grp.dataset.dir.slice(5));
    });
    nodeLayer.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const grp = ev.target.closest('.gx-node');
      if (grp) {
        ev.preventDefault();
        setFocus(grp.dataset.dir.slice(5));
      }
    });
  }

  function update(state) {
    const next = state?.graph ?? { nodes: [], edges: [] };
    if (replaying) {
      pending = next;
      return;
    }
    if (next.nodes.length < nodes.size || (nodes.size && !graph.nodes.every((n, i) => next.nodes[i]?.id === n.id))) {
      clear();
      sync(next, { animate: false });
      return;
    }
    sync(next, { animate: nodes.size > 0 || next.nodes.length <= 8 });
  }

  function clear() {
    for (const rec of nodes.values()) rec.grp.remove();
    for (const rec of edges.values()) rec.grp.remove();
    nodes.clear();
    edges.clear();
    focusId = null;
    root.classList.remove('has-focus');
    setCounter();
  }

  function pulse(ids, tone = 'protected') {
    for (const id of [].concat(ids)) {
      const rec = nodes.get(id);
      if (!rec) continue;
      const w = g.w;
      const ring = full
        ? el('rect', { class: `gx-ring ring-${tone}`, x: -w / 2, y: -g.h / 2, width: w, height: g.h, rx: 14 })
        : el('circle', { class: `gx-ring ring-${tone}`, r: w / 2 });
      rec.grp.firstChild.append(ring);
      rec.hot = tone;
      paintNode(rec, rec.node);
      ring.addEventListener('animationend', () => ring.remove());
      later(() => {
        ring.remove();
        rec.hot = '';
        if (nodes.get(id) === rec) paintNode(rec, rec.node);
      }, 1700);
    }
  }

  // Redraws the graph in the order it grew. With `only: 'incident'` the rest is drawn at once
  // and just the attack chain and its rule grow in, each node pulsing as it lands.
  function replay(ms = 6000, { only } = {}) {
    if (replaying) return replaying.done;
    const final = graph;
    const finalTones = tones(final);
    const part = only === 'incident' ? new Set(final.nodes.filter((n) => finalTones.infected.has(n.id) || (n.kind === 'rule' && !n.seeded)).map((n) => n.id)) : null;
    const late = (it) => !part || (it.kind === 'node' ? part.has(it.n.id) : part.has(it.e.from) || part.has(it.e.to));
    const items = [];
    const seeded = new Set(final.nodes.filter((n) => n.seeded).map((n) => n.id));
    final.nodes.forEach((n, i) => items.push({ kind: 'node', n, at: n.at, seed: n.seeded ? 0 : 1, i }));
    final.edges.forEach((e, i) => items.push({ kind: 'edge', e, at: e.at, seed: seeded.has(e.from) && seeded.has(e.to) ? 0 : 1, i }));
    items.sort((a, b) => a.seed - b.seed || (a.seed ? Date.parse(a.at) - Date.parse(b.at) : 0) || (a.kind === b.kind ? a.i - b.i : a.kind === 'node' ? -1 : 1));
    if (reduced.matches) return Promise.resolve();
    clear();
    pos = layout(final.nodes, g);
    toneOf = finalTones;
    const shownNodes = [];
    const shownEdges = [];
    const steps = items.filter(late);
    for (const it of items) {
      if (late(it)) continue;
      if (it.kind === 'node') shownNodes.push(it.n);
      else shownEdges.push(it.e);
    }
    graph = { nodes: shownNodes.slice(), edges: shownEdges.slice() };
    for (const n of shownNodes) {
      const rec = addNode(n);
      rec.enter = false;
      paintNode(rec, n);
    }
    for (const e of shownEdges) if (nodes.has(e.from) && nodes.has(e.to)) addEdge(e, 0, false);
    setCounter();
    cam = target(part ? final.nodes.map((n) => n.id) : undefined);
    applyCam();
    const run = { done: null };
    let resolve;
    run.done = new Promise((r) => (resolve = r));
    replaying = run;
    const span = Math.max(ms - 700, 200);
    const t0 = performance.now();
    let next = 0;
    const step = (now) => {
      if (replaying !== run) return;
      const due = Math.floor(((now - t0) / span) * steps.length + 1e-6);
      let burst = 0;
      while (next < steps.length && next <= due) {
        const it = steps[next++];
        if (it.kind === 'node') {
          shownNodes.push(it.n);
          graph = { nodes: shownNodes.slice(), edges: shownEdges };
          addNode(it.n, burst++);
          if (part) pulse(it.n.id, finalTones.node.get(it.n.id) === 'infected' ? 'infected' : 'protected');
        } else if (nodes.has(it.e.from) && nodes.has(it.e.to)) {
          shownEdges.push(it.e);
          graph = { nodes: shownNodes, edges: shownEdges.slice() };
          addEdge(it.e, 80);
        }
      }
      setCounter();
      if (!part) refit(true);
      if (next < steps.length) frame2 = requestAnimationFrame(step);
      else finish();
    };
    let frame2 = requestAnimationFrame(step);
    const finish = () => {
      later(() => {
        if (replaying !== run) return;
        replaying = null;
        const latest = pending ?? final;
        pending = null;
        sync(latest, { animate: false });
        resolve();
      }, 700);
    };
    run.cancel = () => cancelAnimationFrame(frame2);
    return run.done;
  }

  function destroy() {
    cancelAnimationFrame(frame);
    replaying?.cancel?.();
    replaying = null;
    ro?.disconnect();
    timers.forEach(clearTimeout);
    timers.clear();
    root.remove();
  }

  setCounter();
  applyCam();
  return { update, pulse, replay, destroy };
}
