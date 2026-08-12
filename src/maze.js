import * as THREE from "three";

// ---- maze generation (recursive backtracker) ----------------------------

export function generateMaze(cols, rows) {
  const cells = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      row.push({ N: true, S: true, E: true, W: true, visited: false });
    }
    cells.push(row);
  }

  const stack = [];
  let current = { r: 0, c: 0 };
  cells[0][0].visited = true;
  stack.push(current);

  const DIRS = [
    { key: "N", dr: -1, dc: 0, opp: "S" },
    { key: "S", dr: 1, dc: 0, opp: "N" },
    { key: "E", dr: 0, dc: 1, opp: "W" },
    { key: "W", dr: 0, dc: -1, opp: "E" },
  ];

  while (stack.length) {
    current = stack[stack.length - 1];
    const { r, c } = current;

    const candidates = [];
    for (const dir of DIRS) {
      const nr = r + dir.dr;
      const nc = c + dir.dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !cells[nr][nc].visited) {
        candidates.push({ dir, nr, nc });
      }
    }

    if (candidates.length === 0) {
      stack.pop();
      continue;
    }

    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    cells[r][c][pick.dir.key] = false;
    cells[pick.nr][pick.nc][pick.dir.opp] = false;
    cells[pick.nr][pick.nc].visited = true;
    stack.push({ r: pick.nr, c: pick.nc });
  }

  return { cols, rows, cells };
}

export function cellToWorld(maze, col, row, cellSize) {
  const offsetX = ((maze.cols - 1) * cellSize) / 2;
  const offsetZ = ((maze.rows - 1) * cellSize) / 2;
  return new THREE.Vector3(col * cellSize - offsetX, 0, row * cellSize - offsetZ);
}

export function worldToCell(maze, position, cellSize) {
  const offsetX = ((maze.cols - 1) * cellSize) / 2;
  const offsetZ = ((maze.rows - 1) * cellSize) / 2;
  const col = Math.round((position.x + offsetX) / cellSize);
  const row = Math.round((position.z + offsetZ) / cellSize);
  return {
    col: THREE.MathUtils.clamp(col, 0, maze.cols - 1),
    row: THREE.MathUtils.clamp(row, 0, maze.rows - 1),
  };
}

export function neighbors(maze, col, row) {
  const cell = maze.cells[row][col];
  const result = [];
  if (!cell.N && row > 0) result.push({ col, row: row - 1 });
  if (!cell.S && row < maze.rows - 1) result.push({ col, row: row + 1 });
  if (!cell.E && col < maze.cols - 1) result.push({ col: col + 1, row });
  if (!cell.W && col > 0) result.push({ col: col - 1, row });
  return result;
}

// Breadth-first search; returns { distances, prev } from a start cell.
export function bfs(maze, start) {
  const distances = new Map();
  const prev = new Map();
  const key = (c, r) => `${c},${r}`;

  const queue = [start];
  distances.set(key(start.col, start.row), 0);

  while (queue.length) {
    const cur = queue.shift();
    const d = distances.get(key(cur.col, cur.row));
    for (const n of neighbors(maze, cur.col, cur.row)) {
      const k = key(n.col, n.row);
      if (!distances.has(k)) {
        distances.set(k, d + 1);
        prev.set(k, cur);
        queue.push(n);
      }
    }
  }

  return { distances, prev, key };
}

export function bfsPath(maze, start, goal) {
  const { prev, key } = bfs(maze, start);
  const path = [goal];
  let curKey = key(goal.col, goal.row);
  const startKey = key(start.col, start.row);

  if (!prev.has(curKey) && curKey !== startKey) return [goal];

  while (curKey !== startKey) {
    const p = prev.get(curKey);
    if (!p) break;
    path.push(p);
    curKey = key(p.col, p.row);
  }

  path.reverse();
  return path;
}

export function farthestCell(maze, start) {
  const { distances, key } = bfs(maze, start);
  let best = start;
  let bestDist = 0;
  for (let r = 0; r < maze.rows; r++) {
    for (let c = 0; c < maze.cols; c++) {
      const d = distances.get(key(c, r)) ?? 0;
      if (d > bestDist) {
        bestDist = d;
        best = { col: c, row: r };
      }
    }
  }
  return { cell: best, dist: bestDist };
}

export function deadEndCells(maze) {
  const ends = [];
  for (let r = 0; r < maze.rows; r++) {
    for (let c = 0; c < maze.cols; c++) {
      const cell = maze.cells[r][c];
      const openCount = [cell.N, cell.S, cell.E, cell.W].filter((w) => !w).length;
      if (openCount === 1) ends.push({ col: c, row: r });
    }
  }
  return ends;
}

