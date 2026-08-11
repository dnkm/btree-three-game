# 🎮 Three.js Dodge Game — A Beginner's Tutorial

Welcome! This is a tiny 3D game built with [Three.js](https://threejs.org/), a JavaScript library that makes it possible to draw and animate 3D graphics in a web browser using WebGL.

You already know JavaScript — this tutorial doesn't assume any prior 3D or game-dev experience. By the end, you'll understand every line of [`src/main.js`](src/main.js), and you'll know enough to start changing and breaking (and fixing!) the game yourself.

**The game:** you control a green cube that can move left and right. Red enemy cubes spawn at the far end of the floor and slide toward you. Every time your cube touches one, it disappears and your score goes up.

---

## Table of contents

1. [What you need before starting](#1-what-you-need-before-starting)
2. [Getting the project running](#2-getting-the-project-running)
3. [The big picture: how a Three.js scene works](#3-the-big-picture-how-a-threejs-scene-works)
4. [Walking through the code](#4-walking-through-the-code)
5. [Try it yourself: exercises](#5-try-it-yourself-exercises)
6. [Common errors and how to fix them](#6-common-errors-and-how-to-fix-them)
7. [Glossary](#7-glossary)
8. [Where to go next](#8-where-to-go-next)

---

## 1. What you need before starting

- **Node.js** installed (version 18 or newer). Check with:
  ```bash
  node -v
  ```
  If that fails, download it from [nodejs.org](https://nodejs.org/).
- A **package manager**. This project uses [pnpm](https://pnpm.io/), but `npm` works too if you swap the commands below.
- A code editor (VS Code is a great choice).
- A modern browser (Chrome, Firefox, Edge — anything with WebGL support, which is basically everything).

You do **not** need to know any 3D math, graphics theory, or game engines. Three.js hides almost all of that from you.

---

## 2. Getting the project running

Clone the repo and install dependencies:

```bash
git clone https://github.com/<your-username>/three-game.git
cd three-game
pnpm install
```

Start the dev server:

```bash
pnpm dev
```

Vite (the build tool this project uses) will print a local URL, usually `http://localhost:5173`. Open it in your browser. You should see a dark screen with a floor, a green cube, and red cubes sliding toward you.

Use the **← and → arrow keys** to dodge them.

> Every time you save a file, the page automatically reloads with your changes. This is called **hot reloading** — no need to manually refresh.

---

## 3. The big picture: how a Three.js scene works

Every Three.js app, no matter how complex, is built from the same four ingredients:

| Concept | What it is | Real-world analogy |
|---|---|---|
| **Scene** | A container that holds every 3D object in your world | A movie set |
| **Camera** | Defines what part of the scene is visible, and from where | A camera on that set |
| **Renderer** | Draws (“renders”) the scene, as seen by the camera, onto a `<canvas>` element | The projector showing the film |
| **Objects (Meshes)** | The actual 3D shapes — cubes, spheres, floors, characters | The actors and props |

A **mesh** itself is made of two things:

- **Geometry** — the *shape* (e.g. a box, a sphere, a flat plane). Just points and triangles in 3D space.
- **Material** — the *surface look* (color, shininess, whether it reacts to light).

```
Mesh = Geometry (shape) + Material (appearance)
```

To actually see anything, you also need:

- **Lights** — without a light source, most materials render pure black.
- **A render loop** — a function that runs ~60 times per second, updates positions, and redraws the scene. Games are really just "update, draw, repeat" really fast.

Coordinates in Three.js are `(x, y, z)`:
- **x** → left (−) / right (+)
- **y** → down (−) / up (+)
- **z** → into the screen (−) / out of the screen, toward the camera (+)

Keep that in your head — you'll see `.position.x`, `.position.y`, `.position.z` everywhere.

---

## 4. Walking through the code

Open [`src/main.js`](src/main.js). We'll go through it top to bottom conceptually (the actual file order jumps around a little, which is normal — JavaScript hoists `function` declarations, so a function can be *called* before it's *defined* in the file).

### 4.1 Imports

```js
import * as THREE from "three";
import "./style.css";
```

`THREE` is the entire Three.js library — every class you'll use (`THREE.Scene`, `THREE.Mesh`, etc.) lives on this object. The CSS import just makes sure our stylesheet is bundled by Vite.

### 4.2 The scene, clock, camera, and renderer

```js
const scene = new THREE.Scene();
const clock = new THREE.Clock();

scene.background = new THREE.Color(0x111111);

const camera = new THREE.PerspectiveCamera(
  75,                                          // field of view (degrees)
  window.innerWidth / window.innerHeight,      // aspect ratio
  0.1,                                         // near clipping plane
  1000,                                        // far clipping plane
);

camera.position.set(0, 8, 12);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
```

- **`THREE.Scene()`** creates the empty "world". `scene.background` just paints it dark gray instead of the default black-transparent.
- **`THREE.Clock()`** is a stopwatch. We use it to measure how much time passed between animation frames, so movement speed doesn't depend on how fast your computer can run the loop (more on this in 4.6).
- **`PerspectiveCamera`** mimics how human eyes/real cameras see — things farther away look smaller. The four numbers are:
  - **field of view**: how wide an angle the camera can see, like a lens.
  - **aspect ratio**: width ÷ height of the viewport, so things don't look stretched.
  - **near/far**: anything closer than `0.1` or farther than `1000` units from the camera simply isn't drawn (this is a performance optimization).
- **`camera.position.set(0, 8, 12)`** places the camera 8 units up and 12 units back, then `camera.lookAt(0, 0, 0)` points it at the origin — giving us a nice angled view down onto the floor, like an isometric arcade game.
- **`WebGLRenderer`** does the actual drawing. `renderer.domElement` is a `<canvas>` tag it creates internally; `document.body.appendChild(...)` inserts that canvas into the page so we can see it.

### 4.3 Keyboard input

```js
const keys = {};

window.addEventListener("keydown", (event) => {
  keys[event.key] = true;
});

window.addEventListener("keyup", (event) => {
  keys[event.key] = false;
});
```

This is a very common pattern for game controls. Instead of reacting to a single keypress event, we maintain a `keys` object that's `true` while a key is held down, and `false` once released. So `keys["ArrowLeft"]` tells us at any instant whether the left arrow is currently being pressed. The render loop checks this every frame (see 4.6).

### 4.4 Score tracking

```js
let score = 0;
const scoreElement = document.getElementById("score");

function addPoint() {
  score += 1;
  if (scoreElement) {
    scoreElement.textContent = `Score: ${score}`;
  }
}
```

Nothing 3D here — just plain DOM manipulation. `scoreElement` refers to the `<div id="score">` in [`index.html`](index.html), which is a regular HTML element sitting *on top of* the WebGL canvas (see `#score` in [`src/style.css`](src/style.css), which pins it to the top-left corner with `position: fixed`). This is a handy trick: your game UI (score, health bars, menus) doesn't have to be drawn in 3D — plain HTML/CSS on top of the canvas is usually simpler.

### 4.5 Collision detection

```js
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
```

A `THREE.Box3` is an invisible "bounding box" — the smallest axis-aligned box that fully contains a 3D object. `setFromObject(player)` recalculates that box every frame based on the player's current position. Two boxes `intersectsBox()` each other if they overlap in all three axes at once — this is the classic, cheap way games detect "did A touch B?" without doing expensive shape-by-shape math.

Notice the loop runs **backwards** (`i = enemies.length - 1` down to `0`). This matters: we're calling `enemies.splice(i, 1)` inside the loop, which removes an item and shifts every later index down by one. If we looped forwards, removing an item would cause us to skip the next one. Looping backwards avoids that bug entirely — a pattern worth memorizing for any time you filter an array while iterating it.

When a collision happens: the enemy mesh is removed from the `scene` (so it's no longer drawn) *and* from the `enemies` array (so we stop tracking/moving it), then the score goes up.

### 4.6 The render loop (the heart of the game)

```js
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
```

`requestAnimationFrame(animate)` asks the browser to call `animate` again right before the next screen repaint — typically ~60 times per second. Calling it as the *first* line inside `animate` sets up a loop: each call schedules the next one.

`clock.getDelta()` returns the number of seconds since the last time it was called — usually a tiny number like `0.016` (1/60th of a second). We multiply movement speeds by `delta` instead of using a fixed number every frame. This is called **delta-time movement**, and it's essential: without it, your game would run faster on a high-refresh-rate monitor and slower on a laggy computer, because you'd move the same *amount* every *frame* rather than every *second*. `5 * delta` means "move 5 units per second," regardless of frame rate.

Each frame we:
1. Move every enemy 5 units/second in `+z` (toward the camera/player).
2. If the left or right arrow is held, move the player 5 units/second along `x`.
3. Check for collisions.
4. Ask the renderer to draw the current state of the scene from the camera's point of view.

### 4.7 The floor

```js
const floorGeometry = new THREE.PlaneGeometry(20, 20);

const floorMaterial = new THREE.MeshBasicMaterial({
  color: 0x333333,
});

const floor = new THREE.Mesh(floorGeometry, floorMaterial);

floor.rotation.x = -Math.PI / 2;

scene.add(floor);
```

`PlaneGeometry(20, 20)` is a flat 20×20 square — but by default it's a flat square standing straight up, facing the camera, like a wall. `floor.rotation.x = -Math.PI / 2` rotates it -90° (in radians — Three.js always uses radians, not degrees) around the x-axis to lay it flat, like a floor.

`MeshBasicMaterial` doesn't react to lights at all — it's just a flat, uniform color. That's fine for a plain floor. Compare this to the player and enemies below, which use `MeshStandardMaterial` and *do* respond to lighting (that's why they look like they have shading/depth, while the floor stays a flat gray).

Finally, `scene.add(floor)` is what actually makes it appear — creating a mesh doesn't put it in the world by itself.

### 4.8 The player

```js
const playerGeometry = new THREE.BoxGeometry(1, 1, 1);

const playerMaterial = new THREE.MeshStandardMaterial({
  color: 0x00ff88,
});

const player = new THREE.Mesh(playerGeometry, playerMaterial);

player.position.y = 0.5;

scene.add(player);
```

A simple 1×1×1 cube. `position.y = 0.5` lifts it up by half its height, so it sits *on top of* the floor (at `y = 0`) instead of being centered on it and poking half-way through the ground. This is a common gotcha: Three.js meshes are positioned by their *center*, not their bottom.

### 4.9 Spawning enemies

```js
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
```

`createEnemy()` builds a red cube identical in shape to the player, and places it at a random x position, at `z = -10` (far from the camera — remember, negative z is "into the screen"). `(Math.random() - 0.5) * 18` produces a random number between -9 and 9, spreading enemies across the width of the 20-unit-wide floor.

`enemies` is the array that tracks every enemy currently alive; `checkCollisions()` and the movement loop in `animate()` both read from it. `setInterval(spawnEnemy, 1000)` calls `spawnEnemy` once every 1000ms (1 second) — that's the whole spawning system.

### 4.10 Lighting

```js
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.position.set(5, 10, 5);
scene.add(directionalLight);
```

- **`AmbientLight`** lights every object equally from every direction, with no shadows — it prevents the unlit sides of objects from being pure black. Think of it as "general room brightness."
- **`DirectionalLight`** shines from one direction, like sunlight (it's infinitely far away and its rays are parallel, unlike a light bulb). Its `.position` combined with the scene's origin determines the direction the light travels, which is why the cubes look like they have a lit side and a shaded side.

The second argument to both (`0.5` and `1`) is **intensity**.

### 4.11 Kicking it off

```js
animate();
```

The very last line. Everything above it just *defines* things — nothing moves or renders until we actually call `animate()` once, which then keeps re-scheduling itself via `requestAnimationFrame`.

---

## 5. Try it yourself: exercises

Once you're comfortable reading the code, try these, roughly in order of difficulty:

1. **Change the colors.** Hex colors like `0x00ff88` are just `0xRRGGBB`. Try changing the player or enemy colors.
2. **Speed things up.** Change the enemy movement speed (`5 * delta`) or the spawn rate (`setInterval(spawnEnemy, 1000)`).
3. **Add a "game over" state.** If an enemy's `z` position passes the player without colliding, end the game (e.g. `alert("Game over!")` and stop calling `animate` again).
4. **Add up/down movement**, or make the player able to jump (`ArrowUp`/`ArrowDown`, or spacebar with some simple gravity on `player.position.y`).
5. **Vary the enemy shapes.** Swap `BoxGeometry` for `THREE.SphereGeometry(0.5, 16, 16)` for some enemies, chosen randomly in `createEnemy()`.
6. **Increase difficulty over time.** Track elapsed time and gradually shrink the `setInterval` delay or increase enemy speed the longer the player survives.
7. **Add sound effects** using the browser's built-in `Audio` API when a collision happens.

---

## 6. Common errors and how to fix them

| Symptom | Likely cause |
|---|---|
| Blank white/black page, nothing renders | Check the browser console (F12) for errors — a common one is calling `scene.add()` before the object exists, or a typo in an import. |
| Objects appear pure black | You added a `MeshStandardMaterial` object but forgot to add any lights to the scene. |
| Object looks like it's cut in half by the floor | Remember meshes are positioned by their center — lift them by half their height (`position.y = height / 2`). |
| Movement feels frame-rate dependent / inconsistent | Make sure you're multiplying by `delta` from `clock.getDelta()`, not using a flat number per frame. |
| `Cannot read properties of undefined` referencing `enemies` or `player` | Check the order objects are declared — in this file, `enemies` is declared *after* `animate()` is defined, but since `animate` itself only *runs* after `animate()` is called at the very bottom (by which point everything above it has executed), it works. If you restructure the file, keep this ordering in mind. |
| Page keeps hot-reloading in a loop / feels laggy | Check you don't have more than one `requestAnimationFrame(animate)` loop running (e.g. from calling `animate()` twice). |

---

## 7. Glossary

- **Scene** — the container for all 3D objects, lights, and cameras.
- **Mesh** — a visible 3D object; combination of a Geometry (shape) and Material (appearance).
- **Geometry** — the raw shape data (vertices/triangles) of a mesh.
- **Material** — how a mesh's surface looks (color, whether it reacts to light, shininess, etc).
- **Camera** — the viewpoint the scene is rendered from.
- **Renderer** — draws the scene from the camera's perspective onto a `<canvas>`.
- **Render loop** — a function that re-runs every animation frame to update and redraw the scene.
- **Delta time** — the time elapsed since the last frame; used to make movement speed independent of frame rate.
- **Bounding box** — an invisible box used to approximate an object's shape for cheap collision detection.
- **Radians vs. degrees** — Three.js rotations are always in radians. `Math.PI` radians = 180°.

---

## 8. Where to go next

- [Three.js official docs](https://threejs.org/docs/) — the reference for every class used here (and hundreds more).
- [Three.js Journey](https://threejs-journey.com/) (some free content) and the [official examples](https://threejs.org/examples/) for inspiration.
- [Discover three.js](https://discoverthreejs.com/) — a free, beginner-friendly book.
- Try adding [`OrbitControls`](https://threejs.org/docs/#examples/en/controls/OrbitControls) so you can drag to rotate the camera around the scene while debugging.

Have fun, and don't be afraid to break things — that's the fastest way to learn. 🚀
