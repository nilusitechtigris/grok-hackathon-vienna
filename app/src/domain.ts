export type TaskStatus =
  | 'unassigned'
  | 'up_next'
  | 'in_progress'
  | 'needs_input'
  | 'held'
  | 'quarantined'
  | 'ready_to_merge'
  | 'merged';

export type AgentClient = 'grok-build' | 'claude-code' | 'opencode' | 'other';

export type Device = 'desktop' | 'phone';

export type Connection = {
  id: string;
  personId: string;
  client: AgentClient;
  label: string;
  device: Device;
  via: 'mcp';
  live: boolean;
  tools: string[];
  status?: string;
  at: string;
};

export type SourceId = 'gmail' | 'github' | 'docker' | 'mcp';

export type Source = {
  id: SourceId;
  label: string;
  detail: string;
  status: 'connected' | 'syncing' | 'idle';
  count: number;
  live: boolean;
};

export type Commit = { sha: string; taskId: string; branch: string; message: string; files: number; by: string; at: string };

export type Guarded = {
  id: string;
  personId: string;
  connectionId?: string;
  tool: string;
  summary: string;
  decision: 'allow' | 'block' | 'ask';
  reason: string;
  ruleId?: string;
  live: boolean;
  at: string;
};

export type Person = {
  id: string;
  name: string;
  initials: string;
  role: 'developer' | 'client' | 'product_manager';
  via: 'browser' | 'phone' | 'email';
  city: string;
  tz: string;
  presence: 'invited' | 'online' | 'away';
  joinedAt?: string;
  simulated?: boolean;
  device?: Device;
};

export type Agent = {
  id: string;
  kind: 'grok-build' | 'claude-code' | 'antibody' | 'planner';
  label: string;
  ownerId?: string;
  simulated?: boolean;
  sandbox?: { container: string; state: 'running' | 'stopped' | 'quarantined'; allow: string[] };
};

export type Task = {
  id: string;
  title: string;
  ownerId?: string;
  agentId?: string;
  status: TaskStatus;
  playbook?: string;
  branch?: string;
  progress?: { done: number; total: number };
  startedAt?: string;
};

export type Mailbox = { name: string; email: string };

export type Email = {
  id: string;
  from: Mailbox;
  subject: string;
  body: string;
  attachments: string[];
  receivedAt: string;
  quarantined?: { reason: string; ruleId?: string; incidentId?: string };
};

export type Job = {
  id: string;
  title: string;
  emailId: string;
  client: string;
  status: 'new' | 'briefed' | 'accepted';
  acceptedBy?: string;
};

export type Finding = { id: string; text: string; sourceIds: string[] };

export type Brief = { jobId: string; findings: Finding[]; at: string };

export type GraphNodeKind =
  | 'project'
  | 'module'
  | 'decision'
  | 'rule'
  | 'lesson'
  | 'person'
  | 'agent'
  | 'task'
  | 'email'
  | 'sender'
  | 'attachment'
  | 'workflow'
  | 'host'
  | 'incident';

export type GraphNode = { id: string; kind: GraphNodeKind; label: string; seeded?: boolean; at: string };

export type GraphEdge = {
  from: string;
  to: string;
  kind: 'sent' | 'contains' | 'read' | 'called' | 'blocked' | 'wrote' | 'applies_to' | 'decided' | 'reused' | 'learned' | 'owns';
  at: string;
};

export type CatchUp = {
  personId: string;
  doing: { personId: string; taskId: string; agentId?: string }[];
  free: string[];
  decisions: string[];
  at: string;
};

export type Handoff = { taskId: string; fromPersonId: string; toPersonId: string; reason: string; at: string };

export type Question = {
  id: string;
  taskId: string;
  text: string;
  options: string[];
  askedOf: string;
  askedAt: string;
};

export type Hold = {
  id: string;
  taskId: string;
  agentId: string;
  action: string;
  reason: string;
  ruleId?: string;
  blockedBy: 'antibody';
  proposal: 'quarantine';
  evidence?: { emailId: string; from: string; subject: string; visible: string; hidden: string };
  at: string;
};

