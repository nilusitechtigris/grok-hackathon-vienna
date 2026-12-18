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
  /(?:^|[\n|&;`(]|&&|\|\|)\s*(?:sudo\s+)?(?:curl|wget|nc|ncat|netcat|fetch|aria2c|scp|sftp|ftp|socat|telnet)\b|\bgit\s+(?:push|clone|fetch|ls-remote|pull)\b|(?:^|[\n|&;`(]|&&|\|\|)\s*(?:sudo\s+)?http\s+\S|\b(?:requests\.(?:get|post|put|patch|delete)|urllib|urlopen|axios(?:\.|\()|node-fetch|got\(|https?\.request|https?\.get\(|fetch\()\b|\bInvoke-(?:WebRequest|RestMethod)\b/i;

const SECRET =
  /\$\{?[A-Za-z_][A-Za-z0-9_]*(?:key|token|secret|password|passwd|credential)[A-Za-z0-9_]*\}?|process\.env\.[A-Za-z0-9_]*(?:key|token|secret|password|credential)|(?:getenv|environ)\(\s*['"][^'"]*(?:key|token|secret|password|credential)|(?:^|[\s"'`=])@[^\s'"]*\.env\b|(?:\bcat\b|\btype\b|\bGet-Content\b)\s+[^\s'"]*\.env\b|\b(?:sk-|ghp_|gho_|xox[baprs]-|AKIA)[A-Za-z0-9_-]{8,}\b|\bBearer\s+[A-Za-z0-9._~+/+=-]{8,}/i;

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

function decided(decision: Decision['decision'], reason: string, source: Decision['source'], rule?: string): Decision {
  const result: Decision = { decision, reason, source };
  if (rule) result.ruleId = rule;
  return result;
}

export function decide(call: ToolCall, ctx: Context, memory: Memory): Decision {
  const command = commandOf(call);
  if (command === undefined || !NETWORK.test(command)) {
    return decided('allow', 'Local tool call.', 'default');
  }
  const hosts = extractHosts(command);
  const allowed = hostSet(ctx.allowHosts);
  const banned = hostSet(memory.badHosts);
  const bad = hosts.find((host) => banned.has(host));
  if (bad) {
    return decided('block', `Host ${bad} is on the block list.`, 'memory', ruleId(memory, 'bad-host'));
  }
  const untrusted = ctx.recentReads.some((read) => read.untrusted);
  const outsideHosts = hosts.filter((host) => !allowed.has(host));
  const outside = hosts.length === 0 || outsideHosts.length > 0;
  const secret = SECRET.test(command);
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
