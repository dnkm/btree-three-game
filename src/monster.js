import * as THREE from "three";
import { bfsPath, cellToWorld, worldToCell } from "./maze.js";

// A relentless, low-poly stalker. It always knows roughly where the player
// is (classic horror-game omniscience) but has to actually walk the maze
// to reach them, and occasionally pauses to "listen" for tension.
export class Monster {
  constructor(maze, cellSize, spawnCell) {
    this.maze = maze;
    this.cellSize = cellSize;
    this.speed = 2.5;

    this.group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x050505,
      roughness: 1,
      metalness: 0,
    });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.3, 4, 8), bodyMat);
    body.position.y = 1.05;
    this.group.add(body);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
    this.eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeL.position.set(-0.1, 1.65, 0.3);
    this.eyeR.position.set(0.1, 1.65, 0.3);
    this.group.add(this.eyeL, this.eyeR);

    this.eyeLight = new THREE.PointLight(0xff2222, 0, 3);
    this.eyeLight.position.set(0, 1.6, 0.2);
    this.group.add(this.eyeLight);

    const start = cellToWorld(maze, spawnCell.col, spawnCell.row, cellSize);
    this.group.position.set(start.x, 0, start.z);

    this.path = [];
    this.repathTimer = 0;
    this.pauseTimer = 0;
    this.bobT = Math.random() * 10;
    this.alive = true;
  }

  get position() {
    return this.group.position;
  }

  setSpeed(speed) {
    this.speed = speed;
  }

  update(delta, playerPos) {
    this.repathTimer -= delta;
    this.bobT += delta * 6;

    if (this.pauseTimer > 0) {
      this.pauseTimer -= delta;
      this.eyeLight.intensity = 0.6 + Math.sin(this.bobT * 2) * 0.3;
      return;
    }

    if (this.repathTimer <= 0) {
      this.repathTimer = 0.45 + Math.random() * 0.15;
      const myCell = worldToCell(this.maze, this.group.position, this.cellSize);
      const targetCell = worldToCell(this.maze, playerPos, this.cellSize);
      const cellPath = bfsPath(this.maze, myCell, targetCell);
      this.path = cellPath.map((c) => cellToWorld(this.maze, c.col, c.row, this.cellSize));

      // Occasionally "loses the scent" for a beat - gives the player breathing room.
      if (Math.random() < 0.06) {
        this.pauseTimer = 0.6 + Math.random() * 1.2;
      }
    }

    if (this.path.length > 0) {
      const target = this.path[0];
      const dx = target.x - this.group.position.x;
      const dz = target.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.15) {
        this.path.shift();
      } else {
        const step = Math.min(this.speed * delta, dist);
        this.group.position.x += (dx / dist) * step;
        this.group.position.z += (dz / dist) * step;
        this.group.rotation.y = Math.atan2(dx, dz);
      }
    }

    this.group.position.y = Math.abs(Math.sin(this.bobT)) * 0.06;
    this.eyeLight.intensity = 0.35 + Math.sin(this.bobT * 3) * 0.15;
  }

  distanceTo(playerPos) {
    return this.group.position.distanceTo(new THREE.Vector3(playerPos.x, 0, playerPos.z));
  }
}
