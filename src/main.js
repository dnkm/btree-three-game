import * as THREE from "three";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import "./style.css";

import {
  generateMaze,
  buildMazeMeshes,
  breakWall,
  cellToWorld,
  worldToCell,
  resolveCollisions,
  bfs,
  farthestCell,
  deadEndCells,
  neighbors,
} from "./maze.js";
import { Monster } from "./monster.js";
import { HorrorAudio } from "./audio.js";
import { Minimap } from "./minimap.js";

// ---------------------------------------------------------------------------
// constants
// ---------------------------------------------------------------------------

const CELL_SIZE = 4;
const MAZE_COLS = 13;
const MAZE_ROWS = 13;
const EYE_HEIGHT = 1.65;
const PLAYER_RADIUS = 0.32;
const TOTAL_PAGES = 5;

const WALK_SPEED = 3.2;
const SPRINT_SPEED = 5.4;
const STAMINA_DRAIN = 28; // per second while sprinting
const STAMINA_REGEN = 16; // per second while not sprinting
const BATTERY_DRAIN = 1; // per second while on
const BATTERY_REGEN = 3; // per second while off
const CATCH_DISTANCE = 1.0;

const GUN_RANGE = 12;
const GUN_COOLDOWN = 0.4; // seconds between shots

// ---------------------------------------------------------------------------
// dom
// ---------------------------------------------------------------------------

const pagesEl = document.getElementById("pages");
const batteryFillEl = document.getElementById("battery-fill");
const staminaFillEl = document.getElementById("stamina-fill");
const promptEl = document.getElementById("prompt");
const minimapCanvas = document.getElementById("minimap");
const vignetteEl = document.getElementById("vignette");
const startScreen = document.getElementById("start-screen");
const deathScreen = document.getElementById("death-screen");
const winScreen = document.getElementById("win-screen");
const deathReasonEl = document.getElementById("death-reason");
const startButton = document.getElementById("start-button");
const restartButtonDeath = document.getElementById("restart-button-death");
const restartButtonWin = document.getElementById("restart-button-win");

// ---------------------------------------------------------------------------
// scene / renderer / camera
// ---------------------------------------------------------------------------

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
scene.fog = new THREE.FogExp2(0x020202, 0.055);