// ---- 3d geometry ----------------------------------------------------------

// Walls are kept as individual meshes (rather than one merged mesh) so that
// any single wall segment can be blown out later - see breakWall() below.
// `wallMeshes[i]` and `wallBoxes[i]` always refer to the same wall segment.
export function buildMazeMeshes(maze, cellSize, { wallHeight = 3.2, wallThickness = 0.25 } = {}) {
  const wallBoxes = [];
  const wallMeshes = [];
  const group = new THREE.Group();

  const material = new THREE.MeshStandardMaterial({
    color: 0x14100e,
    roughness: 0.95,
    metalness: 0.05,
  });

  const half = cellSize / 2;

  // `owner`/`dir` record which cell+direction this wall segment represents
  // in `maze.cells`, so breakWall() can flip the logical maze open too -
  // that's what keeps the minimap and monster pathfinding in sync.
  function addWall(cx, cz, sx, sz, owner, dir) {
    const geo = new THREE.BoxGeometry(sx, wallHeight, sz);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, wallHeight / 2, cz);
    mesh.receiveShadow = true;
    mesh.userData.owner = owner;
    mesh.userData.dir = dir;
    group.add(mesh);
    wallMeshes.push(mesh);

    wallBoxes.push(
      new THREE.Box3(
        new THREE.Vector3(cx - sx / 2, 0, cz - sz / 2),
        new THREE.Vector3(cx + sx / 2, wallHeight, cz + sz / 2),
      ),
    );
  }

  for (let r = 0; r < maze.rows; r++) {
    for (let c = 0; c < maze.cols; c++) {
      const cell = maze.cells[r][c];
      const center = cellToWorld(maze, c, r, cellSize);
      const owner = { col: c, row: r };

      if (cell.N)
        addWall(center.x, center.z - half, cellSize + wallThickness, wallThickness, owner, "N");
      if (cell.W)
        addWall(center.x - half, center.z, wallThickness, cellSize + wallThickness, owner, "W");
      if (r === maze.rows - 1 && cell.S)
        addWall(center.x, center.z + half, cellSize + wallThickness, wallThickness, owner, "S");
      if (c === maze.cols - 1 && cell.E)
        addWall(center.x + half, center.z, wallThickness, cellSize + wallThickness, owner, "E");
    }
  }

  return { mesh: group, wallBoxes, wallMeshes };
}

const OPPOSITE_DIR = { N: "S", S: "N", E: "W", W: "E" };
const DIR_OFFSET = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };

// Removes one wall segment from the scene, the collision list, and the
// logical maze (`maze.cells`) itself, given a mesh from `wallMeshes` (e.g.
// one hit by a raycast). Clearing the logical wall too is what makes the
// minimap redraw without it and lets the monster's BFS pathfind through the
// new gap. Returns true if the wall was found and removed.
export function breakWall(maze, wallMeshes, wallBoxes, mesh) {
  const i = wallMeshes.indexOf(mesh);
  if (i === -1) return false;

  const { owner, dir } = mesh.userData;
  if (owner && dir) {
    maze.cells[owner.row][owner.col][dir] = false;

    // interior walls are shared with a neighboring cell - clear its mirror
    // flag too, or pathfinding would see the gap from only one side.
    const [dc, dr] = DIR_OFFSET[dir];
    const nc = owner.col + dc;
    const nr = owner.row + dr;
    if (nc >= 0 && nc < maze.cols && nr >= 0 && nr < maze.rows) {
      maze.cells[nr][nc][OPPOSITE_DIR[dir]] = false;
    }
  }

  mesh.geometry.dispose();
  mesh.parent?.remove(mesh);
  wallMeshes.splice(i, 1);
  wallBoxes.splice(i, 1);
  return true;
}

// Push `pos` (a Vector3, y ignored) out of any overlapping wall box.
export function resolveCollisions(pos, radius, wallBoxes) {
  for (let iter = 0; iter < 3; iter++) {
    for (const box of wallBoxes) {
      if (
        pos.x < box.min.x - radius ||
        pos.x > box.max.x + radius ||
        pos.z < box.min.z - radius ||
        pos.z > box.max.z + radius
      ) {
        continue;
      }

      const closestX = THREE.MathUtils.clamp(pos.x, box.min.x, box.max.x);
      const closestZ = THREE.MathUtils.clamp(pos.z, box.min.z, box.max.z);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const push = (radius - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }
}
