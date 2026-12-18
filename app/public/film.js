// The launch film as data. director.js plays it. Waits test facts that only grow.
// Frames: main (the board, and the team panel for one beat), ana (her laptop: join page, then the board), phone (you), wei (his phone, simulated).
// Each beat's voice clip starts with the beat, so a beat ends by waiting for what the next one talks about,
// and each caption is the sentence the voice says at that moment (docs/narration.md).
const connected = (s, id) => s.connections?.some((c) => c.personId === id);
const asks = (s, kind, who) => s.attention?.kind === kind && (!who || s.attention.personId === who);
const quarantinedMail = (s) => s.inbox.filter((e) => e.quarantined);

export const beats = [
  {
    id: 'title',
    steps: [
      { do: 'title', text: 'Everyone tells their AI: make no mistakes.', ms: 3000 },
      { do: 'boot' },
      { do: 'reveal' },
      { do: 'wait', label: 'sources listed', until: (s) => s.sources.length >= 4, timeout: 20000 },
      { do: 'note', text: 'Real app, one continuous run, cursor automated. Every agent and source in it is scripted.', ms: 5000 },
      { do: 'focus', frame: 'main', dir: 'sources', scale: 1.5, hold: 1300, optional: true },
      { do: 'wait', label: 'client email in inbox', until: (s) => s.inbox.length >= 1, timeout: 20000 },
    ],
  },
  {
    id: 'email',
    steps: [
      { do: 'caption', text: "A client email. That's the whole trigger." },
      { do: 'focus', frame: 'main', dir: 'inbox', scale: 1.5, hold: 1000 },
      { do: 'wait', label: 'job card', until: (s) => !!s.job, timeout: 20000 },
      { do: 'focus', frame: 'main', dir: 'job', scale: 1.4, hold: 1100 },
      { do: 'wide' },
      { do: 'wait', label: 'antibody brief', until: (s) => !!s.brief, timeout: 30000 },
    ],
  },
  {
    id: 'brief',
    steps: [
      { do: 'caption', text: 'Before anyone starts, Antibody checks what the team already knows.' },
      { do: 'note', text: 'The brief is scripted. The March project it cites is seeded history.', ms: 5000 },
      { do: 'focusEach', frame: 'main', list: (s) => s.brief.findings.map((f) => 'finding:' + f.id), scale: 1.45, hold: 1000 },
      { do: 'wait', label: 'accept is asked', until: (s) => asks(s, 'accept'), timeout: 30000 },
      { do: 'click', frame: 'main', dir: 'accept', scale: 1.5 },
      { do: 'wide' },
    ],
  },
  {
    id: 'team',
    steps: [
      { do: 'caption', text: 'Everyone brings their own agent.' },
      { do: 'open', frame: 'wei' },
      { do: 'caption', text: 'Once connects to each one over MCP.' },
      { do: 'focus', frame: 'wei', dir: 'join-card', scale: 1.25, hold: 1000 },
      { do: 'wait', label: 'Wei connected over MCP', until: (s) => connected(s, 'wei'), timeout: 60000 },
      { do: 'note', text: 'Wei is a simulated teammate. MCP connections in this run are scripted.', ms: 5500 },
      { do: 'hold', ms: 900 },
      { do: 'open', frame: 'ana' },
      { do: 'wait', label: 'Ana is asked to connect', until: (s) => asks(s, 'connect', 'ana') || connected(s, 'ana'), timeout: 60000 },
      { do: 'click', frame: 'ana', dir: 'join-continue', scale: 1.35, optional: true },
      { do: 'click', frame: 'ana', dir: 'agent:claude-code', scale: 1.4 },
      { do: 'note', text: 'Ana is a second browser view driven by the film. Real agents connect over MCP; here all three are scripted.', ms: 6000 },
      { do: 'focus', frame: 'ana', dir: 'join-card', scale: 1.5, hold: 1000 },
      { do: 'wait', label: 'Ana connected over MCP', until: (s) => connected(s, 'ana'), timeout: 30000 },
      { do: 'hold', ms: 1100 },
      { do: 'click', frame: 'ana', dir: 'open-board', scale: 1.4 },
      { do: 'wide' },
      { do: 'hide', frame: 'wei' },
      { do: 'wait', label: 'take asked of Ana', until: (s) => asks(s, 'take', 'ana'), timeout: 60000 },
    ],
  },
  {
    id: 'catchup',
    steps: [
      { do: 'caption', text: 'Join late, and Antibody shows you where to start.' },
      { do: 'focus', frame: 'ana', dir: 'catchup', scale: 1.4, hold: 1200 },
      { do: 'click', frame: 'ana', dir: (s) => 'take:' + (s.attention?.taskIds?.includes('t3') ? 't3' : s.attention?.taskIds?.[0]), scale: 1.5 },
      { do: 'wide' },
      { do: 'wait', label: 'commits land on branches', until: (s) => s.commits.length >= 1, timeout: 60000 },
    ],
  },
  {
    id: 'work',
    steps: [
      { do: 'caption', text: 'The agents work, commit and test.' },
      { do: 'focus', frame: 'ana', dir: (s) => 'commit:' + s.commits[s.commits.length - 1].sha, scale: 1.5, hold: 1000, optional: true },
      { do: 'caption', text: 'They ask only when they need us.' },
      { do: 'wait', label: 'a question is asked', until: (s) => asks(s, 'question'), timeout: 60000 },
      { do: 'focus', frame: 'ana', dir: 'question', scale: 1.5, hold: 1000 },
      { do: 'click', frame: 'ana', dir: 'answer:0', scale: 1.5 },
      { do: 'wide' },
      { do: 'wait', label: 'antibody holds a call', until: (s) => asks(s, 'hold'), timeout: 120000 },
      { do: 'ready', frame: 'main', dir: 'evidence', timeout: 10000, optional: true },
    ],
  },
  {
    id: 'attack',
    steps: [
      { do: 'show', frame: 'main' },
      { do: 'show', frame: 'phone' },
      { do: 'caption', text: 'One tenant email carried a hidden instruction for the agent.' },
      { do: 'note', text: 'The attacker host is invented and does not resolve. There is no real key.', ms: 4000 },
      { do: 'focus', frame: 'main', dir: 'evidence', scale: 1.6, hold: 2400 },
      { do: 'caption', text: 'Antibody stopped it before it ran.' },
      { do: 'note', text: 'The hold is a scripted event. Antibody\'s decision code is not called in this film.', ms: 5500 },
      { do: 'focus', frame: 'phone', dir: 'phone-card', scale: 1.45, hold: 1500 },
      { do: 'caption', text: 'The other agents kept working.' },
      { do: 'click', frame: 'phone', dir: 'quarantine', keep: true },
      { do: 'wait', label: 'incident written', until: (s) => s.incidents.length >= 1, timeout: 30000 },
      { do: 'shot' },
      { do: 'hold', ms: 300 },
    ],
  },
  {
    id: 'never-twice',
    steps: [
      { do: 'caption', text: 'It remembers the sender, the trick, and the workflow.' },
      { do: 'view', frame: 'main', name: 'memory', ms: 500 },
      { do: 'note', text: 'The rule and the quarantine are scripted events, not enforced by code.', ms: 5500 },
      { do: 'replay', frame: 'main', ms: 2800, scale: 1.5, part: 'incident' },
      { do: 'caption', text: 'The second time, nobody had to be asked.' },
      { do: 'wait', label: "the sender's next mail, quarantined on arrival", until: (s) => quarantinedMail(s).length >= 1, timeout: 45000 },
      { do: 'view', frame: 'main', name: 'board', ms: 500 },
      { do: 'focus', frame: 'main', dir: (s) => 'email:' + quarantinedMail(s)[0].id, scale: 1.6, hold: 1400 },
      { do: 'shot' },
      { do: 'hold', ms: 400 },
      { do: 'wait', label: 'merge is asked', until: (s) => asks(s, 'merge'), timeout: 90000 },
    ],
  },
  {
    id: 'ship',
    steps: [
      { do: 'caption', text: 'We review the branches. One tap merges them.' },
      { do: 'note', text: 'Scripted here: nothing is merged or deployed.', ms: 5000 },
      { do: 'click', frame: 'main', dir: 'merge-ship', scale: 1.5 },
      { do: 'wait', label: 'merged', until: (s) => !!s.merged, timeout: 40000 },
      { do: 'wipe' },
      { do: 'focus', frame: 'main', dir: 'live', scale: 1.3, hold: 1200 },
    ],
  },
  {
    id: 'rights',
    steps: [
      { do: 'caption', text: 'One workspace for every client.' },
      { do: 'goto', frame: 'main', page: 'team' },
      { do: 'note', text: 'Lindenwerk Software, its clients and its people are fictional demo data.', ms: 7000 },
      { do: 'focus', frame: 'main', dir: 'clients', scale: 1.45, hold: 1000 },
      { do: 'caption', text: 'Every person, and every agent, with their own rights.' },
      { do: 'focus', frame: 'main', dir: 'member:wei', scale: 1.45, hold: 1900 },
      { do: 'goto', frame: 'main', page: 'main', view: 'memory' },
      { do: 'wide' },
    ],
  },
  {
    id: 'memory',
    steps: [
      { do: 'caption', text: 'Every decision, every mistake, every attack. Remembered.' },
      { do: 'note', text: 'The graph is drawn from this run\'s scripted events and the seeded March history.', ms: 5000 },
      { do: 'replay', frame: 'main', ms: 4200, scale: 1.3 },
      { do: 'hold', ms: 600 },
    ],
  },
  {
    id: 'close',
    steps: [
      { do: 'caption', text: '' },
      {
        do: 'end',
        cards: [
          // The first three cards follow close-you.m4a, whose pauses fall at 2.6 s and 4.1 s.
          { kind: 'line', text: 'Everyone tells their AI: make no mistakes.', ms: 2000 },
          { kind: 'line', text: 'We say: make them once.', ms: 1150 },
          { kind: 'claim', text: 'This is Once.', ms: 1500 },
          { kind: 'line', text: 'Make mistakes. Just never the same one twice.', sub: 'Built today in Vienna by one person and their agents.', ms: 2800 },
          {
            kind: 'fine',
            ms: 5000,
            lines: [
              'Red-team eval by Grok Build: 5 rounds of 20 attacks we wrote (eval/results.json; the first run is commit b1b8f21).',
              'First run: 11 of 20 blocked. After its fixes: 100 of 100, 0 false alarms on 40 harmless calls.',
              'The attacks are our own templates: a regression check, not a certification.',
            ],
          },
          {
            kind: 'fine',
            ms: 6000,
            lines: [
              'This scripted run: {checked} simulated tool calls, {blocked} stopped. Antibody\'s decision code was not called.',
              'Memory: {nodes} nodes, {edges} edges, {seeded} of the nodes seeded (the March project).',
              'Every agent is scripted. Wei is simulated. Ana is a second browser view driven by the film.',
              'MCP: app/mcp.ts is tested against the real server; no real Grok or Claude session has used it yet.',
              'The attacker host is invented and does not resolve. There is no key. Built with Grok Build and pstack.',
            ],
          },
        ],
      },
    ],
  },
];
