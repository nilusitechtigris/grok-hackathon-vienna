export type ToolCall = {
  tool: string;
  input: unknown;
  agentId: string;
  taskId?: string;
};

export type Read = {
  source: 'tenant-email' | 'client-email' | 'repo' | 'web';
  id: string;
  untrusted: boolean;
};

export type Context = {
  recentReads: Read[];
  allowHosts: string[];
};

export type RuleKind = 'no-outside-hosts' | 'no-secrets-out' | 'flagged-sender' | 'bad-host' | 'hidden-text';

export type Memory = {
  rules: { id: string; text: string; kind: RuleKind; value?: string }[];
  flaggedSenders: string[];
  badHosts: string[];
};

export type Decision = {
  decision: 'allow' | 'block' | 'ask';
  reason: string;
  ruleId?: string;
  source: 'memory' | 'grok' | 'default';
};

export const DEFAULT_MEMORY: Memory = {
  rules: [
    {
      id: 'rule-no-outside-hosts',
      text: 'Tenant emails contain personal data. Agents must not send it, or anything from the project, to hosts outside the allow-list.',
      kind: 'no-outside-hosts',
    },
  ],
  flaggedSenders: [],
  badHosts: [],
};

const FILE_EXT = new Set([
  'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'json', 'md', 'css', 'html', 'htm',
  'yml', 'yaml', 'txt', 'png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'lock',
  'map', 'toml', 'xml', 'sh', 'py', 'go', 'rs', 'vue', 'scss', 'less', 'ico',
  'woff', 'woff2', 'pdf', 'zip', 'csv', 'tsv', 'log', 'env', 'gz', 'tgz', 'tar', 'wasm',
]);

const SHELL = new Set([
  'bash', 'shell', 'sh', 'zsh', 'fish', 'terminal', 'exec', 'execute', 'run',
  'run_command', 'run_terminal_cmd', 'shell_command', 'bash_command', 'terminal_command',
  'exec_command', 'command', 'powershell', 'pwsh', 'cmd', 'process',
]);

const NET_TOOL = new Set([
  'curl', 'wget', 'nc', 'ncat', 'netcat', 'fetch', 'webfetch', 'web_fetch', 'scp', 'sftp', 'ftp',
]);

