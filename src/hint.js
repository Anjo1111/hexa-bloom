// Hint: tries every offered stack on every free field and scores the board after it.
// The same scoring drives the balance bots (simulateLevel) and the star targets.

function scoreMove(g, stack, cell) {
  const sim = cloneStacks(g.stacks);
  const blocks = cloneBlocks(g.blocks);
  const neighbors = g.board.neighbors;
  sim[cell] = stack.slice();
  const res = resolveBoard(sim, neighbors, cell, blocks);
  const need = g.goals ? g.goals.map((x) => ({ c: x.c, left: Math.max(0, x.n - g.clearedBy[x.c]) })) : null;
  let moved = 0;
  let useful = 0;
  let other = 0;
  let opens = 0;
  let hits = 0;
  for (const e of res.events) {
    if (e.type === 'move') moved += e.count;
    else if (e.type === 'open') opens++;
    else if (e.type === 'hit') hits++;
    else if (e.type === 'clear') {
      if (!need) {
        useful += e.count;
        continue;
      }
      const goal = need.find((x) => x.c === e.color);
      const take = goal ? Math.min(goal.left, e.count) : 0;
      if (goal) goal.left -= take;
      useful += take;
      other += e.count - take;
    }
  }
  let free = 0;
  let messy = 0;
  let near = 0;
  for (let i = 0; i < sim.length; i++) {
    const s = sim[i];
    if (!s.length) {
      if (!blocks || !blocks[i]) free++;
      continue;
    }
    messy += runCount(s) - 1;
    // Same colour one band below a neighbour's top is a merge waiting to happen.
    const run = topRun(s);
    if (run < s.length) {
      const below = s[s.length - run - 1];
      for (const n of neighbors[i]) if (n > i && topColor(sim[n]) === below) near++;
    }
  }
  return useful * 100 + other * 45 + moved * 6 + free * 12 - messy * 5 + near * 2 + opens * 35 + hits * 12;
}

function rankMoves(g) {
  const moves = [];
  const free = emptyCells(g.stacks, g.blocks);
  for (let slot = 0; slot < g.tray.length; slot++) {
    if (!g.tray[slot]) continue;
    for (const cell of free) moves.push({ slot, cell, score: scoreMove(g, g.tray[slot], cell) });
  }
  moves.sort((a, b) => b.score - a.score || a.slot - b.slot || a.cell - b.cell);
  return moves;
}

function bestMove(g) {
  return rankMoves(g)[0] || null;
}

// Balance bot. 'greedy' always takes the hint move; 'casual' takes it 60% of the
// time, the second best 25%, otherwise any legal move; 'random' places any stack
// on any free field. Bots never undo.
function simulateLevel(level, attempt, policy, maxMoves) {
  const g = newGame(level, attempt);
  const pick = makeRng(seedFor(level, 1000 + (attempt || 0)));
  const limit = maxMoves || 400;
  while (g.moves < limit) {
    const ranked = rankMoves(g);
    if (!ranked.length) return { won: false, moves: g.moves, cleared: g.cleared };
    let choice = ranked[0];
    if (policy === 'random') {
      choice = ranked[Math.floor(pick.next() * ranked.length)];
    } else if (policy === 'casual') {
      const r = pick.next();
      if (r < 0.6) choice = ranked[0];
      else if (r < 0.85) choice = ranked[Math.min(1, ranked.length - 1)];
      else choice = pick.pick(ranked);
    }
    applyMove(g, choice.slot, choice.cell);
    if (levelDone(g)) return { won: true, moves: g.moves, cleared: g.cleared };
    if (boardIsFull(g.stacks, g.blocks)) return { won: false, moves: g.moves, cleared: g.cleared };
  }
  return { won: false, moves: g.moves, cleared: g.cleared };
}

// Star targets for a game: how many placements the hint bot needs on the same deal.
function starTargets(level, attempt) {
  const r = simulateLevel(level, attempt, 'greedy');
  const base = r.won ? r.moves : Math.round(r.moves * 1.2) + 4;
  return { three: base + 2, two: Math.ceil(base * 1.35) + 2 };
}

function starsFor(moves, targets) {
  if (!targets) return 1;
  if (moves <= targets.three) return 3;
  if (moves <= targets.two) return 2;
  return 1;
}

function balanceReport(fromLevel, toLevel, runs) {
  const rows = [];
  for (let n = fromLevel; n <= toLevel; n++) {
    const row = { level: n, greedy: 0, casual: 0, random: 0, moves: 0 };
    for (let a = 0; a < runs; a++) {
      const gr = simulateLevel(n, a, 'greedy');
      const ca = simulateLevel(n, a, 'casual');
      const ra = simulateLevel(n, a, 'random');
      if (gr.won) row.greedy++;
      if (ca.won) row.casual++;
      if (ra.won) row.random++;
      row.moves += gr.moves;
    }
    row.greedy = Math.round((100 * row.greedy) / runs);
    row.casual = Math.round((100 * row.casual) / runs);
    row.random = Math.round((100 * row.random) / runs);
    row.moves = Math.round(row.moves / runs);
    const p = levelParams(n);
    row.shape = p.shape;
    row.colors = p.colors;
    row.goal = p.goals ? p.goals.join('+') : String(p.goal);
    row.ice = p.ice || 0;
    row.gifts = p.gifts || 0;
    rows.push(row);
  }
  return rows;
}
