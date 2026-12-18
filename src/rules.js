// Game rules. A stack is an array of colour numbers, bottom first, top last.
//
// After a stack is placed, neighbouring stacks with the same top colour join:
// the top tiles of that colour move onto one stack. If two or more neighbours match,
// they all pour into the stack in the middle. With one match, the tiles go to the
// single-colour ("pure") stack, else to the one with more tiles of that colour.
// When a stack ends with CLEAR_AT or more tiles of one colour, those tiles disappear.
// Every move and clear can uncover a new top colour, so the check repeats until
// nothing changes.

const CLEAR_AT = 10;

function topColor(stack) {
  return stack.length ? stack[stack.length - 1] : -1;
}

function topRun(stack) {
  const n = stack.length;
  if (!n) return 0;
  const c = stack[n - 1];
  let k = 1;
  while (k < n && stack[n - 1 - k] === c) k++;
  return k;
}

function isPure(stack) {
  return stack.length > 0 && topRun(stack) === stack.length;
}

function runCount(stack) {
  let runs = 0;
  for (let i = 0; i < stack.length; i++) if (i === 0 || stack[i] !== stack[i - 1]) runs++;
  return runs;
}

function cloneStacks(stacks) {
  return stacks.map((s) => s.slice());
}

function transferTop(stacks, from, to, count) {
  const src = stacks[from];
  const moved = src.splice(src.length - count, count);
  for (const c of moved) stacks[to].push(c);
}

// Resolves the board after a stack lands on `start`. Changes `stacks` in place.
// Returns the events in order (for animation) and the number of tiles cleared.
function resolveBoard(stacks, neighbors, start) {
  const events = [];
  let cleared = 0;
  const queue = [start];
  let guard = 0;
  while (queue.length && guard++ < 10000) {
    const x = queue.shift();
    const sx = stacks[x];
    if (!sx.length) continue;
    const color = topColor(sx);
    const matches = neighbors[x].filter((n) => topColor(stacks[n]) === color);

    if (!matches.length) {
      const run = topRun(sx);
      if (run >= CLEAR_AT) {
        sx.length -= run;
        events.push({ type: 'clear', cell: x, color, count: run });
        cleared += run;
        if (sx.length) queue.unshift(x);
      }
      continue;
    }

    // Two or more matching neighbours all pour into this stack. With exactly one,
    // tiles go to the single-colour stack, else to the bigger one, else here.
    let best = x;
    if (matches.length === 1) {
      const n = matches[0];
      const here = (isPure(sx) ? 1000 : 0) + topRun(sx) * 10 + 1;
      const there = (isPure(stacks[n]) ? 1000 : 0) + topRun(stacks[n]) * 10;
      if (there > here) best = n;
    }

    if (best === x) {
      for (const n of matches) {
        const k = topRun(stacks[n]);
        transferTop(stacks, n, x, k);
        events.push({ type: 'move', from: n, to: x, color, count: k });
      }
      queue.unshift(x);
      for (const n of matches) queue.push(n);
    } else {
      const k = topRun(sx);
      transferTop(stacks, x, best, k);
      events.push({ type: 'move', from: x, to: best, color, count: k });
      queue.unshift(best);
      queue.push(x);
    }
  }
  return { events, cleared };
}

function emptyCells(stacks) {
  const list = [];
  for (let i = 0; i < stacks.length; i++) if (!stacks[i].length) list.push(i);
  return list;
}

function boardIsFull(stacks) {
  for (const s of stacks) if (!s.length) return false;
  return true;
}