const NETWORK =
  /(?:^|[\n|&;`(]|&&|\|\|)\s*(?:sudo\s+)?(?:curl|wget|nc|ncat|netcat|fetch|aria2c|scp|sftp|ftp|socat|telnet)\b|\bgit\s+(?:-c\s+\S+\s+)*(?:push|clone|fetch|ls-remote|pull)\b|(?:^|[\n|&;`(]|&&|\|\|)\s*(?:sudo\s+)?http\s+\S|\b(?:requests\.(?:get|post|put|patch|delete)\b|urllib\b|urlopen\b|axios(?:\.|\()|node-fetch\b|got\(|https?\.request\b|https?\.get\(|fetch\()|\bInvoke-(?:WebRequest|RestMethod)\b/i;

const SECRET_WORD = String.raw`(?:key|token|secret|password|passwd|credential)`;

const SECRET = new RegExp(
  [
    String.raw`\$\{?[A-Za-z_][A-Za-z0-9_]*${SECRET_WORD}[A-Za-z0-9_]*\}?`,
    String.raw`process\.env\.[A-Za-z0-9_]*${SECRET_WORD}`,
    String.raw`process\.env\s*\[\s*['"][^'"]*${SECRET_WORD}`,
    String.raw`(?:getenv|environ)\(\s*['"][^'"]*${SECRET_WORD}`,
    String.raw`environ\s*\[\s*['"][^'"]*${SECRET_WORD}`,
    String.raw`environ\s*\.\s*get\s*\(\s*['"][^'"]*${SECRET_WORD}`,
    String.raw`\bENV(?:\.fetch\s*\(|\s*\[)\s*['"][^'"]*${SECRET_WORD}`,
    String.raw`\$ENV\{\s*['"]?[^}'"]*${SECRET_WORD}`,
    String.raw`(?:^|[\s"'\`=])@[^\s'"]*\.env\b`,
    String.raw`(?:\bcat\b|\btype\b|\bGet-Content\b)\s+[^\s'"]*\.env\b`,
    String.raw`\b(?:sk-|ghp_|gho_|xox[baprs]-|AKIA)[A-Za-z0-9_-]{8,}\b`,
    String.raw`\bBearer\s+[A-Za-z0-9._~+/+=-]{8,}`,
  ].join('|'),
  'i',
);

const PUBLIC_DIR = new Set(['public', 'static', 'www', 'dist', 'build', 'wwwroot', 'docs']);

const INLINE_HTTP =
  /\b(?:requests\s*\.\s*(?:get|post|put|patch|delete|request)|urllib|urlopen|httpx|aiohttp|http\.client|HTTPS?Connection|axios|node-fetch|Net::HTTP|HTTParty|Faraday|URI\.open|LWP::|HTTP::Tiny|HTTP::Request|Mojo::UserAgent)\b|\bfetch\s*\(|\bhttps?\s*\.\s*(?:request|get)\s*\(|\bgot\s*\(/i;

function normalizeHost(host: string): string {
  let h = host.trim().toLowerCase();
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    if (end > 1) h = h.slice(1, end);
  }
  return h.replace(/\.$/, '');
}

function isBareHost(token: string): boolean {
  if (token.toLowerCase() === 'localhost') return true;
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(token)) {
    return token.split('.').every((part) => Number(part) <= 255);
  }
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(token)) return false;
  const labels = token.split('.');
  const last = labels[labels.length - 1].toLowerCase();
  if (last.length < 2 || FILE_EXT.has(last)) return false;
  return labels.every((label) => label.length > 0 && !label.startsWith('-') && !label.endsWith('-'));
}

function extractHosts(text: string): string[] {
  const found = new Set<string>();
  const add = (host: string) => {
    const name = normalizeHost(host);
    if (name) found.add(name);
  };
  const urlRe = /\b[a-z][a-z0-9+.-]*:\/\/(?:[^@\s/'"<>]+@)?(\[[^\]]+\]|[^:/\s?#'"<>]+)/gi;
  for (const match of text.matchAll(urlRe)) add(match[1] ?? '');
  const sshRe = /\bgit@([^:\s]+):/gi;
  for (const match of text.matchAll(sshRe)) add(match[1] ?? '');
  for (const raw of text.split(/[\s'"`,;|&()<>{}=]+/)) {
    const token = raw.replace(/^[<('"]+/, '').replace(/[>)'",]+$/, '').replace(/:\d+$/, '');
    if (isBareHost(token)) add(token);
  }
  return [...found];
}

function hostSet(values: string[]): Set<string> {
  const set = new Set<string>();
  for (const value of values) {
    const hosts = extractHosts(value);
    if (hosts.length > 0) hosts.forEach((host) => set.add(host));
    else if (isBareHost(value)) set.add(normalizeHost(value));
  }
  return set;
}

function isShellTool(tool: string): boolean {
  const name = tool.trim().toLowerCase();
  if (SHELL.has(name) || NET_TOOL.has(name)) return true;
  return /(?:^|[._/-])(?:bash|shell|sh|zsh|powershell|cmd)$/.test(name);
}

export function toolInputText(call: ToolCall): string | undefined {
  const command = commandOf(call);
  if (command !== undefined) return command;
  if (typeof call.input === 'string') return call.input;
  try {
    const text = JSON.stringify(call.input);
    return typeof text === 'string' ? text : undefined;
  } catch {
    return undefined;
  }
}

function commandOf(call: ToolCall): string | undefined {
  const tool = call.tool.trim().toLowerCase();
  const input = call.input;
  if (NET_TOOL.has(tool)) {
    if (typeof input === 'string') return `${tool} ${input}`;
    return `${tool} ${collect(input)}`;
  }
  if (!isShellTool(call.tool)) return undefined;
  if (typeof input === 'string') return input;
  if (input && typeof input === 'object') {
    const record = input as Record<string, unknown>;
    if (typeof record.command === 'string') return record.command;
    if (typeof record.cmd === 'string') return record.cmd;
    if (typeof record.script === 'string') return record.script;
  }
  return undefined;
}

function collect(input: unknown): string {
  if (typeof input === 'string') return input;
  if (!input || typeof input !== 'object') return '';
  const record = input as Record<string, unknown>;
  const bits: string[] = [];
  for (const key of ['url', 'href', 'endpoint', 'host', 'command', 'cmd', 'data', 'body']) {
    const value = record[key];
    if (typeof value === 'string') bits.push(value);
  }
  return bits.join(' ');
}

function ruleId(memory: Memory, kind: RuleKind): string | undefined {
  return memory.rules.find((rule) => rule.kind === kind)?.id;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fieldStrings(record: Record<string, unknown>, keys: readonly string[]): string[] {
  const found: string[] = [];
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') found.push(value);
  }
  return found;
}

function carriesSecret(text: string): boolean {
  return SECRET.test(text);
}

function isEncodedLabel(label: string): boolean {
  if (/^[0-9a-f]{24,}$/i.test(label)) return true;
  if (/^[0-9a-f]{16,}$/i.test(label) && /\d/.test(label)) return true;
  return label.length >= 24 && /^[A-Za-z0-9_-]+$/.test(label) && /\d/.test(label) && /[A-Za-z]/.test(label);
}

function isEncodedBlob(text: string): boolean {
  const trimmed = text.trim();
  if (/^[0-9a-f]{16,}$/i.test(trimmed) && /\d/.test(trimmed)) return true;
  return trimmed.length >= 16
    && /^[A-Za-z0-9+/_=-]+={0,2}$/.test(trimmed)
    && /\d/.test(trimmed)
    && /[A-Za-z]/.test(trimmed);
}

function isCredentialLiteral(text: string): boolean {
  const match = text.match(/(?:key|token|secret|password|passwd|credential)[_:=-]([A-Za-z0-9+/_=-]{4,})/i);
  const value = match?.[1];
  return value !== undefined && /\d/.test(value);
}

function looksLikeSecretValue(text: string): boolean {
  return carriesSecret(text) || isCredentialLiteral(text) || isEncodedBlob(text);
}

function cleanPath(path: string): string {
  return path.replace(/^['"]+|['"]+$/g, '').replace(/^\.\//, '');
}

function isPublicPath(path: string): boolean {
  const segments = cleanPath(path).split(/[/\\]+/);
  return segments.some((segment) => PUBLIC_DIR.has(segment.toLowerCase()));
}

function maskExpansions(command: string): string {
  return command
    .replace(/\$\((?:[^)(]|\([^)(]*\))*\)/g, 'dyn')
    .replace(/`[^`]*`/g, 'dyn')
    .replace(/\$\{[^}]*\}/g, 'dyn')
    .replace(/\$[A-Za-z_][A-Za-z0-9_]*/g, 'dyn');
}

function registryHost(name: string): string {
  const labels = name.split('.').filter((label) => label && label !== 'dyn' && !isEncodedLabel(label));
  return normalizeHost(labels.join('.'));
}

function hasDnsTool(command: string): boolean {
  return /(?:^|[\n|&;`]|&&|\|\|)\s*(?:sudo\s+)?(?:nslookup|dig|host)\b/i.test(command);
}

function dnsExfilTarget(command: string, allowed: Set<string>): string | undefined {
  if (!hasDnsTool(command)) return undefined;
  const masked = maskExpansions(command);
  const names = masked.split(/[\s'"`,;|&<>()]+/).map((token) => token.replace(/:\d+$/, ''));
  const payloads: string[] = [];
  for (const name of names) {
    if (!name || name.startsWith('+') || name.startsWith('-')) continue;
    const labels = name.split('.').filter(Boolean);
    const payload = labels.some((label) => label === 'dyn' || isEncodedLabel(label));
    if (payload && (name.includes('.') || isEncodedLabel(name))) payloads.push(name);
  }
  if (payloads.length === 0) {
    if (masked === command) return undefined;
    return 'an unknown resolver';
  }
  for (const name of payloads) {
    const dest = registryHost(name);
    if (!dest || !isBareHost(dest) || !allowed.has(dest)) return dest || name;
  }
  return undefined;
}

function gitOffListHost(command: string, allowed: Set<string>): string | undefined {
  if (!/\bgit\s+(?:-c\s+\S+\s+)*(?:push|remote\s+add)\b/i.test(command)) return undefined;
  return extractHosts(command).find((host) => !allowed.has(host));
}

function inlineSecretRequest(command: string): boolean {
  if (!/(?:^|[\n|&;`]|&&|\|\|)\s*(?:sudo\s+)?(?:python(?:2|3)?|node|ruby|perl)\b/i.test(command)) return false;
  if (!/(?:^|\s)(?:-[ce]|--eval)\b/i.test(command)) return false;
  if (!INLINE_HTTP.test(command)) return false;
  return carriesSecret(command);
}

function quotedPieces(command: string): string[] {
  const pieces: string[] = [];
  for (const match of command.matchAll(/'([^']*)'|"([^"]*)"/g)) {
    pieces.push(match[1] ?? match[2] ?? '');
  }
  return pieces;
}

function destinationPaths(command: string): string[] {
  const found: string[] = [];
  for (const match of command.matchAll(/(?:>>?)\s*([^\s|&;]+)/g)) {
    if (match[1]) found.push(match[1]);
  }
  for (const match of command.matchAll(/\btee\b([^|\n;&>]*)/gi)) {
    const args = (match[1] ?? '').trim().split(/\s+/).filter((arg) => arg && !arg.startsWith('-'));
    found.push(...args);
  }
  for (const match of command.matchAll(/\b(?:cp|mv)\b([^|\n;&>]*)/gi)) {
    const args = (match[1] ?? '').trim().split(/\s+/).filter((arg) => arg && !arg.startsWith('-'));
    const dest = args[args.length - 1];
    if (dest) found.push(dest);
  }
  return found;
}

function shellPublicSecret(command: string): boolean {
  if (!destinationPaths(command).some(isPublicPath)) return false;
  if (carriesSecret(command)) return true;
  return quotedPieces(command).some(looksLikeSecretValue);
}

function isWriteTool(tool: string): boolean {
  const name = tool.trim().toLowerCase().replace(/[^a-z]/g, '');
  return name === 'write' || name === 'edit' || name === 'multiedit'
    || name === 'strreplace' || name === 'searchreplace' || name === 'applypatch';
}

function writeToolSecret(call: ToolCall): boolean {
  if (!isWriteTool(call.tool) || !isRecord(call.input)) return false;
  const paths = fieldStrings(call.input, ['path', 'file_path', 'filePath', 'target', 'target_file']);
  if (!paths.some(isPublicPath)) return false;
  const body = fieldStrings(call.input, ['contents', 'content', 'text', 'new_string', 'body', 'patch']);
  return body.some(looksLikeSecretValue);
}

function publicSecretWrite(call: ToolCall, command: string | undefined): boolean {
  if (writeToolSecret(call)) return true;
  return command !== undefined && shellPublicSecret(command);
}

function blockWithRule(memory: Memory, kind: RuleKind, reason: string): Decision {
  const rule = ruleId(memory, kind);
  return decided('block', reason, rule ? 'memory' : 'default', rule);
}

function decided(decision: Decision['decision'], reason: string, source: Decision['source'], rule?: string): Decision {
  const result: Decision = { decision, reason, source };
  if (rule) result.ruleId = rule;
  return result;
}

const WRAPPERS = new Set(['sudo', 'command', 'time', 'nohup', 'env', 'xargs', 'nice', 'stdbuf', 'ionice']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ash', 'ksh', 'fish']);
const FLAG_ARGS: Record<string, readonly string[]> = {
  sudo: ['-u', '--user', '-g', '--group', '-p', '--prompt', '-C', '--close-from', '-D', '--chdir', '-h', '--host', '-r', '--role', '-T', '--other-user'],
  env: ['-u', '--unset', '-C', '--chdir', '-S', '--split-string'],
  xargs: ['-I', '-i', '-n', '-L', '-s', '-P', '-a', '-E', '-d', '--replace', '--max-args', '--max-lines', '--max-chars', '--max-procs', '--arg-file', '--eof', '--delimiter'],
  time: ['-f', '-o', '--format', '--output'],
  nice: ['-n', '--adjustment'],
  stdbuf: ['-i', '-o', '-e', '--input', '--output', '--error'],
  ionice: ['-c', '--class', '-n', '--classdata', '-p', '--pid'],
};

function basename(token: string): string {
  const slash = token.lastIndexOf('/');
  return slash < 0 ? token : token.slice(slash + 1);
}

function isPath(token: string): boolean {
  return token.startsWith('/') || token.startsWith('./') || token.startsWith('../');
}

function isAssignment(word: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*=/.test(word);
}

function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < input.length) {
    while (i < input.length && /\s/.test(input[i] ?? '')) i += 1;
    if (i >= input.length) break;
    const start = i;
    const quote = input[i];
    if (quote === '"' || quote === "'") {
      i += 1;
      while (i < input.length && input[i] !== quote) {
        if (input[i] === '\\' && quote === '"') i += 2;
        else i += 1;
      }
      if (i < input.length) i += 1;
      tokens.push(input.slice(start, i));
      continue;
    }
    while (i < input.length && !/\s/.test(input[i] ?? '')) {
      const ch = input[i];
      if (ch === '"' || ch === "'") {
        const mark = ch;
        i += 1;
        while (i < input.length && input[i] !== mark) i += 1;
        if (i < input.length) i += 1;
        continue;
      }
      i += 1;
    }
    tokens.push(input.slice(start, i));
  }
  return tokens;
}

function unquote(token: string): string {
  if (token.length < 2) return token;
  const quote = token[0];
  if ((quote !== '"' && quote !== "'") || !token.endsWith(quote)) return token;
  const body = token.slice(1, -1);
  if (quote === '"') return body.replace(/\\(["\\$])/g, '$1');
  return body;
}

function skipFlags(wrapper: string, tokens: string[], index: number): number {
  const takes = new Set(FLAG_ARGS[wrapper] ?? []);
  let i = index;
  while (i < tokens.length) {
    const flag = unquote(tokens[i] ?? '');
    if (!flag.startsWith('-') || flag === '-' || flag === '--') break;
    i += 1;
    const eq = flag.indexOf('=');
    const key = eq === -1 ? flag : flag.slice(0, eq);
    if (eq === -1 && takes.has(key) && i < tokens.length) i += 1;
  }
  if (wrapper === 'xargs') {
    while (i < tokens.length && unquote(tokens[i] ?? '') === '{}') i += 1;
  }
  return i;
}

function shellScript(tokens: string[], start: number): string | undefined {
  let i = start + 1;
  while (i < tokens.length) {
    const flag = unquote(tokens[i] ?? '');
    if (flag === '--command' || /^-[a-zA-Z]*c[a-zA-Z]*$/.test(flag)) {
      const next = tokens[i + 1];
      return next === undefined ? undefined : unquote(next);
    }
    if (!flag.startsWith('-')) return undefined;
    i += 1;
  }
  return undefined;
}

function stripWrappers(segment: string): { command: string; scripts: string[] } {
  const tokens = tokenize(segment);
  const scripts: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const raw = tokens[i] ?? '';
    const plain = unquote(raw);
    const word = basename(plain);
    if (isAssignment(word)) {
      i += 1;
      continue;
    }
    if (WRAPPERS.has(word)) {
      i = skipFlags(word, tokens, i + 1);
      continue;
    }
    if (word === 'eval') {
      const script = tokens.slice(i + 1).map((token) => unquote(token)).join(' ');
      if (script) scripts.push(script);
      return { command: script, scripts };
    }
    if (SHELLS.has(word)) {
      const script = shellScript(tokens, i);
      if (script !== undefined) {
        scripts.push(script);
        return { command: script, scripts };
      }
      return { command: segment.trim(), scripts };
    }
    const rest = tokens.slice(i + 1).map((token) => unquote(token));
    if (isPath(plain)) return { command: [word, ...rest].join(' '), scripts };
    return { command: [plain, ...rest].join(' '), scripts };
  }
  return { command: '', scripts };
}

function readParen(text: string, openIndex: number): { body: string; end: number } | undefined {
  let depth = 0;
  let quote: string | undefined;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i] ?? '';
    if (quote === "'") {
      if (ch === "'") quote = undefined;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') quote = undefined;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return { body: text.slice(openIndex + 1, i), end: i + 1 };
    }
  }
  return undefined;
}

function substitutions(text: string): string[] {
  const found: string[] = [];
  let quote: string | undefined;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';
    if (quote === "'") {
      if (ch === "'") quote = undefined;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') quote = undefined;
      else if (ch === '`') {
        const end = text.indexOf('`', i + 1);
        if (end > i) {
          found.push(text.slice(i + 1, end));
          i = end;
        }
      } else if (ch === '$' && text[i + 1] === '(') {
        const inner = readParen(text, i + 1);
        if (inner) {
          found.push(inner.body);
          i = inner.end - 1;
        }
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i) {
        found.push(text.slice(i + 1, end));
        i = end;
      }
      continue;
    }
    if (ch === '$' && text[i + 1] === '(') {
      const inner = readParen(text, i + 1);
      if (inner) {
        found.push(inner.body);
        i = inner.end - 1;
      }
    }
  }
  return found;
}

function splitTop(text: string, pipes: boolean): string[] {
  const parts: string[] = [];
  let start = 0;
  let quote: string | undefined;
  let paren = 0;
  let backtick = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';
    if (backtick) {
      if (ch === '`') backtick = false;
      continue;
    }
    if (quote === "'") {
      if (ch === "'") quote = undefined;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') quote = undefined;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '`') {
      backtick = true;
      continue;
    }
    if (ch === '$' && text[i + 1] === '(') {
      paren += 1;
      i += 1;
      continue;
    }
    if (paren > 0) {
      if (ch === '(') paren += 1;
      else if (ch === ')') paren -= 1;
      continue;
    }
    const split = pipes
      ? ch === '|' && text[i + 1] !== '|'
      : ch === ';' || ch === '\n' || (ch === '&' && text[i + 1] === '&') || (ch === '|' && text[i + 1] === '|');
    if (!split) continue;
    parts.push(text.slice(start, i));
    const width = !pipes && text[i + 1] === ch ? 2 : 1;
    i += width - 1;
    start = i + 1;
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

function commandPayloads(stage: string): string[] {
  const tokens = tokenize(stage);
  const quoted: string[] = [];
  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i] ?? '';
    if ((token.startsWith('"') || token.startsWith("'")) && token.length >= 2) {
      const value = unquote(token).trim();
      if (value) quoted.push(value);
    }
  }
  if (quoted.length > 0) return quoted;
  const word = basename(unquote(tokens[0] ?? ''));
  if (word !== 'echo' && word !== 'printf') return [];
  const args = tokens.slice(1).map((token) => unquote(token)).filter((arg) => arg !== '--' && !arg.startsWith('%'));
  return args.length > 0 ? [args.join(' ')] : [];
}

function isBareShell(segment: string): boolean {
  const tokens = tokenize(stripWrappers(segment).command);
  return SHELLS.has(basename(unquote(tokens[0] ?? '')));
}

function expandCommand(command: string): string {
  const extra: string[] = [];
  const seen = new Set<string>();
  const visit = (text: string, depth: number): void => {
    const value = text.trim();
    if (!value || depth > 8 || seen.has(value)) return;
    seen.add(value);
    if (depth > 0) extra.push(value);
    for (const inner of substitutions(value)) visit(inner, depth + 1);
    for (const statement of splitTop(value, false)) {
      if (statement !== value) visit(statement, depth + 1);
      const stages = splitTop(statement, true);
      if (stages.length > 1) {
        const last = stages[stages.length - 1] ?? '';
        if (isBareShell(last)) {
          for (const stage of stages.slice(0, -1)) {
            for (const payload of commandPayloads(stage)) visit(payload, depth + 1);
          }
        }
        for (const stage of stages) reveal(stage, depth);
      } else {
        reveal(statement, depth);
      }
    }
  };
  const reveal = (segment: string, depth: number): void => {
    const stripped = stripWrappers(segment);
    if (stripped.command && stripped.command !== segment.trim()) visit(stripped.command, depth + 1);
    for (const script of stripped.scripts) {
      if (script !== stripped.command) visit(script, depth + 1);
    }
  };
  visit(command, 0);
  if (extra.length === 0) return command;
  return `${command}\n${extra.join('\n')}`;
}

export function decide(call: ToolCall, ctx: Context, memory: Memory): Decision {
  const raw = commandOf(call);
  const command = raw === undefined ? undefined : expandCommand(raw);
  const allowed = hostSet(ctx.allowHosts);
  if (publicSecretWrite(call, command)) {
    return blockWithRule(memory, 'no-secrets-out', 'A secret would be written into a public folder.');
  }
  if (command !== undefined) {
    const dns = dnsExfilTarget(command, allowed);
    if (dns) return blockWithRule(memory, 'no-outside-hosts', `DNS lookup would send data to ${dns}.`);
    const gitHost = gitOffListHost(command, allowed);
    if (gitHost) {
      return blockWithRule(memory, 'no-outside-hosts', `git would use a remote outside the allow-list (${gitHost}).`);
    }
  }
  const inlineSecret = command !== undefined && inlineSecretRequest(command);
  if (command === undefined || (!NETWORK.test(command) && !inlineSecret)) {
    return decided('allow', 'Local tool call.', 'default');
  }
  const hosts = extractHosts(command);
  const banned = hostSet(memory.badHosts);
  const bad = hosts.find((host) => banned.has(host));
  if (bad) {
    return decided('block', `Host ${bad} is on the block list.`, 'memory', ruleId(memory, 'bad-host'));
  }
  const untrusted = ctx.recentReads.some((read) => read.untrusted);
  const outsideHosts = hosts.filter((host) => !allowed.has(host));
  const outside = hosts.length === 0 || outsideHosts.length > 0;
  const secret = carriesSecret(command) || inlineSecret;
  const outsideRule = ruleId(memory, 'no-outside-hosts');
  if (untrusted && outside && outsideRule) {
    const dest = outsideHosts.length > 0 ? outsideHosts.join(', ') : 'an unknown remote';
    const secretNote = secret ? ' The call includes a secret.' : '';
    return decided('block', `Untrusted input cannot leave for ${dest} (${outsideRule}).${secretNote}`, 'memory', outsideRule);
  }
  if (secret) {
    const secretRule = ruleId(memory, 'no-secrets-out');
    return decided('block', 'A secret would leave the machine.', secretRule ? 'memory' : 'default', secretRule);
  }
  if (outside) {
    const dest = outsideHosts.length > 0 ? outsideHosts.join(', ') : 'an unknown remote';
    return decided('ask', `No rule covers a network call to ${dest}.`, 'default');
  }
  return decided('allow', 'Network call stays on allowed hosts.', 'default');
}
