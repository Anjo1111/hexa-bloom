// Levels, the starting board and the stacks offered in the tray.
//
// Difficulty levers per level:
//   shape    board layout (see hex.js)
//   colors   number of colours in play (3 to 7)
//   goal     tiles to clear (any colour), or
//   goals    tiles to clear per colour, e.g. [20, 20]: the colours are drawn per game
//   min/max  tiles per offered stack
//   seg      weights for stacks with 1, 2 or 3 colour bands
//   help     chance that an offered stack's top colour matches a stack on the board
//            that still has a free field next to it (more help = easier)
//   prefill  stacks already on the board at the start
//   ice      frozen fields (open after one clear next to them)
//   gifts    presents on fields (open after two clears next to them, +1 undo)
//
// Twists arrive one at a time: frozen fields at level 6, colour goals at 9,
// presents at 15. Every tenth level is played on the heart board.

const TWIST_LEVEL = { ice: 6, goals: 9, gifts: 15 };

const LEVEL_TABLE = [
  /* 1 */ { shape: 'hex19', colors: 3, goal: 30, min: 2, max: 4, seg: [1, 0, 0], help: 0.85, prefill: 3 },
  /* 2 */ { shape: 'hex19', colors: 3, goal: 40, min: 2, max: 4, seg: [0.8, 0.2, 0], help: 0.45, prefill: 3 },
  /* 3 */ { shape: 'ring18', colors: 3, goal: 45, min: 2, max: 5, seg: [0.7, 0.3, 0], help: 0.35, prefill: 3 },
  /* 4 */ { shape: 'gem18', colors: 4, goal: 50, min: 2, max: 5, seg: [0.65, 0.33, 0.02], help: 0.28, prefill: 3 },
  /* 5 */ { shape: 'hex19', colors: 4, goal: 45, min: 2, max: 5, seg: [0.65, 0.33, 0.02], help: 0.32, prefill: 3 },
  /* 6 */ { shape: 'ring18', colors: 4, goal: 60, min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.2, prefill: 3, ice: 2 },
  /* 7 */ { shape: 'hourglass17', colors: 4, goal: 62, min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.15, prefill: 3, ice: 2 },
  /* 8 */ { shape: 'tree18', colors: 5, goal: 69, min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.23, prefill: 3, ice: 2 },
  /* 9 */ { shape: 'hex19', colors: 5, goals: [28, 28], min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.15, prefill: 3 },
  /* 10 */ { shape: 'heart20', colors: 5, goal: 69, min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.2, prefill: 2, ice: 2 },
  /* 11 */ { shape: 'gem18', colors: 5, goals: [38, 31], min: 2, max: 5, seg: [0.5, 0.4, 0.1], help: 0.1, prefill: 3 },
  /* 12 */ { shape: 'arch16', colors: 5, goal: 67, min: 2, max: 5, seg: [0.55, 0.38, 0.07], help: 0.25, prefill: 3, ice: 2 },
  /* 13 */ { shape: 'crown16', colors: 5, goals: [25, 20], min: 2, max: 5, seg: [0.55, 0.38, 0.07], help: 0.23, prefill: 3, ice: 2 },
  /* 14 */ { shape: 'hourglass17', colors: 5, goal: 67, min: 2, max: 6, seg: [0.55, 0.38, 0.07], help: 0.3, prefill: 3, ice: 2 },
  /* 15 */ { shape: 'hex19', colors: 5, goal: 75, min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.2, prefill: 3, gifts: 2 },
  /* 16 */ { shape: 'tree18', colors: 6, goals: [28, 28], min: 2, max: 6, seg: [0.55, 0.38, 0.07], help: 0.15, prefill: 3, ice: 2, gifts: 1 },
  /* 17 */ { shape: 'ring18', colors: 5, goal: 88, min: 2, max: 6, seg: [0.5, 0.4, 0.1], help: 0.25, prefill: 3, ice: 2, gifts: 1 },
  /* 18 */ { shape: 'gem18', colors: 6, goals: [31, 31], min: 2, max: 6, seg: [0.55, 0.38, 0.07], help: 0.3, prefill: 3, ice: 2 },
  /* 19 */ { shape: 'crown16', colors: 5, goal: 70, min: 2, max: 6, seg: [0.5, 0.4, 0.1], help: 0.25, prefill: 3, gifts: 2 },
  /* 20 */ { shape: 'heart20', colors: 6, goal: 67, min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.27, prefill: 2, ice: 2, gifts: 1 },
];

const LATE_SHAPES = ['gem18', 'arch16', 'tree18', 'hourglass17', 'crown16', 'ring18', 'hex19', 'tall24', 'gem18'];
const WIDE_SHAPES = ['hex19', 'tall24', 'rect25', 'hex19', 'tall24', 'rect25'];

