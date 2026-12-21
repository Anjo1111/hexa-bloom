// Hex board geometry. Flat-top hexagons in axial coordinates (q, r).
// Board shapes are drawn as text masks: each row is a line, each character a column,
// 'x' is a cell ('i' frozen, 'g' present). Odd columns sit half a cell lower.

const SQRT3 = Math.sqrt(3);
const HEX_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

const SHAPES = {
  // v1 boards
  hex19: ['.xxx.', 'xxxxx', 'xxxxx', 'xxxxx', '..x..'],
  ring18: ['.xxx.', 'xxxxx', 'xx.xx', 'xxxxx', '..x..'],
  rect25: ['xxxxx', 'xxxxx', 'xxxxx', 'xxxxx', 'xxxxx'],
  tall24: ['.xxx.', 'xxxxx', 'xxxxx', 'xxxxx', 'xxxxx', '..x..'],
  // v2: smaller boards with shapes
  // the leading dots set which columns sit half a cell lower, so the board reads as a heart
  heart20: ['...x.x..', '..xx.xx.', '..xxxxx.', '..xxxxx.', '...xxx..', '....x...'],
  tree18: ['..x..', '.xxx.', 'xxxxx', '.xxx.', 'xxxxx', '..x..'],
  gem18: ['..x..', '.xxx.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'],
  hourglass17: ['xxxxx', '.xxx.', '..x..', '.xxx.', 'xxxxx'],
  arch16: ['xxxxx', 'xxxxx', 'xx.xx', 'x...x'],
  crown16: ['x.x.x', 'xxxxx', 'xxxxx', '.xxx.'],
};

// 'x' is a field, 'i' a frozen field, 'g' a field with a present on it.
function maskCells(mask) {
  const cells = [];
  mask.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      if (ch !== 'x' && ch !== 'i' && ch !== 'g') continue;
      cells.push({ q: col, r: row - (col - (col & 1)) / 2, mark: ch === 'i' ? 'ice' : ch === 'g' ? 'gift' : null });
    }
  });
  return cells;
}

function buildBoard(shapeName) {
  const cells = maskCells(SHAPES[shapeName] || SHAPES.hex19);
  const index = new Map(cells.map((c, i) => [c.q + ',' + c.r, i]));
  const neighbors = cells.map((c) => {
    const list = [];
    for (const [dq, dr] of HEX_DIRS) {
      const j = index.get((c.q + dq) + ',' + (c.r + dr));
      if (j !== undefined) list.push(j);
    }
    return list;
  });
  return { shape: shapeName, cells, neighbors, marks: cells.map((c) => c.mark) };
}

// Centre of a cell for hex radius 1; y is squashed by the camera tilt.
function hexUnitPos(cell, tilt) {
  return { x: 1.5 * cell.q, y: SQRT3 * (cell.r + cell.q / 2) * tilt };
}
