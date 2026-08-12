import { cellToWorld } from "./maze.js";

// A full radar in the corner of the screen showing the whole maze at once,
// plus live markers for the player and the monster.
//
// Design choices, on purpose:
//  - the entire map is drawn up front and stays fixed/scaled to fit the
//    canvas - no fog of war, no panning. You can see the whole layout and
//    exactly where Harry Harold is relative to you at all times.
//  - north-up: the maze itself never rotates, only the player's arrow spins
//    to show facing, so the map stays simple to read at a glance.
export class Minimap {
  constructor(canvas, maze, cellSize) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.maze = maze;
    this.cellSize = cellSize;

    // keep the canvas's internal resolution in sync with its CSS size so
    // lines stay crisp instead of blurry-scaled.
    const size = canvas.clientWidth || 180;
    canvas.width = size;
    canvas.height = size;

    // static scale/offset that fits the entire maze inside the canvas,
    // computed once since the maze's footprint never changes.
    const totalW = maze.cols * cellSize;
    const totalH = maze.rows * cellSize;
    const padding = 10;
    this.scale = Math.min(
      (canvas.width - padding * 2) / totalW,
      (canvas.height - padding * 2) / totalH,
    );
    this.offsetX = canvas.width / 2;
    this.offsetY = canvas.height / 2;
  }

  toCanvas(x, z) {
    return { x: this.offsetX + x * this.scale, y: this.offsetY + z * this.scale };
  }

  // forward = {x, z} unit vector for the direction the camera is facing
  // (y ignored - the map is flat). monsterPos is optional (Vector3-ish).
  update(playerPos, forward, pages, exitCell, exitPos, canExit, monsterPos) {
    const { maze, cellSize, ctx, canvas } = this;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // -- walls, the entire maze ---------------------------------------------
    ctx.strokeStyle = "rgba(216, 208, 200, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let row = 0; row < maze.rows; row++) {
      for (let col = 0; col < maze.cols; col++) {
        const cell = maze.cells[row][col];
        const center = cellToWorld(maze, col, row, cellSize);
        const half = cellSize / 2;

        const drawSeg = (x1, z1, x2, z2) => {
          const a = this.toCanvas(x1, z1);
          const b = this.toCanvas(x2, z2);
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
    }
    ctx.stroke();

    // -- pages ----------------------------------------------------------------
    for (const page of pages) {
      const p = this.toCanvas(page.position.x, page.position.z);
      ctx.fillStyle = "#d9c34a";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // -- exit -------------------------------------------------------------
    const ep = this.toCanvas(exitPos.x, exitPos.z);
    ctx.fillStyle = canExit ? "#7ec9c2" : "rgba(126, 201, 194, 0.55)";
    ctx.beginPath();
    ctx.arc(ep.x, ep.y, 4, 0, Math.PI * 2);
    ctx.fill();

    // -- monster, always visible ------------------------------------------
    if (monsterPos) {
      const mp = this.toCanvas(monsterPos.x, monsterPos.z);
      const pulse = 3.5 + Math.sin(performance.now() * 0.01) * 0.8;
      ctx.fillStyle = "#ff2626";
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // -- player arrow, rotated to match facing -----------------------------
    const pp = this.toCanvas(playerPos.x, playerPos.z);
    const angle = Math.atan2(forward.x, -forward.z);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(angle);
    ctx.fillStyle = "#eae4dc";
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
