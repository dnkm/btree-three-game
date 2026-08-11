import * as THREE from "three";
import "./style.css";

const scene = new THREE.Scene();
const clock = new THREE.Clock();

scene.background = new THREE.Color(0x111111);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);

camera.position.set(0, 8, 12);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });

renderer.setSize(window.innerWidth, window.innerHeight);

document.body.appendChild(renderer.domElement);

// keyboard control
const keys = {};

window.addEventListener("keydown", (event) => {
  keys[event.key] = true;
});

window.addEventListener("keyup", (event) => {
  keys[event.key] = false;
});

// score tracking
let score = 0;
const scoreElement = document.getElementById("score");

function addPoint() {
  score += 1;
  if (scoreElement) {
    scoreElement.textContent = `Score: ${score}`;
  }
}

// collision detection
const playerBox = new THREE.Box3();
const enemyBox = new THREE.Box3();

function checkCollisions() {
  playerBox.setFromObject(player);

  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i];
    enemyBox.setFromObject(enemy);

    if (playerBox.intersectsBox(enemyBox)) {
      scene.remove(enemy);
      enemies.splice(i, 1);
      addPoint();
    }
  }
}

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  for (const enemy of enemies) {
    enemy.position.z += 5 * delta;
  }

  if (keys["ArrowLeft"]) {
    player.position.x -= 5 * delta;
  }

  if (keys["ArrowRight"]) {
    player.position.x += 5 * delta;
  }

  checkCollisions();

  renderer.render(scene, camera);
}

// Append the fllor
const floorGeometry = new THREE.PlaneGeometry(20, 20);

const floorMaterial = new THREE.MeshBasicMaterial({
  color: 0x333333,
});

const floor = new THREE.Mesh(floorGeometry, floorMaterial);

floor.rotation.x = -Math.PI / 2;

scene.add(floor);

// add a player
const playerGeometry = new THREE.BoxGeometry(1, 1, 1);

const playerMaterial = new THREE.MeshStandardMaterial({
  color: 0x00ff88,
});

const player = new THREE.Mesh(playerGeometry, playerMaterial);

player.position.y = 0.5;

scene.add(player);

// create an enemy
function createEnemy() {
  const geometry = new THREE.BoxGeometry(1, 1, 1);

  const material = new THREE.MeshStandardMaterial({
    color: 0xff3333,
  });

  const enemy = new THREE.Mesh(geometry, material);

  enemy.position.set((Math.random() - 0.5) * 18, 0.5, -10);

  scene.add(enemy);

  return enemy;
}
const enemies = [];
function spawnEnemy() {
  const enemy = createEnemy();
  enemies.push(enemy);
}
setInterval(spawnEnemy, 1000);

// add a light
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);

scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);

directionalLight.position.set(5, 10, 5);

scene.add(directionalLight);

// animate the scene
animate();
