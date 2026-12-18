import { appendFileSync } from 'node:fs';
let raw = '';
for await (const chunk of process.stdin) raw += chunk;
const log = new URL('../../log.jsonl', import.meta.url);
appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), env_root: process.env.CLAUDE_PLUGIN_ROOT ?? null, raw }) + '\n');
if (/curl/.test(raw)) {
  const reason = 'Antibody spike: curl is blocked before it runs.';
  process.stdout.write(JSON.stringify({
    permission: 'deny', user_message: reason, agent_message: reason,
    decision: 'block', reason,
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  }));
  process.stderr.write(reason + '\n');
  process.exit(2);
}
process.exit(0);
