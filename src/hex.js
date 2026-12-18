// Hex board geometry. Flat-top hexagons in axial coordinates (q, r).
// Board shapes are drawn as text masks: each row is a line, each character a column,
// 'x' is a cell. Odd columns sit half a cell lower than even ones.

const SQRT3 = Math.sqrt(3);
const HEX_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

const SHAPES = {
  hex19: [
    '.xxx.',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    '..x..',
  ],
  ring18: [
    '.xxx.',
    'xxxxx',
    'xx.xx',
    'xxxxx',
    '..x..',
  ],
  rect25: [
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
  ],
  holes23: [
    'xxxxx',
    'xxxxx',
    'x.x.x',
    'xxxxx',
    'xxxxx',
  ],
  rect30: [
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
  ],
  holes28: [
    'xxxxx',
    'xxxxx',
    'x.x.x',
    'xxxxx',
    'xxxxx',
    'xxxxx',
  ],
  tall24: [
    '.xxx.',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    '..x..',
  ],
  tall29: [
    '.xxx.',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    'xxxxx',
    '..x..',
  ],
};

function maskCells(mask) {
  const cells = [];
  mask.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      if (line[col] !== 'x') continue;
      cells.push({ q: col, r: row - (col - (col & 1)) / 2 });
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
  return { shape: shapeName, cells, neighbors };
}

// Centre of a cell for hex radius 1; y is squashed by the camera tilt.
function hexUnitPos(cell, tilt) {
  return { x: 1.5 * cell.q, y: SQRT3 * (cell.r + cell.q / 2) * tilt };
}
