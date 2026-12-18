// Levels, the starting board and the stacks offered in the tray.
//
// Difficulty levers per level:
//   shape    board layout (see hex.js)
//   colors   number of colours in play (3 to 7)
//   goal     tiles to clear to finish the level
//   min/max  tiles per offered stack
//   seg      weights for stacks with 1, 2 or 3 colour bands
//   help     chance that an offered stack's top colour matches a stack on the board
//            that still has a free cell next to it (more help = easier)
//   prefill  stacks already on the board at the start

const LEVEL_TABLE = [
  { shape: 'hex19', colors: 3, goal: 30, min: 2, max: 4, seg: [1, 0, 0], help: 0.85, prefill: 3 },
  { shape: 'hex19', colors: 3, goal: 40, min: 2, max: 4, seg: [0.85, 0.15, 0], help: 0.6, prefill: 3 },
  { shape: 'ring18', colors: 3, goal: 50, min: 2, max: 5, seg: [0.75, 0.25, 0], help: 0.5, prefill: 3 },
  { shape: 'tall24', colors: 4, goal: 50, min: 2, max: 5, seg: [0.7, 0.3, 0], help: 0.45, prefill: 4 },
  { shape: 'rect25', colors: 4, goal: 60, min: 2, max: 5, seg: [0.65, 0.33, 0.02], help: 0.4, prefill: 4 },
  { shape: 'holes23', colors: 4, goal: 60, min: 2, max: 5, seg: [0.6, 0.35, 0.05], help: 0.4, prefill: 4 },
  { shape: 'tall24', colors: 5, goal: 70, min: 2, max: 6, seg: [0.6, 0.35, 0.05], help: 0.4, prefill: 4 },
  { shape: 'rect25', colors: 5, goal: 70, min: 2, max: 6, seg: [0.55, 0.38, 0.07], help: 0.35, prefill: 5 },
  { shape: 'holes23', colors: 5, goal: 80, min: 2, max: 6, seg: [0.55, 0.38, 0.07], help: 0.35, prefill: 5 },
  { shape: 'tall29', colors: 5, goal: 90, min: 3, max: 6, seg: [0.55, 0.38, 0.07], help: 0.35, prefill: 5 },
];

const LATE_SHAPES = ['rect25', 'holes23', 'tall24', 'tall29', 'holes28', 'rect25', 'holes23', 'rect30'];

function levelParams(n) {
  if (n <= LEVEL_TABLE.length) return Object.assign({ level: n }, LEVEL_TABLE[n - 1]);
  const k = n - LEVEL_TABLE.length; // 1, 2, 3, ...
  const colors = n <= 15 ? 5 : n <= 35 ? 6 : 7;
  // Every fifth level is a breather, the one before it a little harder.
  const wave = [0, 5, 10, 15, -20][(k - 1) % 5];
  const goal = Math.min(80 + Math.floor(k * 2), 130) + wave;
  return {
    level: n,
    shape: LATE_SHAPES[(k - 1) % LATE_SHAPES.length],
    colors,
    goal,
    min: 2,
    max: 6,
    seg: [0.5, 0.4, 0.1],
    help: Math.max(0.25, 0.35 - k * 0.004),
    prefill: 5,
  };
}

// Colours whose stacks still have a free cell next to them, weighted by how many
// tiles of that colour sit on top.
function helpfulTops(stacks, neighbors) {
  const weight = new Map();
  for (let i = 0; i < stacks.length; i++) {
    const s = stacks[i];
    if (!s.length) continue;
    if (!neighbors[i].some((n) => !stacks[n].length)) continue;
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

function genStack(rng, p, stacks, neighbors) {
  const free = emptyCells(stacks).length;
  const crowded = free <= 3;
  const segWeights = crowded ? [1, 0.25, 0] : p.seg;
  const size = rng.int(p.min, p.max);
  const bands = Math.min(size, 1 + rng.weighted(segWeights));
  const help = Math.min(0.95, p.help + (crowded ? 0.25 : free <= 6 ? 0.1 : 0));

  const tops = helpfulTops(stacks, neighbors);
  let top;
  if (tops.length && rng.next() < help) top = tops[rng.weighted(tops.map((x) => x.w))].color;
  else top = rng.int(0, p.colors - 1);

  const colors = [top];
  while (colors.length < bands) {
    let c;
    do { c = rng.int(0, p.colors - 1); } while (c === colors[colors.length - 1]);
    colors.push(c);
  }
  const parts = new Array(bands).fill(1);
  for (let i = bands; i < size; i++) parts[rng.int(0, bands - 1)]++;
  return makeStack(colors, parts);
}

function dealTray(rng, p, stacks, neighbors) {
  const tray = [];
  for (let i = 0; i < 3; i++) tray.push(genStack(rng, p, stacks, neighbors));
  return tray;
}

function prefillBoard(rng, p, stacks, neighbors) {
  let placed = 0;
  let tries = 0;
  while (placed < p.prefill && tries++ < 200) {
    const free = emptyCells(stacks);
    if (free.length <= 4) break;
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

function newGame(level, attempt) {
  const p = levelParams(level);
  const board = buildBoard(p.shape);
  const rng = makeRng(seedFor(level, attempt));
  const stacks = board.cells.map(() => []);
  let tray;
  if (level === 1 && !attempt) {
    for (const [cell, s] of Object.entries(LEVEL1_START.stacks)) stacks[Number(cell)] = s.slice();
    tray = LEVEL1_START.tray.map((s) => s.slice());
  } else {
    prefillBoard(rng, p, stacks, board.neighbors);
    tray = dealTray(rng, p, stacks, board.neighbors);
  }
  return { level, attempt: attempt || 0, params: p, board, stacks, tray, cleared: 0, rng };
}

// Plays one stack from the tray. Shared by the real game, the hint and the balance bot.
function applyMove(g, slot, cell) {
  const stack = g.tray[slot];
  g.tray[slot] = null;
  g.stacks[cell] = stack.slice();
  const res = resolveBoard(g.stacks, g.board.neighbors, cell);
  g.cleared += res.cleared;
  let dealt = false;
  if (g.tray.every((s) => !s)) {
    g.tray = dealTray(g.rng, g.params, g.stacks, g.board.neighbors);
    dealt = true;
  }
  return { stack, events: res.events, cleared: res.cleared, dealt };
}
