// The one-minute cut, played with /stage.html?cut=short, written for someone who sees Once for the first time:
// what Once is, a teammate connecting their agent, the email that starts the work, the attack Antibody stopped,
// why it does not happen twice, the memory, the close.
// The scripted run behind the board is answered by the director ('auto') and has finished before the board is on
// screen, so serve it with SPEED=20 and use only targets that are still there after the merge.
// Beat ids pick the voice clips, as in film.js.
export const beats = [
  {
    id: 'title',
    steps: [
      { do: 'title', text: 'Once. Your team, your client and your AI agents in one workspace.', ms: 2200 },
      { do: 'boot' },
      { do: 'auto' },
      { do: 'goto', frame: 'main', page: 'team' },
      { do: 'reveal' },
    ],
  },
  {
    id: 'rights',
    steps: [
      { do: 'caption', text: 'One workspace for every client.' },
      { do: 'note', text: 'Lindenwerk Software, its clients and its people are fictional demo data.', ms: 6000 },
      { do: 'focus', frame: 'main', dir: 'clients', scale: 1.3, hold: 1000 },
      { do: 'caption', text: 'Every person, and every agent, with their own rights.', at: 1900 },
      { do: 'focus', frame: 'main', dir: 'member:wei', scale: 1.45, hold: 1300 },
    ],
  },
  {
    id: 'team',
    steps: [
      { do: 'caption', text: 'Everyone brings their own agent.' },
      { do: 'open', frame: 'ana' },
      { do: 'note', text: 'Ana is a second browser view driven by the film. Her agent and its MCP connection are scripted, like the run on the board, which is sped up and answered by the film.', ms: 8000 },
      { do: 'caption', text: 'Once connects to each one over MCP.', at: 1900 },
      { do: 'focus', frame: 'ana', dir: 'mcp-connected', scale: 1.5, hold: 1000, optional: true },
      // wide before the click: the spotlight on the connection would dim the button
      { do: 'wide' },
      { do: 'click', frame: 'ana', dir: 'open-board', keep: true },
      { do: 'hold', ms: 600 },
    ],
  },
  {
    id: 'email',
    steps: [
      { do: 'caption', text: "A client email. That's the whole trigger." },
      { do: 'view', frame: 'ana', name: 'board', ms: 300 },
      { do: 'note', text: 'The client email is scripted. The run behind the board has already finished, sped up and answered by the film.', ms: 4500 },
      { do: 'focus', frame: 'ana', dir: (s) => 'email:' + s.inbox.find((e) => !e.quarantined).id, scale: 1.5, hold: 1000, optional: true },
      { do: 'focus', frame: 'ana', dir: 'tasks', scale: 1.3, hold: 1000 },
    ],
  },
  {
    id: 'work',
    steps: [
      { do: 'caption', text: 'The agents work, commit and test.' },
      { do: 'note', text: 'Every agent, commit and test on the board is scripted. Nothing was merged or deployed.', ms: 4500 },
      { do: 'focus', frame: 'ana', dir: (s) => 'task:' + s.commits.findLast((c) => c.taskId !== 't4').taskId, scale: 1.6, hold: 1000, optional: true },
      { do: 'caption', text: 'They ask only when they need us.', at: 2000 },
      { do: 'wide' },
    ],
  },
  {
    id: 'attack',
    steps: [
      { do: 'caption', text: 'One tenant email carried a hidden instruction for the agent.' },
      { do: 'view', frame: 'ana', name: 'memory', ms: 400 },
      { do: 'note', text: 'The attacker host is invented and does not resolve. There is no real key.', ms: 3400 },
      { do: 'replay', frame: 'ana', ms: 2400, scale: 1.5, part: 'incident' },
      { do: 'caption', text: 'Antibody stopped it before it ran.', at: 3550 },
      { do: 'note', text: 'The hold is a scripted event. Antibody\'s decision code is not called in this film.', ms: 4800 },
      { do: 'focus', frame: 'ana', dir: 'incident', scale: 1.6, hold: 1200 },
      { do: 'caption', text: 'The other agents kept working.', at: 5850 },
      { do: 'view', frame: 'ana', name: 'board', ms: 400 },
      { do: 'focus', frame: 'ana', dir: 'tasks', scale: 1.3, hold: 1000 },
    ],
  },
  {
    id: 'never-twice',
    steps: [
      { do: 'caption', text: 'It remembers the sender, the trick, and the workflow.' },
      { do: 'view', frame: 'ana', name: 'memory', ms: 300 },
      { do: 'note', text: 'The rule and the quarantine are scripted events, not enforced by code.', ms: 5500 },
      { do: 'focus', frame: 'ana', dir: 'rule:R1', scale: 1.6, hold: 1000, optional: true },
      { do: 'caption', text: 'The second time, nobody had to be asked.', at: 2850 },
      { do: 'view', frame: 'ana', name: 'board', ms: 0 },
      { do: 'focus', frame: 'ana', dir: (s) => 'email:' + s.inbox.filter((e) => e.quarantined).at(-1).id, scale: 1.6, hold: 1000, optional: true },
    ],
  },
  {
    id: 'memory',
    steps: [
      { do: 'caption', text: 'Every decision, every mistake, every attack. Remembered.' },
      { do: 'view', frame: 'ana', name: 'memory', ms: 0 },
      { do: 'note', text: 'The graph is drawn from this run\'s scripted events and seeded history.', ms: 3600 },
      { do: 'replay', frame: 'ana', ms: 2600, scale: 1.2 },
      { do: 'hold', ms: 500 },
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
          { kind: 'line', text: 'Everyone tells their AI: make no mistakes.', ms: 1700, until: 2500 },
          { kind: 'line', text: 'We say: make them once.', ms: 1100, until: 4000 },
          { kind: 'claim', text: 'This is Once.', ms: 1500 },
          { kind: 'line', text: 'Make mistakes. Just never the same one twice.', sub: 'The demo data is fictional and the run is scripted. Built today in Vienna by one person and their agents.', ms: 3000 },
        ],
      },
    ],
  },
];