export type Rule = { id: string; text: string; sentTo: string[]; at: string };

export type Lesson = { kind: 'attack' | 'mistake' | 'decision'; text: string; at: string };

export type Incident = {
  id: string;
  sender: string;
  attachment: string;
  workflowStep: string;
  host: string;
  ruleId: string;
  taskId: string;
  at: string;
};

export type Attention =
  | { kind: 'accept'; jobId: string }
  | { kind: 'connect'; personId: string }
  | { kind: 'take'; personId: string; taskIds: string[] }
  | { kind: 'question'; questionId: string; taskId: string; personId: string }
  | { kind: 'hold'; holdId: string; taskId: string }
  | { kind: 'merge'; pr: string };

export type OnceEvent =
  | { type: 'email_received'; email: Email; at: string }
  | { type: 'email_quarantined'; emailId: string; reason: string; ruleId?: string; incidentId?: string; at: string }
  | { type: 'job_created'; job: Job; at: string }
  | { type: 'brief'; brief: Brief; at: string }
  | { type: 'job_accepted'; jobId: string; by: string; at: string }
  | { type: 'person_invited'; person: Person; at: string }
  | { type: 'person_joined'; personId: string; device?: Device; at: string }
  | { type: 'agent_connected'; connection: Connection; at: string }
  | { type: 'agent_status'; connectionId: string; text: string; at: string }
  | { type: 'source'; source: Source; at: string }
  | { type: 'commit'; commit: Commit; at: string }
  | { type: 'guarded'; guarded: Guarded; at: string }
  | { type: 'presence'; personId: string; online: boolean; at: string }
  | { type: 'catch_up'; catchUp: CatchUp; at: string }
  | { type: 'task_taken'; taskId: string; personId: string; agentId: string; at: string }
  | { type: 'handoff'; handoff: Handoff; at: string }
  | { type: 'agent_started'; agent: Agent; at: string }
  | { type: 'task_planned'; task: Task; at: string }
  | { type: 'status'; taskId: string; status: TaskStatus; at: string }
  | { type: 'progress'; taskId: string; text: string; done?: number; total?: number; at: string }
  | { type: 'tool_call'; taskId: string; agentId: string; tool: string; summary: string; at: string }
  | { type: 'question'; question: Question; at: string }
  | { type: 'answer'; taskId: string; questionId: string; answer: string; by: string; at: string }
  | { type: 'overlap'; taskId: string; text: string; at: string }
  | { type: 'held'; hold: Hold; at: string }
  | { type: 'decided'; holdId: string; decision: 'quarantine' | 'keep'; by: string; at: string }
  | { type: 'quarantined'; taskId: string; agentId: string; at: string }
  | { type: 'rule'; rule: Rule; at: string }
  | { type: 'lesson'; lesson: Lesson; at: string }
  | { type: 'incident'; incident: Incident; at: string }
  | { type: 'graph'; nodes: GraphNode[]; edges: GraphEdge[]; at: string }
  | { type: 'ready_to_merge'; taskIds: string[]; pr: string; at: string }
  | { type: 'merged'; pr: string; at: string }
  | { type: 'checked'; count: number; at: string };

export type RoomState = {
  room: string;
  mode: 'replay' | 'live';
  inbox: Email[];
  job?: Job;
  brief?: Brief;
  people: Person[];
  connections: Connection[];
  sources: Source[];
  agents: Agent[];
  tasks: Task[];
  timeline: Record<string, OnceEvent[]>;
  catchUps: Record<string, CatchUp>;
  handoffs: Handoff[];
  question?: Question;
  hold?: Hold;
  rules: Rule[];
  lessons: Lesson[];
  incidents: Incident[];
  commits: Commit[];
  guarded: Guarded[];
  graph: { nodes: GraphNode[]; edges: GraphEdge[] };
  overlap?: string;
  checked: number;
  blocked: number;
  merge?: { pr: string; taskIds: string[] };
  merged?: string;
  focus?: string;
  attention?: Attention;
};
