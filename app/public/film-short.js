// The short cut, played with /stage.html?cut=short. It opens on the team panel of the Lindenwerk demo
// workspace (demo/workspace.json), shows a teammate connecting their agent, then the board and its memory.
// The scripted run behind the board is answered by the director ('auto'), so serve it with SPEED=20.
// Beat ids pick the voice clips, as in film.js.
export const beats = [
  {
    id: 'title',
    steps: [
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
      { do: 'note', text: 'Lindenwerk Software, its clients and its people are fictional demo data.', ms: 9000 },
      { do: 'focus', frame: 'main', dir: 'clients', scale: 1.3, hold: 1200 },
      { do: 'caption', text: 'Every person, and every agent, with their own rights.' },
      { do: 'focus', frame: 'main', dir: 'member:wei', scale: 1.45, hold: 1300 },
    ],
  },
  {
    id: 'never-twice',
    steps: [
      { do: 'caption', text: 'It remembers the sender, the trick, and the workflow.' },
      { do: 'note', text: 'Seeded demo history. The attack it records was a scripted event.', ms: 7000 },
      { do: 'click', frame: 'main', dir: 'client:gruber', scale: 1.3 },
      { do: 'caption', text: 'The second time, nobody had to be asked.' },
      { do: 'focus', frame: 'main', dir: 'client-detail', scale: 1.4, hold: 1200 },
    ],
  },
  {
    id: 'team',
    steps: [
      { do: 'caption', text: 'Everyone brings their own agent.' },
      { do: 'open', frame: 'ana' },
      { do: 'note', text: 'Ana is a second browser view driven by the film. Her agent and its MCP connection are scripted, like the run on the board, which is sped up and answered by the film.', ms: 14000 },
      { do: 'focus', frame: 'ana', dir: 'join-card', scale: 1.25, hold: 1400 },
      { do: 'caption', text: 'Once connects to each one over MCP.' },
      { do: 'click', frame: 'ana', dir: 'open-board', keep: true },
      { do: 'wide' },
      { do: 'hold', ms: 1600 },
    ],
  },
  {
    id: 'memory',
    steps: [
      { do: 'caption', text: 'Every decision, every mistake, every attack. Remembered.' },
      { do: 'view', frame: 'ana', name: 'memory', ms: 500 },
      { do: 'note', text: 'The graph is drawn from this run\'s scripted events and seeded history.', ms: 5000 },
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
          { kind: 'line', text: 'Everyone tells their AI: make no mistakes.', ms: 2000 },
          { kind: 'line', text: 'We say: make them once.', ms: 1150 },
          { kind: 'claim', text: 'This is Once.', ms: 1800 },
          { kind: 'line', text: 'Make mistakes. Just never the same one twice.', sub: 'The demo data is fictional. Built today in Vienna by one person and their agents.', ms: 2200 },
        ],
      },
    ],
  },
];