const clock = new THREE.Clock();

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
camera.position.set(0, EYE_HEIGHT, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = false;
document.body.appendChild(renderer.domElement);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// maze
// ---------------------------------------------------------------------------

const maze = generateMaze(MAZE_COLS, MAZE_ROWS);
const { mesh: wallMesh, wallBoxes, wallMeshes } = buildMazeMeshes(maze, CELL_SIZE);
scene.add(wallMesh);

const floorGeometry = new THREE.PlaneGeometry(
  MAZE_COLS * CELL_SIZE + 4,
  MAZE_ROWS * CELL_SIZE + 4,
);
const floorMaterial = new THREE.MeshStandardMaterial({
  color: 0x0c0a08,
  roughness: 1,
});
const floor = new THREE.Mesh(floorGeometry, floorMaterial);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const ceilingMaterial = new THREE.MeshStandardMaterial({
  color: 0x050505,
  roughness: 1,
});
const ceiling = new THREE.Mesh(floorGeometry, ceilingMaterial);
ceiling.rotation.x = Math.PI / 2;
ceiling.position.y = 3.2;
scene.add(ceiling);

const startCell = { col: 0, row: 0 };
const { cell: exitCell } = farthestCell(maze, startCell);
const { distances: distFromStart, key: cellKey } = bfs(maze, startCell);
const maxDist = distFromStart.get(cellKey(exitCell.col, exitCell.row)) ?? 1;

// monster spawns roughly mid-distance away - close enough to matter, far
// enough that the player gets a moment to get their bearings.
const monsterCandidates = [];
for (let r = 0; r < maze.rows; r++) {
  for (let c = 0; c < maze.cols; c++) {
    const d = distFromStart.get(cellKey(c, r)) ?? 0;
    if (d > maxDist * 0.4 && d < maxDist * 0.7)
      monsterCandidates.push({ col: c, row: r });
  }
}
const monsterSpawn =
  monsterCandidates.length > 0
    ? monsterCandidates[Math.floor(Math.random() * monsterCandidates.length)]
    : exitCell;

// page pickups at dead ends, spread across the maze.
const ends = deadEndCells(maze).filter(
  (cell) =>
    !(cell.col === startCell.col && cell.row === startCell.row) &&
    !(cell.col === exitCell.col && cell.row === exitCell.row),
);
shuffle(ends);
const pageCells = ends.slice(0, TOTAL_PAGES);

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

const pages = [];
const pageGeometry = new THREE.IcosahedronGeometry(0.16, 0);
const pageMaterial = new THREE.MeshStandardMaterial({
  color: 0xd9c34a,
  emissive: 0xd9c34a,
  emissiveIntensity: 1.4,
  roughness: 0.4,
});
for (const cell of pageCells) {
  const pos = cellToWorld(maze, cell.col, cell.row, CELL_SIZE);
  const mesh = new THREE.Mesh(pageGeometry, pageMaterial);
  mesh.position.set(pos.x, 1.1, pos.z);
  const light = new THREE.PointLight(0xd9c34a, 1.2, 3.5);
  mesh.add(light);
  scene.add(mesh);
  pages.push(mesh);
}

// exit portal
const exitPos = cellToWorld(maze, exitCell.col, exitCell.row, CELL_SIZE);
const exitMaterial = new THREE.MeshStandardMaterial({
  color: 0x2f9c92,
  emissive: 0x2f9c92,
  emissiveIntensity: 0.15,
  transparent: true,
  opacity: 0.55,
});
const exitPortal = new THREE.Mesh(
  new THREE.CylinderGeometry(1.2, 1.2, 2.6, 24, 1, true),
  exitMaterial,
);
exitPortal.position.set(exitPos.x, 1.3, exitPos.z);
const exitLight = new THREE.PointLight(0x2f9c92, 0, 6);
exitLight.position.set(exitPos.x, 1.5, exitPos.z);
scene.add(exitPortal, exitLight);

const minimap = new Minimap(minimapCanvas, maze, CELL_SIZE);

// ---------------------------------------------------------------------------
// lighting
// ---------------------------------------------------------------------------

// NOTE: three's Point/Spot lights use physical units (candela) with
// inverse-square falloff, while Ambient stays a plain multiplier - these
// values are tuned for that, not the old pre-physical-lighting scale.
const ambientLight = new THREE.AmbientLight(0x33333f, 1.8);
scene.add(ambientLight);

// a very short-range glow so the player isn't in *total* blackness even
// with the flashlight off - just enough to see your own footing.
const playerGlow = new THREE.PointLight(0x8890a8, 1.2, 2.2, 2);
playerGlow.position.set(0, -0.3, 0);
camera.add(playerGlow);

const flashlight = new THREE.SpotLight(0xfff2d0, 55, 16, Math.PI / 7, 0.4, 1.4);
flashlight.position.set(0, 0, 0);
const flashlightTarget = new THREE.Object3D();
flashlightTarget.position.set(0, 0, -1);
camera.add(flashlight, flashlightTarget);
flashlight.target = flashlightTarget;
flashlight.visible = false;
scene.add(camera);

// ---------------------------------------------------------------------------
// gun (viewmodel + firing)
// ---------------------------------------------------------------------------

const gunGroup = new THREE.Group();
gunGroup.position.set(0.32, -0.28, -0.6);
camera.add(gunGroup);

const gunMaterial = new THREE.MeshStandardMaterial({
  color: 0x1c1c1e,
  roughness: 0.5,
  metalness: 0.6,
});
const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.42), gunMaterial);
const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8), gunMaterial);
gunBarrel.rotation.x = Math.PI / 2;
gunBarrel.position.set(0, 0.02, -0.32);
const gunGrip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.08), gunMaterial);
gunGrip.position.set(0, -0.11, 0.12);
gunGroup.add(gunBody, gunBarrel, gunGrip);

const muzzleFlash = new THREE.PointLight(0xfff2b0, 0, 4);
muzzleFlash.position.set(0, 0.02, -0.44);
gunGroup.add(muzzleFlash);

let gunCooldown = 0;
const raycaster = new THREE.Raycaster();
const shootDir = new THREE.Vector3();
const screenCenter = new THREE.Vector2(0, 0);

// small debris burst where a wall gets blown out.
const debrisGeometry = new THREE.BoxGeometry(0.12, 0.12, 0.12);
const debrisMaterial = new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 1 });
const debrisChunks = [];

function spawnDebris(position) {
  for (let i = 0; i < 8; i++) {
    const chunk = new THREE.Mesh(debrisGeometry, debrisMaterial);
    chunk.position.copy(position);
    chunk.scale.setScalar(0.4 + Math.random() * 0.8);
    chunk.userData.velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 4,
      Math.random() * 3 + 1,
      (Math.random() - 0.5) * 4,
    );
    chunk.userData.life = 0.8 + Math.random() * 0.4;
    scene.add(chunk);
    debrisChunks.push(chunk);
  }
}

