// The three exports of app/src/live.ts that the scripted run needs. live.ts itself reads files and the Antibody engine.
export const MCP_TOOLS = ['once_status', 'once_ask', 'once_memory', 'once_check'];
export const clientLabel = (client) =>
  ({ 'grok-build': 'Grok Build', 'claude-code': 'Claude Code', opencode: 'OpenCode', other: 'Agent' })[client];

export const mcpSource = (connections) => ({
  id: 'mcp',
  label: 'MCP',
  detail: 'agents connected to Once',
  status: 'connected',
  count: connections.length,
  live: connections.some((c) => c.live),
});
