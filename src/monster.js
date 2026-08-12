import * as THREE from "three";
import { bfsPath, cellToWorld, worldToCell } from "./maze.js";

// distance inside which the monster is considered "attacking" and lights up
// as a warning, rather than lurking almost invisibly in the dark.
const ATTACK_GLOW_DISTANCE = 4;

// how often the monster's route is fully recomputed. Small and fixed (no
// randomness, no "losing the scent") - this exists purely to keep BFS +
// path-smoothing cheap, not to slow the monster down. The player's exact
// position is still the target every single time.
const REPATH_INTERVAL = 0.1;

// "Harry Harold" - a relentless, shaggy, matted stalker. It always knows
// exactly where the player is (classic horror-game omniscience) and paths
// to them by the true shortest route through the maze, corner-cutting with
// line-of-sight smoothing so it moves like something that actually knows
// the building, not a robot crawling a grid.
export class Monster {
  constructor(maze, cellSize, spawnCell, wallBoxes = null) {
    this.maze = maze;
    this.cellSize = cellSize;
    this.wallBoxes = wallBoxes;
    this.speed = 2.5;
    this.stunTimer = 0;

    this.group = new THREE.Group();

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x241a12,
      roughness: 1,
      metalness: 0,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });

    // hunched, slightly asymmetric frame rather than a straight capsule -
    // reads as a stooped, shambling body instead of a mannequin.
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 1.15, 4, 8), this.bodyMat);
    this.body.scale.set(1.05, 1, 0.85);
    this.body.position.y = 1.0;
    this.body.rotation.x = 0.18;
    this.group.add(this.body);

    // shaggy matted fur/hair all over the body - the whole point of "Harry".
    this.hairCount = 160;
    const hairGeo = new THREE.ConeGeometry(0.013, 1, 5);
    hairGeo.translate(0, 0.5, 0); // base at local origin, tip at +Y
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x140d08,
      roughness: 1,
      metalness: 0,
    });
    this.hair = new THREE.InstancedMesh(hairGeo, hairMat, this.hairCount);
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.hairCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const y = 0.15 + Math.random() * 1.75;
      const t = THREE.MathUtils.clamp((y - 1.0) / 0.75, -1, 1);
      const radius = 0.4 * Math.sqrt(Math.max(0.05, 1 - t * t));
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius * 0.9;
      dummy.position.set(x, y, z);
      // droop downward and outward for a matted, unkempt look.
      const outward = new THREE.Vector3(x, -0.35 - Math.random() * 0.3, z).normalize();
      dummy.quaternion.setFromUnitVectors(up, outward);
      const length = 0.12 + Math.random() * 0.26;
      dummy.scale.set(1, length, 1);
      dummy.updateMatrix();
      this.hair.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(this.hair);

    // an extra ragged mop on top of the head/shoulders.
    const maneCount = 40;
    const maneGeo = new THREE.ConeGeometry(0.02, 1, 5);
    maneGeo.translate(0, 0.5, 0);
    this.mane = new THREE.InstancedMesh(maneGeo, hairMat, maneCount);
    for (let i = 0; i < maneCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const radius = Math.random() * 0.16;
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius * 0.9;
      dummy.position.set(x, 1.78, z);
      const outward = new THREE.Vector3(x * 1.5, 1 - Math.random() * 0.5, z * 1.5).normalize();
      dummy.quaternion.setFromUnitVectors(up, outward);
      const length = 0.22 + Math.random() * 0.3;
      dummy.scale.set(1, length, 1);
      dummy.updateMatrix();
      this.mane.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(this.mane);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
    this.eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    this.eyeL.position.set(-0.1, 1.58, 0.27);
    this.eyeR.position.set(0.1, 1.58, 0.27);
    this.group.add(this.eyeL, this.eyeR);

    this.eyeLight = new THREE.PointLight(0xff2222, 0, 3);
    this.eyeLight.position.set(0, 1.55, 0.2);
    this.group.add(this.eyeLight);

    const start = cellToWorld(maze, spawnCell.col, spawnCell.row, cellSize);
    this.group.position.set(start.x, 0, start.z);

    this.path = [];
    this.waypoints = [];
    this.repathTimer = 0;
    this.bobT = Math.random() * 10;
    this.alive = true;
  }

  get position() {
    return this.group.position;
  }

  setSpeed(speed) {
    this.speed = speed;
  }

  setWallBoxes(wallBoxes) {
    this.wallBoxes = wallBoxes;
  }

  // A gunshot to the body knocks it senseless for a moment - stops it
  // moving/pathing and lights it up bright white so the stun reads clearly.
  stun(duration = 1.4) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.path = [];
  }

  get stunned() {
    return this.stunTimer > 0;
  }

  // Sampled straight-line check between two world points against the live
  // wall boxes - lets the path planner cut corners instead of visiting
  // every cell center, which is what makes the chase look intelligent
  // rather than grid-locked.
  hasLineOfSight(a, b) {
    const boxes = this.wallBoxes;
    if (!boxes || boxes.length === 0) return true;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.001) return true;
    const steps = Math.max(2, Math.ceil(dist / (this.cellSize * 0.15)));
    const radius = 0.32;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + dx * t;
      const z = a.z + dz * t;
      for (const box of boxes) {
        if (
          x > box.min.x - radius &&
          x < box.max.x + radius &&
          z > box.min.z - radius &&
          z < box.max.z + radius
        ) {
          return false;
        }
      }
    }
    return true;
  }

  // Greedy line-of-sight smoothing: from the current point, jump straight
  // to the farthest waypoint still reachable in a clear line, skip everything
  // in between, repeat. Bounded to a short lookahead so it stays cheap even
  // recomputed every frame.
  smoothPath(from, waypoints) {
    if (waypoints.length === 0) return waypoints;
    const LOOKAHEAD = 8;
    const result = [];
    let current = from;
    let i = 0;
    while (i < waypoints.length) {
      let j = Math.min(waypoints.length - 1, i + LOOKAHEAD);
      while (j > i && !this.hasLineOfSight(current, waypoints[j])) j--;
      result.push(waypoints[j]);
      current = waypoints[j];
      i = j + 1;
    }
    return result;
  }

  update(delta, playerPos) {
    this.bobT += delta * 6;

    if (this.stunTimer > 0) {
      this.stunTimer -= delta;
      // fast white strobe so a stunned monster is unmissable.
      const strobe = Math.sin(this.bobT * 24) > 0 ? 1.4 : 0.5;
      this.bodyMat.emissive.setHex(0xffffff);
      this.bodyMat.emissiveIntensity = strobe;
      this.eyeLight.intensity = 1.2 + Math.sin(this.bobT * 20) * 0.4;
      // force a fresh path the instant the stun wears off.
      this.repathTimer = 0;
      return;
    }

    this.repathTimer -= delta;
    if (this.repathTimer <= 0) {
      this.repathTimer = REPATH_INTERVAL;

      const myCell = worldToCell(this.maze, this.group.position, this.cellSize);
      const targetCell = worldToCell(this.maze, playerPos, this.cellSize);
      const cellPath = bfsPath(this.maze, myCell, targetCell);
      const waypoints = cellPath
        .slice(1)
        .map((c) => cellToWorld(this.maze, c.col, c.row, this.cellSize));
      // home in on the player's exact position, not just their cell's
      // center, so the last stretch of the chase is precise.
      waypoints.push(new THREE.Vector3(playerPos.x, 0, playerPos.z));
      this.path = this.smoothPath(this.group.position, waypoints);
    }

    if (this.path.length > 0) {
      const target = this.path[0];
      const dx = target.x - this.group.position.x;
      const dz = target.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.1) {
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
    this.updateGlow(playerPos);
  }

  // Lights the body up red the closer it gets to the player, so a monster
  // that's about to catch you is impossible to miss - it's normally almost
  // invisible in the dark by design, but not while it's closing in for the kill.
  updateGlow(playerPos) {
    const dist = this.distanceTo(playerPos);
    if (dist < ATTACK_GLOW_DISTANCE) {
      const t = 1 - dist / ATTACK_GLOW_DISTANCE;
      this.bodyMat.emissive.setHex(0xff1414);
      this.bodyMat.emissiveIntensity = 0.3 + t * 1.3 + Math.sin(this.bobT * 8) * 0.15;
    } else {
      this.bodyMat.emissiveIntensity = 0;
    }
  }

  distanceTo(playerPos) {
    return this.group.position.distanceTo(new THREE.Vector3(playerPos.x, 0, playerPos.z));
  }
}