function updateDebris(delta) {
  for (let i = debrisChunks.length - 1; i >= 0; i--) {
    const chunk = debrisChunks[i];
    chunk.userData.velocity.y -= 9.8 * delta;
    chunk.position.addScaledVector(chunk.userData.velocity, delta);
    chunk.rotation.x += delta * 4;
    chunk.rotation.y += delta * 3;
    chunk.userData.life -= delta;
    if (chunk.userData.life <= 0 || chunk.position.y < 0) {
      scene.remove(chunk);
      debrisChunks.splice(i, 1);
    }
  }
}

function fireGun() {
  if (gunCooldown > 0) return;
  gunCooldown = GUN_COOLDOWN;

  audio.gunshot();
  muzzleFlash.intensity = 6;
  gunGroup.position.z += 0.08; // recoil kick

  raycaster.setFromCamera(screenCenter, camera);
  raycaster.far = GUN_RANGE;
  const hits = raycaster.intersectObjects([monster.body, ...wallMeshes], false);
  if (hits.length > 0) {
    const hit = hits[0];
    if (hit.object === monster.body) {
      monster.stun(1.4);
    } else {
      spawnDebris(hit.point);
      breakWall(maze, wallMeshes, wallBoxes, hit.object);
      audio.wallBreak();
    }
  }
}

window.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  if (!started || gameOver || gameWon || !controls.isLocked) return;
  fireGun();
});

// ---------------------------------------------------------------------------
// monster
// ---------------------------------------------------------------------------

const monster = new Monster(maze, CELL_SIZE, monsterSpawn, wallBoxes);
scene.add(monster.group);

// ---------------------------------------------------------------------------
// controls
// ---------------------------------------------------------------------------

const controls = new PointerLockControls(camera, renderer.domElement);
const playerObject = controls.object;
const startPos = cellToWorld(maze, startCell.col, startCell.row, CELL_SIZE);
playerObject.position.set(startPos.x, EYE_HEIGHT, startPos.z);

// face down whichever passage actually leads out of the starting cell,
// instead of the default -Z (which may be a wall).
const startOpening = neighbors(maze, startCell.col, startCell.row)[0];
if (startOpening) {
  const openingPos = cellToWorld(
    maze,
    startOpening.col,
    startOpening.row,
    CELL_SIZE,
  );
  playerObject.lookAt(openingPos.x, EYE_HEIGHT, openingPos.z);
}

const keys = {};
window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "KeyF") toggleFlashlight();
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

let flashlightOn = true;
function toggleFlashlight() {
  if (!started || gameOver || gameWon) return;
  if (!flashlightOn && battery <= 0) return;
  flashlightOn = !flashlightOn;
}

const audio = new HorrorAudio();

startButton.addEventListener("click", () => {
  audio.init();
  audio.resume();
  controls.lock();
});

controls.addEventListener("lock", () => {
  startScreen.classList.add("hidden");
  started = true;
});

controls.addEventListener("unlock", () => {
  if (!gameOver && !gameWon) {
    startScreen.classList.remove("hidden");
  }
});

restartButtonDeath.addEventListener("click", () => window.location.reload());
restartButtonWin.addEventListener("click", () => window.location.reload());

// ---------------------------------------------------------------------------
// game state
// ---------------------------------------------------------------------------

let started = false;
let gameOver = false;
let gameWon = false;
let pagesCollected = 0;
let battery = 100;
let stamina = 100;
let footstepTimer = 0;

function updatePagesHud() {
  pagesEl.textContent = `Pages: ${pagesCollected} / ${TOTAL_PAGES}`;
}
updatePagesHud();

function endGame(won, reason) {
  gameOver = !won;
  gameWon = won;
  controls.unlock();

  if (won) {
    winScreen.classList.remove("hidden");
  } else {
    deathReasonEl.textContent = reason;
    deathScreen.classList.remove("hidden");
    audio.stinger();
  }
}

// ---------------------------------------------------------------------------
// main loop
// ---------------------------------------------------------------------------

const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();
const desiredPos = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.1);

  if (started && !gameOver && !gameWon && controls.isLocked) {
    updatePlayer(delta);
    updateFlashlight(delta);
    updateGun(delta);
    monster.update(delta, playerObject.position);
    checkGameEvents();
    minimap.update(
      playerObject.position,
      forwardVec,
      pages,
      exitCell,
      exitPos,
      pagesCollected >= TOTAL_PAGES,
      monster.position,
    );
  }
  updateDebris(delta);

  updateHud();
  renderer.render(scene, camera);
}

function updateGun(delta) {
  if (gunCooldown > 0) gunCooldown = Math.max(0, gunCooldown - delta);
  muzzleFlash.intensity = Math.max(0, muzzleFlash.intensity - delta * 30);
  gunGroup.position.z = THREE.MathUtils.lerp(gunGroup.position.z, -0.6, delta * 12);
}

