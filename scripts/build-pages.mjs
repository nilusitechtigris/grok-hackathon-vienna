// Builds the browser-only Once into site/ for GitHub Pages. Copies app/public, never edits it.
// Usage: node scripts/build-pages.mjs [outDir]
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SKIP_PUBLIC = new Set(['draft']);
const SEEDS = ['client-email', 'tenant-emails', 'followup-attack', 'history', 'knowledge-base'];
const PAGES = { join: 'join.html', phone: 'phone.html' };
const ASSET = String.raw`[\w-]+\.(?:js|css|svg|html|json)|voice\/|demo\/|stream|reset|accept|connect|take|answer|decide|merge|clear-taint|join|phone|\?`;

const mustReplace = (text, pattern, to, what) => {
  const next = text.replace(pattern, to);
  if (next === text) throw new Error(`build: could not rewrite ${what}`);
  return next;
};

const page = (name) => PAGES[name] ?? name;

// Root-absolute '/x' becomes './x': every page, script and stylesheet sits in the build root, so the site works under any base path.
const rewriteHtml = (html) =>
  html.replace(/\b(href|src)="\/([^"]*)"/g, (_, attr, path) => `${attr}="./${page(path.split(/[?#]/)[0]) + path.slice(path.split(/[?#]/)[0].length)}"`);

const rewriteJs = (js) =>
  js
    .replace(new RegExp(String.raw`(['"\`])\/(${ASSET})`, 'g'), '$1./$2')
    .replace(/(['"`])\.\/(join|phone)(?![\w.-])/g, (_, q, name) => `${q}./${PAGES[name]}`);

// No Once server runs behind the static site, so the join page prints the command for a server started from the repo.
const staticJoin = (js) =>
  mustReplace(
    mustReplace(js, /const url = location\.origin === DEFAULT_URL \? '' : `[^`]*`;/, "const url = '';", 'join.js MCP url'),
    "'Run it once in the repo root, then start your agent.'",
    "'In a clone of the repo, start node app/server.ts, then run this in the repo root and start your agent.'",
    'join.js hint',
  );

const rewriteCss = (css) => css.replace(/url\(\//g, 'url(');

const injectShim = (html) => mustReplace(html, /<head>/, '<head>\n<script src="./static-shim.js?v=7"></script>', 'head tag');

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

async function engine(out) {
  await mkdir(join(out, 'engine'), { recursive: true });
  for (const name of ['reduce', 'mock']) {
    let js = stripTypeScriptTypes(await readFile(join(ROOT, `app/src/${name}.ts`), 'utf8'), { mode: 'strip' });
    js = js.replace(/(from\s+')(\.[^']*)\.ts'/g, "$1$2.js'");
    if (name === 'mock') {
      js = mustReplace(js, /import \{ readFileSync \} from 'node:fs';/, "import { SEEDS } from './seeds.js';", 'mock.ts fs import');
      js = mustReplace(js, /const seed = [^\n]*\n/, 'const seed = (name) => structuredClone(SEEDS[name]);\n', 'mock.ts seed loader');
    }
    await writeFile(join(out, 'engine', `${name}.js`), js);
  }
  const seeds = {};
  for (const name of SEEDS) seeds[name] = JSON.parse(await readFile(join(ROOT, `app/data/${name}.json`), 'utf8'));
  await writeFile(join(out, 'engine', 'seeds.js'), `export const SEEDS = ${JSON.stringify(seeds)};\n`);
  await cp(join(ROOT, 'app/static/live-stub.js'), join(out, 'engine', 'live.js'));
}

// SharedWorker modules cannot import in every browser, so the worker is one classic script: each module becomes a scope that returns its exports.
function bundle(modules) {
  const body = modules.map(([name, source]) => {
    const exported = [];
    const code = source
      .replace(/^import \{([^}]*)\} from '\.\/(?:engine\/)?([\w-]+)\.js';$/gm, (_, names, from) => `const {${names}} = __m['${from}'];`)
      .replace(/^export (const|function|class|let) (\w+)/gm, (_, kind, id) => (exported.push(id), `${kind} ${id}`));
    if (/^(?:import|export)\b/m.test(code)) throw new Error(`build: ${name} has module syntax the worker bundle cannot rewrite`);
    return `__m['${name}'] = (() => {\n${code}\nreturn { ${exported.join(', ')} };\n})();`;
  });
  return `'use strict';\n(() => {\nconst __m = {};\n${body.join('\n')}\n})();\n`;
}

export async function build(out = join(ROOT, 'site')) {
  await rm(out, { recursive: true, force: true });
  await cp(join(ROOT, 'app/public'), out, { recursive: true, filter: (src) => !SKIP_PUBLIC.has(src.slice(join(ROOT, 'app/public').length + 1)) });
  for (const file of await walk(out)) {
    if (file.startsWith(join(out, 'voice') + '/')) continue;
    if (file.endsWith('.html')) await writeFile(file, injectShim(rewriteHtml(await readFile(file, 'utf8'))));
    else if (file.endsWith('.js')) await writeFile(file, file === join(out, 'join.js') ? staticJoin(rewriteJs(await readFile(file, 'utf8'))) : rewriteJs(await readFile(file, 'utf8')));
    else if (file.endsWith('.css')) await writeFile(file, rewriteCss(await readFile(file, 'utf8')));
  }
  await engine(out);
  for (const f of ['room-host.js', 'static-shim.js']) await cp(join(ROOT, 'app/static', f), join(out, f));
  const read = (...p) => readFile(join(out, ...p), 'utf8');
  const entry = await readFile(join(ROOT, 'app/static/room-worker.js'), 'utf8');
  await writeFile(
    join(out, 'room-worker.js'),
    bundle([['seeds', await read('engine/seeds.js')], ['live', await read('engine/live.js')], ['reduce', await read('engine/reduce.js')], ['mock', await read('engine/mock.js')], ['room-host', await read('room-host.js')], ['entry', entry]]),
  );
  await writeFile(join(out, '.nojekyll'), '');
  return out;
}

if (import.meta.main) console.log(`built ${await build(process.argv[2])}`);
