// Hint: tries every offered stack on every free cell and scores the board after it.
// The same scoring drives the balance bot (simulateLevel).

function scoreBoardAfter(stacks, neighbors, stack, cell) {
  const sim = cloneStacks(stacks);
  sim[cell] = stack.slice();
  const res = resolveBoard(sim, neighbors, cell);
  let moved = 0;
  for (const e of res.events) if (e.type === 'move') moved += e.count;
  let free = 0;
  let messy = 0;
  let near = 0;
  for (let i = 0; i < sim.length; i++) {
    const s = sim[i];
    if (!s.length) { free++; continue; }
    messy += runCount(s) - 1;
    // Same colour one band below a neighbour's top is a merge waiting to happen.
    for (const n of neighbors[i]) {
      const o = sim[n];
      if (o.length && n > i && topRun(s) < s.length && s[s.length - topRun(s) - 1] === topColor(o)) near++;
    }
  }
  return res.cleared * 100 + moved * 6 + free * 12 - messy * 5 + near * 2;
}

function rankMoves(stacks, neighbors, tray) {
  const moves = [];
  const free = emptyCells(stacks);
  for (let slot = 0; slot < tray.length; slot++) {
    if (!tray[slot]) continue;
    for (const cell of free) {
      moves.push({ slot, cell, score: scoreBoardAfter(stacks, neighbors, tray[slot], cell) });
    }
  }
  moves.sort((a, b) => b.score - a.score || a.slot - b.slot || a.cell - b.cell);
  return moves;
}

function bestMove(stacks, neighbors, tray) {
  return rankMoves(stacks, neighbors, tray)[0] || null;
}

// Balance bot. policy 'greedy' always takes the best move; 'casual' takes the best
// move 60% of the time, the second best 25%, otherwise a random legal move;
// 'random' places any stack on any free cell.
function simulateLevel(level, attempt, policy, maxMoves) {
  const g = newGame(level, attempt);
  const pick = makeRng(seedFor(level, 1000 + (attempt || 0)));
  const limit = maxMoves || 600;
  let moves = 0;
  while (moves < limit) {
    const ranked = rankMoves(g.stacks, g.board.neighbors, g.tray);
    if (!ranked.length) return { won: false, moves, cleared: g.cleared };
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
    moves++;
    if (g.cleared >= g.params.goal) return { won: true, moves, cleared: g.cleared };
    if (boardIsFull(g.stacks)) return { won: false, moves, cleared: g.cleared };
  }
  return { won: false, moves, cleared: g.cleared };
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
      row.moves += ca.moves;
    }
    row.greedy = Math.round((100 * row.greedy) / runs);
    row.casual = Math.round((100 * row.casual) / runs);
    row.random = Math.round((100 * row.random) / runs);
    row.moves = Math.round(row.moves / runs);
    const p = levelParams(n);
    row.shape = p.shape;
    row.colors = p.colors;
    row.goal = p.goal;
    rows.push(row);
  }
  return rows;
}