function levelParams(n) {
  if (n <= LEVEL_TABLE.length) return Object.assign({ level: n, ice: 0, gifts: 0, goals: null }, LEVEL_TABLE[n - 1]);
  const k = n - LEVEL_TABLE.length; // 1, 2, 3, ...
  const tenth = n % 10 === 0;
  const breather = n % 5 === 0 && !tenth; // the heart levels are a treat, not a rest
  let colors = n <= 34 ? 6 : 7;
  if (breather) colors -= 1;
  if (tenth) colors = Math.min(colors, 6);
  // Seven colours need room: then only the roomier boards.
  const shapes = colors >= 7 ? WIDE_SHAPES : LATE_SHAPES;
  const shape = tenth ? 'heart20' : shapes[(k - 1) % shapes.length];
  const big = shape === 'tall24';
  const tight = shape === 'arch16' || shape === 'hourglass17' || shape === 'crown16' || shape === 'ring18';
  if (shape === 'hourglass17') colors = Math.min(colors, 5);
  const size = Math.round((Math.min(70 + Math.floor(k * 1.2), 95) + (big ? 15 : 0)) * (tight ? 0.85 : 1));
  const goalStyle = k % 2 === 0 ? (n >= 40 && k % 4 === 0 ? 3 : 2) : 0;
  let goals = null;
  if (goalStyle === 2) goals = [Math.round(size * 0.36), Math.round(size * 0.3)];
  if (goalStyle === 3) goals = [Math.round(size * 0.26), Math.round(size * 0.24), Math.round(size * 0.2)];
  return {
    level: n,
    shape,
    colors,
    goal: goals ? 0 : (breather ? Math.round(size * 0.8) : size),
    goals,
    min: 2,
    max: breather ? 5 : 6,
    seg: breather ? [0.6, 0.35, 0.05] : [0.5, 0.4, 0.1],
    help: breather ? 0.4 : tight ? 0.32 : Math.max(0.22, 0.28 - k * 0.002),
    prefill: tenth ? 2 : 3,
    // seven colours on the 19-field board are hard enough without many frozen fields
    ice: big ? 4 : tight ? k % 2 : Math.min(2 + (k % 3), colors >= 7 && shape === 'hex19' ? 2 : 4),
    gifts: k % 3 === 0 ? 2 : 1,
  };
}

// Colours whose stacks still have a free field next to them, weighted by how many
// tiles of that colour sit on top.
function helpfulTops(g) {
  const weight = new Map();
  const { stacks, blocks } = g;
  const neighbors = g.board.neighbors;
  for (let i = 0; i < stacks.length; i++) {
    const s = stacks[i];
    if (!s.length) continue;
    if (!neighbors[i].some((n) => isFree(stacks, blocks, n))) continue;
    const c = topColor(s);
    weight.set(c, (weight.get(c) || 0) + topRun(s));
  }
  return Array.from(weight, ([color, w]) => ({ color, w }));
}

function makeStack(colorsTopFirst, parts) {
  const stack = [];
  for (let i = colorsTopFirst.length - 1; i >= 0; i--) {
    for (let k = 0; k < parts[i]; k++) stack.push(colorsTopFirst[i]);
  }
  return stack;
}

// A random colour, a little more often one the player still has to clear.
function pickColor(rng, p, g) {
  const open = g.goals ? g.goals.filter((x) => g.clearedBy[x.c] < x.n) : [];
  if (open.length && rng.next() < 0.35) return rng.pick(open).c;
  return rng.int(0, p.colors - 1);
}

function genStack(rng, p, g) {
  const free = emptyCells(g.stacks, g.blocks).length;
  const crowded = free <= 3;
  const segWeights = crowded ? [1, 0.25, 0] : p.seg;
  const size = rng.int(p.min, p.max);
  const bands = Math.min(size, 1 + rng.weighted(segWeights));
  const help = Math.min(0.95, p.help + (crowded ? 0.25 : free <= 5 ? 0.1 : 0));

  const tops = helpfulTops(g);
  let top;
  if (tops.length && rng.next() < help) top = tops[rng.weighted(tops.map((x) => x.w))].color;
  else top = pickColor(rng, p, g);

  const colors = [top];
  while (colors.length < bands) {
    let c;
    do { c = pickColor(rng, p, g); } while (c === colors[colors.length - 1]);
    colors.push(c);
  }
  const parts = new Array(bands).fill(1);
  for (let i = bands; i < size; i++) parts[rng.int(0, bands - 1)]++;
  return makeStack(colors, parts);
}

function dealTray(rng, p, g) {
  const tray = [];
  for (let i = 0; i < 3; i++) tray.push(genStack(rng, p, g));
  return tray;
}