function updatePlayer(delta) {
  const forward =
    (keys["KeyW"] || keys["ArrowUp"] ? 1 : 0) -
    (keys["KeyS"] || keys["ArrowDown"] ? 1 : 0);
  const strafe =
    (keys["KeyD"] || keys["ArrowRight"] ? 1 : 0) -
    (keys["KeyA"] || keys["ArrowLeft"] ? 1 : 0);

  const isMoving = forward !== 0 || strafe !== 0;
  const wantsSprint = keys["ShiftLeft"] || keys["ShiftRight"];
  const sprinting = wantsSprint && isMoving && stamina > 0;

  if (sprinting) {
    stamina = Math.max(0, stamina - STAMINA_DRAIN * delta);
  } else {
    stamina = Math.min(100, stamina + STAMINA_REGEN * delta);
  }

  const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;

  camera.getWorldDirection(forwardVec);
  forwardVec.y = 0;
  forwardVec.normalize();
  rightVec.crossVectors(forwardVec, camera.up).normalize();

  moveVec.set(0, 0, 0);
  moveVec.addScaledVector(forwardVec, forward);
  moveVec.addScaledVector(rightVec, strafe);
  if (moveVec.lengthSq() > 0) moveVec.normalize().multiplyScalar(speed * delta);

  desiredPos.copy(playerObject.position).add(moveVec);
  resolveCollisions(desiredPos, PLAYER_RADIUS, wallBoxes);
  desiredPos.y = EYE_HEIGHT;
  playerObject.position.copy(desiredPos);

  if (isMoving) {
    footstepTimer -= delta;
    if (footstepTimer <= 0) {
      footstepTimer = sprinting ? 0.28 : 0.42;
      audio.footstep();
    }
  } else {
    footstepTimer = 0;
  }
}

function updateFlashlight(delta) {
  if (flashlightOn && battery > 0) {
    battery = Math.max(0, battery - BATTERY_DRAIN * delta);
    flashlight.visible = true;

    if (battery < 15) {
      // flicker when low
      flashlight.intensity = Math.random() < 0.08 ? 0 : 55;
    } else {
      flashlight.intensity = 55;
    }

    if (battery <= 0) {
      flashlightOn = false;
    }
  } else {
    battery = Math.min(100, battery + BATTERY_REGEN * delta);
    flashlight.visible = false;
  }
}

function checkGameEvents() {
  // pages
  for (let i = pages.length - 1; i >= 0; i--) {
    const page = pages[i];
    page.rotation.y += 0.03;
    page.position.y = 1.1 + Math.sin(performance.now() * 0.002 + i) * 0.06;

    if (page.position.distanceTo(playerObject.position) < 1.1) {
      scene.remove(page);
      pages.splice(i, 1);
      pagesCollected += 1;
      updatePagesHud();
      audio.pickup();
    }
  }

  // exit
  const distToExit = new THREE.Vector3(
    exitPos.x,
    EYE_HEIGHT,
    exitPos.z,
  ).distanceTo(playerObject.position);
  const canExit = pagesCollected >= TOTAL_PAGES;
  exitLight.intensity = canExit
    ? 1.4 + Math.sin(performance.now() * 0.004) * 0.4
    : 0;
  exitMaterial.emissiveIntensity = canExit ? 0.9 : 0.1;

  if (distToExit < 4) {
    promptEl.textContent = canExit
      ? "Press E to leave"
      : `Find ${TOTAL_PAGES - pagesCollected} more page(s) first`;
    promptEl.classList.add("visible");
    if (canExit && keys["KeyE"]) {
      endGame(true);
    }
  } else {
    promptEl.classList.remove("visible");
  }

  // monster
  const dist = monster.distanceTo(playerObject.position);
  if (dist < CATCH_DISTANCE && !monster.stunned) {
    endGame(false, "It found you.");
  }

  const danger = THREE.MathUtils.clamp(1 - dist / 11, 0, 1);
  audio.update(1 / 60, danger);
  vignetteEl.style.boxShadow = `inset 0 0 220px ${40 + danger * 120}px rgba(140, 0, 0, ${
    danger * 0.65
  })`;

  // flashlight shining directly on the monster agitates it slightly
  camera.getWorldDirection(forwardVec);
  const toMonster = monster.position
    .clone()
    .sub(playerObject.position)
    .normalize();
  const lit = flashlightOn && dist < 10 && forwardVec.dot(toMonster) > 0.9;
  monster.setSpeed(2.5 + pagesCollected * 0.12 + (lit ? 0.4 : 0));
}

function updateHud() {
  batteryFillEl.style.width = `${battery}%`;
  staminaFillEl.style.width = `${stamina}%`;
  if (battery < 20) {
    batteryFillEl.style.background = "#b5241f";
  } else {
    batteryFillEl.style.background = "#d9c34a";
  }
}

animate();
