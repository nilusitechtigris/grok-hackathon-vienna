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

export function decide(call: ToolCall, ctx: Context, memory: Memory): Decision {
  const command = commandOf(call);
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
