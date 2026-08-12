import { cellToWorld, worldToCell } from "./maze.js";

// A small "you are here" radar in the corner of the screen.
//
// Design choices, on purpose:
//  - fog of war: only cells the player has actually walked near are drawn,
//    so the map is something you *earn* by exploring, not a free solution
//    to the maze.
//  - the monster is never drawn here. Showing it would turn a horror chase
//    into a numbers game - the map is for orientation, not tracking it.
//  - north-up and player-centered: the view pans to keep you in the middle,
//    but doesn't rotate, so it stays simple to read at a glance.
export class Minimap {
  constructor(canvas, maze, cellSize) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.maze = maze;
    this.cellSize = cellSize;

    this.discovered = new Set(); // "col,row" keys of revealed cells
    this.revealRadiusCells = 2.2; // how far around the player gets revealed
    this.viewRadiusWorld = 10; // world units shown from center to edge

    // keep the canvas's internal resolution in sync with its CSS size so
    // lines stay crisp instead of blurry-scaled.
    const size = canvas.clientWidth || 180;
    canvas.width = size;
    canvas.height = size;
  }

  key(col, row) {
    return `${col},${row}`;
  }

  reveal(col, row) {
    const R = this.revealRadiusCells;
    const Ri = Math.ceil(R);
    for (let dr = -Ri; dr <= Ri; dr++) {
      for (let dc = -Ri; dc <= Ri; dc++) {
        if (dr * dr + dc * dc > R * R) continue; // circular, not square
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || c >= this.maze.cols || r < 0 || r >= this.maze.rows) continue;
        this.discovered.add(this.key(c, r));
      }
    }
  }

  // forward = {x, z} unit vector for the direction the camera is facing
  // (y ignored - the map is flat).
  update(playerPos, forward, pages, exitCell, exitPos, canExit) {
    const { maze, cellSize, ctx, canvas } = this;

    const playerCell = worldToCell(maze, playerPos, cellSize);
    this.reveal(playerCell.col, playerCell.row);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const halfW = canvas.width / 2;
    const halfH = canvas.height / 2;
    const scale = halfW / this.viewRadiusWorld;

    const toCanvas = (x, z) => ({
      x: halfW + (x - playerPos.x) * scale,
      y: halfH + (z - playerPos.z) * scale,
    });

    // -- discovered walls ---------------------------------------------------
    ctx.strokeStyle = "rgba(216, 208, 200, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const k of this.discovered) {
      const [col, row] = k.split(",").map(Number);
      const cell = maze.cells[row][col];
      const center = cellToWorld(maze, col, row, cellSize);
      const half = cellSize / 2;

      const drawSeg = (x1, z1, x2, z2) => {
        const a = toCanvas(x1, z1);
        const b = toCanvas(x2, z2);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      };

      if (cell.N) drawSeg(center.x - half, center.z - half, center.x + half, center.z - half);
      if (cell.W) drawSeg(center.x - half, center.z - half, center.x - half, center.z + half);
      if (row === maze.rows - 1 && cell.S)
        drawSeg(center.x - half, center.z + half, center.x + half, center.z + half);
      if (col === maze.cols - 1 && cell.E)
        drawSeg(center.x + half, center.z - half, center.x + half, center.z + half);
    }
    ctx.stroke();

    // -- pages (only once you've discovered the cell they're in) -----------
    for (const page of pages) {
      const cell = worldToCell(maze, page.position, cellSize);
      if (!this.discovered.has(this.key(cell.col, cell.row))) continue;
      const p = toCanvas(page.position.x, page.position.z);
      ctx.fillStyle = "#d9c34a";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // -- exit (only once discovered) ----------------------------------------
    if (this.discovered.has(this.key(exitCell.col, exitCell.row))) {
      const p = toCanvas(exitPos.x, exitPos.z);
      ctx.fillStyle = canExit ? "#7ec9c2" : "rgba(126, 201, 194, 0.4)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // -- player arrow, fixed at center, rotated to match facing -----------
    const angle = Math.atan2(forward.x, -forward.z);
    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.rotate(angle);
    ctx.fillStyle = "#eae4dc";
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