// Frozen fields and presents go on random fields, preferably not next to each other.
function placeBlocks(rng, g, kind, count) {
  const neighbors = g.board.neighbors;
  let tries = 0;
  let placed = 0;
  while (placed < count && tries++ < 300) {
    const i = rng.int(0, g.stacks.length - 1);
    if (g.blocks[i] || g.stacks[i].length) continue;
    if (tries < 200 && neighbors[i].some((n) => g.blocks[n])) continue;
    g.blocks[i] = { kind, hp: kind === 'gift' ? 2 : 1 };
    placed++;
  }
}

function prefillBoard(rng, p, g) {
  const { stacks } = g;
  const neighbors = g.board.neighbors;
  let placed = 0;
  let tries = 0;
  while (placed < p.prefill && tries++ < 200) {
    const free = emptyCells(stacks, g.blocks);
    if (free.length <= 5) break;
    const cell = rng.pick(free);
    const size = rng.int(2, 4);
    const bands = p.level >= 4 && rng.next() < 0.35 ? 2 : 1;
    const colors = [rng.int(0, p.colors - 1)];
    if (bands === 2) {
      let c;
      do { c = rng.int(0, p.colors - 1); } while (c === colors[0]);
      colors.push(c);
    }
    // No ready-made matches at the start.
    if (neighbors[cell].some((n) => topColor(stacks[n]) === colors[0])) continue;
    const parts = bands === 2 ? [Math.max(1, size - 1), 1] : [size];
    stacks[cell] = makeStack(colors, parts);
    placed++;
  }
}

// Level 1 is scripted so the first move always shows a merge.
const LEVEL1_START = {
  stacks: { 8: [0, 0, 0, 0], 12: [1, 1, 1], 1: [2, 2, 2] },
  tray: [[0, 0, 0], [1, 1], [2, 2]],
};

const UNDOS_PER_LEVEL = 3;
const HINTS_PER_LEVEL = 3;

function newGame(level, attempt) {
  const p = levelParams(level);
  const board = buildBoard(p.shape);
  const rng = makeRng(seedFor(level, attempt));
  const g = {
    level,
    attempt: attempt || 0,
    params: p,
    board,
    stacks: board.cells.map(() => []),
    blocks: board.marks.map((m) => (m ? { kind: m, hp: m === 'gift' ? 2 : 1 } : null)),
    tray: [],
    cleared: 0,
    clearedBy: [0, 0, 0, 0, 0, 0, 0],
    goals: null,
    moves: 0,
    undos: UNDOS_PER_LEVEL,
    hints: HINTS_PER_LEVEL,
    rng,
  };
  if (p.goals) {
    const pool = Array.from({ length: p.colors }, (_, i) => i);
    g.goals = p.goals.map((n) => {
      const c = pool.splice(rng.int(0, pool.length - 1), 1)[0];
      return { c, n };
    });
  }
  if (level === 1 && !attempt) {
    for (const [cell, s] of Object.entries(LEVEL1_START.stacks)) g.stacks[Number(cell)] = s.slice();
    g.tray = LEVEL1_START.tray.map((s) => s.slice());
    return g;
  }
  placeBlocks(rng, g, 'ice', p.ice || 0);
  placeBlocks(rng, g, 'gift', p.gifts || 0);
  prefillBoard(rng, p, g);
  g.tray = dealTray(rng, p, g);
  return g;
}

function levelDone(g) {
  if (g.goals) return g.goals.every((x) => g.clearedBy[x.c] >= x.n);
  return g.cleared >= g.params.goal;
}

// 0..1 for the progress bar, from the given cleared counts.
function levelProgress(g, clearedBy, cleared) {
  if (g.goals) {
    let have = 0;
    let need = 0;
    for (const x of g.goals) {
      have += Math.min(x.n, clearedBy[x.c]);
      need += x.n;
    }
    return have / need;
  }
  return Math.min(1, cleared / g.params.goal);
}

// Plays one stack from the tray. Shared by the real game, the hint and the bots.
function applyMove(g, slot, cell) {
  const stack = g.tray[slot];
  g.tray[slot] = null;
  g.stacks[cell] = stack.slice();
  const res = resolveBoard(g.stacks, g.board.neighbors, cell, g.blocks);
  g.cleared += res.cleared;
  g.moves++;
  let gifts = 0;
  for (const e of res.events) {
    if (e.type === 'clear') g.clearedBy[e.color] += e.count;
    else if (e.type === 'open' && e.kind === 'gift') gifts++;
  }
  g.undos += gifts;
  let dealt = false;
  if (g.tray.every((s) => !s)) {
    g.tray = dealTray(g.rng, g.params, g);
    dealt = true;
  }
  return { stack, events: res.events, cleared: res.cleared, dealt, gifts };
}
