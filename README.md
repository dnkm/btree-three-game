# 🎮 Three.js Dodge Game — A Step-by-Step Tutorial

Welcome! This tutorial builds a tiny 3D dodge game with [Three.js](https://threejs.org/), a JavaScript library for drawing and animating 3D graphics in the browser using WebGL — one small piece at a time.

This is for those who already know JavaScript but have never touched Three.js. We'll start with a blank page and end with a playable game, all in one file (`src/main.js`).

## Prerequisites

- **Node.js** 18+. Check with `node -v`.
- **pnpm** (this project uses it — `npm install -g pnpm` if you don't have it. Plain `npm` also works, just swap the commands).
- A code editor (VS Code recommended) and a modern browser.
- No 3D math or game-engine knowledge required — Three.js hides almost all of it.

---

## Table of contents

- [🎮 Three.js Dodge Game — A Step-by-Step Tutorial](#-threejs-dodge-game--a-step-by-step-tutorial)
  - [Prerequisites](#prerequisites)
  - [Table of contents](#table-of-contents)
  - [Chapter 1 — Three.js setup](#chapter-1--threejs-setup)
  - [Chapter 2 — Scene / camera / renderer](#chapter-2--scene--camera--renderer)
  - [Chapter 3 — Geometry + materials](#chapter-3--geometry--materials)
  - [Chapter 4 — Lighting](#chapter-4--lighting)
  - [Chapter 5 — Animation loop](#chapter-5--animation-loop)
  - [Chapter 6 — Keyboard input](#chapter-6--keyboard-input)
  - [Chapter 7 — Object movement](#chapter-7--object-movement)
  - [Chapter 8 — Collision detection](#chapter-8--collision-detection)
  - [Chapter 9 — Spawning objects](#chapter-9--spawning-objects)
  - [Chapter 10 — Game state / score](#chapter-10--game-state--score)
  - [Chapter 11 — Basic cleanup](#chapter-11--basic-cleanup)
  - [🚀 Going further](#-going-further)
  - [🛠 Troubleshooting](#-troubleshooting)
  - [📖 Glossary](#-glossary)
  - [Where to go next](#where-to-go-next)

Then: [exercises](#-going-further), [troubleshooting](#-troubleshooting), [glossary](#-glossary).

---

## Chapter 1 — Three.js setup

Let's scaffold the project and get Three.js loaded — nothing on screen yet, just proving the pipeline works.

```bash
mkdir three-game && cd three-game
pnpm init
pnpm add three
pnpm add -D vite
```

Create **`index.html`** in the project root:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Three.js Game</title>
  </head>

  <body>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

Create **`src/style.css`**:

```css
body {
  margin: 0;
  overflow: hidden;
}
```

Create **`src/main.js`**:

```js
import * as THREE from "three";
import "./style.css";

console.log("Three.js is loaded:", THREE.REVISION);
```

Add scripts to **`package.json`**:

```json
"scripts": {
  "dev": "vite",
  "build": "vite build",
  "preview": "vite preview"
}
```

**Test it:** run `pnpm dev`, open the printed URL (usually `http://localhost:5173`), and open the browser console. You should see something like `Three.js is loaded: 185`. A blank white page is expected — we haven't drawn anything yet, we've just confirmed the library is installed and importable.

---

## Chapter 2 — Scene / camera / renderer

Every Three.js app needs three things: a **scene** (the world container), a **camera** (the viewpoint), and a **renderer** (draws the scene, as seen by the camera, into a `<canvas>`).

Replace the contents of `src/main.js`:

```js
import * as THREE from "three";
import "./style.css";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111111);

const camera = new THREE.PerspectiveCamera(
  75, // field of view (degrees)
  window.innerWidth / window.innerHeight, // aspect ratio
  0.1, // near clipping plane
  1000, // far clipping plane
);

camera.position.set(0, 8, 12);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

renderer.render(scene, camera);
```

A couple of things worth understanding:

- `PerspectiveCamera` mimics how eyes/real cameras see: farther things look smaller. The **near**/**far** values mean anything closer than `0.1` or farther than `1000` units simply won't be drawn — a performance guard.
- `camera.position.set(0, 8, 12)` places the camera above and behind the origin; `camera.lookAt(0, 0, 0)` aims it at the origin, giving an angled arcade-style view.
- `renderer.domElement` is a `<canvas>` the renderer creates internally — appending it to `document.body` is what actually puts pixels on the page.
- `renderer.render(scene, camera)` draws one frame. We're calling it manually just once for now; Chapter 5 turns this into a real loop.

**Test it:** save and check the browser. You should see a plain dark gray full-screen rectangle — that's `scene.background` being rendered. There's nothing *in* the scene yet, but this confirms the renderer, camera, and canvas sizing all work.

---

## Chapter 3 — Geometry + materials

A visible 3D object (a **mesh**) is always `geometry` (the shape) + `material` (the surface look). Let's add a floor and a player cube.

Add this **before** the `renderer.render(scene, camera)` line:

```js
// floor
const floorGeometry = new THREE.PlaneGeometry(20, 20);
const floorMaterial = new THREE.MeshBasicMaterial({ color: 0x333333 });
const floor = new THREE.Mesh(floorGeometry, floorMaterial);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

// player
const playerGeometry = new THREE.BoxGeometry(1, 1, 1);
const playerMaterial = new THREE.MeshBasicMaterial({ color: 0x00ff88 });
const player = new THREE.Mesh(playerGeometry, playerMaterial);
player.position.y = 0.5;
scene.add(player);
```

Notes:

- `PlaneGeometry(20, 20)` is a flat 20×20 square that by default stands upright, facing the camera. `floor.rotation.x = -Math.PI / 2` rotates it -90° to lie flat. Three.js rotations are always in **radians**, not degrees (`Math.PI` radians = 180°).
- `player.position.y = 0.5` lifts the cube up by half its height so it sits *on top of* the floor. Meshes are positioned by their **center**, not their bottom — forget this and half your cube pokes through the ground.
- We're using `MeshBasicMaterial` for both, deliberately — it ignores lighting entirely and just shows a flat color. That's why we can see these shapes even though we haven't added any lights yet.
- `scene.add(...)` is what actually places an object in the world — creating a mesh alone does nothing visible.

**Test it:** you should now see a gray floor with a flat green cube sitting on it, viewed at an angle.

---

## Chapter 4 — Lighting

`MeshBasicMaterial` ignores light, which is why our cube currently looks like a flat sticker instead of a 3D object. Materials that *do* react to light (like `MeshStandardMaterial`) render pure black with no lights present — so the two go hand in hand.

Change the player's material to `MeshStandardMaterial`:

```js
const playerMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff88 });
```

Then add two lights, still before `renderer.render(scene, camera)`:

```js
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.position.set(5, 10, 5);
scene.add(directionalLight);
```

- **`AmbientLight`** lights everything equally from every direction, with no shadows — like general room brightness. Without it, the unlit side of an object would be pure black.
- **`DirectionalLight`** shines from one direction, like sunlight — parallel rays from effectively infinitely far away. Its `.position` (relative to the origin) determines the direction light travels, which is why the cube now looks like it has a lit side and a shaded side.
- The second constructor argument on both is **intensity**.

We're keeping the floor on `MeshBasicMaterial` — it's fine for a plain, evenly-lit surface and saves a bit of rendering cost.

**Test it:** the player cube should now visibly have shading — a brighter face toward the light and a darker one away from it — instead of one flat color.

---

## Chapter 5 — Animation loop

So far we call `renderer.render()` exactly once. A game needs to keep redrawing, ~60 times a second, updating things in between. That's the **animation loop**.

Replace the single `renderer.render(scene, camera);` line at the bottom with:

```js
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  player.rotation.y += delta;

  renderer.render(scene, camera);
}

animate();
```

- `requestAnimationFrame(animate)` asks the browser to call `animate` again right before the next screen repaint (~60fps). Calling it as the *first* line inside `animate` is what turns a single call into an ongoing loop — each run schedules the next one.
- `THREE.Clock()` is a stopwatch; `clock.getDelta()` returns the seconds elapsed since it was last called (usually a tiny number, like `0.016`). We multiply movement/rotation by `delta` instead of a flat number — this is **delta-time movement**, and it keeps speed consistent regardless of how fast a given computer can run the loop. `5 * delta` later on will mean "5 units per *second*," not "5 units per *frame*."
- `player.rotation.y += delta` is a **temporary** line just to prove the loop is alive — we'll remove it once we have real movement in Chapter 7.

**Test it:** the player cube should now slowly and continuously spin in place. If it's spinning, your animation loop is working.

---

## Chapter 6 — Keyboard input

Before moving the player, we need to know which keys are currently held down. The standard pattern: track key state in a plain object, updated by `keydown`/`keyup` listeners.

Add this near the top of the file (after the renderer setup is fine):

```js
const keys = {};

window.addEventListener("keydown", (event) => {
  keys[event.key] = true;
});

window.addEventListener("keyup", (event) => {
  keys[event.key] = false;
});
```

`keys["ArrowLeft"]` will now be `true` for as long as the left arrow is held, and `false` otherwise. This is more useful for games than reacting to a single keypress event, since movement needs to continue *while a key is held*, not just once per press.

To confirm it's wired up before using it for real, add this temporarily inside `animate()`, right after `const delta = clock.getDelta();`:

```js
if (keys["ArrowLeft"] || keys["ArrowRight"]) {
  console.log("arrow key held:", keys);
}
```

**Test it:** open the console, hold the left or right arrow key, and watch `keys` get logged with the correct key set to `true`. Once confirmed, delete that temporary `console.log` block — we'll replace it with real movement next.

---

## Chapter 7 — Object movement

Now let's actually move the player, and remove the placeholder spin from Chapter 5.

In `animate()`, delete this line:

```js
player.rotation.y += delta;
```

And replace it (and the temporary console.log from Chapter 6, if you haven't already) with:

```js
if (keys["ArrowLeft"]) {
  player.position.x -= 5 * delta;
}

if (keys["ArrowRight"]) {
  player.position.x += 5 * delta;
}
```

This moves the player 5 units per second along the x-axis (left is negative x, right is positive x) whenever the corresponding key is held — using `delta` again so the speed is consistent no matter the frame rate.

**Test it:** hold the arrow keys and confirm the green cube actually slides left and right across the floor.

---

## Chapter 8 — Collision detection

Let's add a single enemy cube and detect when the player touches it, using **bounding boxes** — the standard cheap way games check "did A touch B?".

Add an enemy, before `renderer.render`/inside your objects section:

```js
// enemy (temporary — just one, for now)
const enemyGeometry = new THREE.BoxGeometry(1, 1, 1);
const enemyMaterial = new THREE.MeshStandardMaterial({ color: 0xff3333 });
const enemy = new THREE.Mesh(enemyGeometry, enemyMaterial);
enemy.position.set(3, 0.5, 0);
scene.add(enemy);
```

Then add collision detection:

```js
const playerBox = new THREE.Box3();
const enemyBox = new THREE.Box3();

function checkCollisions() {
  playerBox.setFromObject(player);
  enemyBox.setFromObject(enemy);

  if (playerBox.intersectsBox(enemyBox)) {
    console.log("hit!");
  }
}
```

Call it inside `animate()`, after the movement code:

```js
checkCollisions();
```

- A `Box3` is an invisible box that tightly wraps a mesh. `setFromObject(...)` recalculates it every frame from the object's current position, so it stays accurate as things move.
- `intersectsBox()` returns `true` if the two boxes overlap on all three axes at once — a fast approximation that doesn't need to know anything about the actual cube shape.

**Test it:** use the arrow keys to drive the player cube into the red enemy cube. Watch the console spam `"hit!"` repeatedly while they overlap.

---

## Chapter 9 — Spawning objects

One static enemy isn't a game. Let's spawn a continuous stream of them and have them move toward the player.

Remove the single enemy block from Chapter 8 and replace it with:

```js
function createEnemy() {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ color: 0xff3333 });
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

- `(Math.random() - 0.5) * 18` gives a random number between -9 and 9, spreading spawns across the 20-unit-wide floor.
- Enemies spawn at `z = -10` — far from the camera (negative z is "into the screen").
- `enemies` tracks every enemy currently alive, since we now need to move and collision-check *all* of them, not just one.
- `setInterval(spawnEnemy, 1000)` calls `spawnEnemy` once per second.

Now update `animate()` to move every enemy toward the player each frame (add this near the top of `animate`, alongside the player movement code):

```js
for (const enemy of enemies) {
  enemy.position.z += 5 * delta;
}
```

Finally, update `checkCollisions()` to loop over the array instead of a single enemy, and remove enemies on collision:

```js
function checkCollisions() {
  playerBox.setFromObject(player);

  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i];
    enemyBox.setFromObject(enemy);

    if (playerBox.intersectsBox(enemyBox)) {
      scene.remove(enemy);
      enemies.splice(i, 1);
      console.log("hit! score would go up here");
    }
  }
}
```

Notice the loop runs **backwards** (`i` from `enemies.length - 1` down to `0`). We're calling `enemies.splice(i, 1)` inside the loop, which removes an item and shifts every later index down by one — looping forward would cause the item right after a removed one to get skipped. Looping backward avoids that entirely; it's worth memorizing any time you filter an array while iterating it.

**Test it:** enemies should now spawn every second at random x positions and slide toward the camera. Dodge them with the arrow keys, or drive into one on purpose and watch it disappear with a console log.

---

## Chapter 10 — Game state / score

Let's turn "hit! score would go up here" into an actual score, shown on screen. Game UI like this doesn't need to be 3D — plain HTML/CSS layered on top of the canvas is simpler.

Add a score element to **`index.html`**, inside `<body>`, above the `<script>` tag:

```html
<div id="score">Score: 0</div>
```

Style it in **`src/style.css`**:

```css
#score {
  position: fixed;
  top: 20px;
  left: 20px;
  color: white;
  font-family: sans-serif;
  font-size: 24px;
  z-index: 10;
}
```

Add score tracking to `main.js`:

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

Then replace the `console.log("hit! ...")` line inside `checkCollisions()` with:

```js
addPoint();
```

**Test it:** a "Score: 0" label should appear in the top-left corner, fixed on screen. Every time you collide with an enemy, it should increment.

---

## Chapter 11 — Basic cleanup

The game works — now let's tidy it up. Go through `src/main.js` and:

1. **Remove any leftover debug code.** Double-check there's no stray `console.log` left over from Chapters 6 or 8.
2. **Group related code together** in a sensible reading order: imports → scene/camera/renderer → input → score → collision detection → the animation loop → the floor → the player → enemy spawning → lighting → the final `animate()` call that kicks everything off.
3. **Add short comments** above each section (`// floor`, `// player`, `// keyboard control`, etc.) so future-you (or a teammate) can scan the file quickly.
4. **Double check magic numbers** — things like `5 * delta` (speed) and `1000` (spawn interval in ms) appear in a couple of places. For a project this small it's fine to leave them inline, but as an exercise, consider pulling them into named constants (`const PLAYER_SPEED = 5;`) so they're easy to tune from one place.

At this point your `src/main.js` should read close to end-to-end the way it's described in [Chapter 1 → 10](#table-of-contents) above, combined into one file. Run `pnpm dev` one more time and play the whole game start to finish: move with the arrow keys, dodge or collide with spawning enemies, and watch your score climb.

Commit it:

```bash
git add -A
git commit -m "Chapter 11: cleanup"
```

You now have a complete, working Three.js game — and you built every piece of it by hand.

---

## 🚀 Going further

Once the base game works, try these, roughly in order of difficulty:

1. **Change the colors.** Hex colors like `0x00ff88` are `0xRRGGBB`.
2. **Tune the difficulty.** Adjust enemy speed (`5 * delta`) or spawn rate (`setInterval(spawnEnemy, 1000)`).
3. **Add a "game over" state.** If an enemy's `z` passes the player without a collision, end the game (e.g. `alert("Game over!")` and stop calling `animate` again).
4. **Add more movement.** Let the player move on `z` too, or add a jump using `ArrowUp`/spacebar with simple gravity on `player.position.y`.
5. **Vary enemy shapes.** Swap `BoxGeometry` for `THREE.SphereGeometry(0.5, 16, 16)` for some enemies, chosen randomly in `createEnemy()`.
6. **Ramp difficulty over time.** Gradually shrink the spawn interval or increase enemy speed the longer the player survives.
7. **Add sound effects** with the browser's built-in `Audio` API on collision.
8. **Split the file up.** Once `main.js` grows past this point, consider splitting it into modules (`scene.js`, `player.js`, `enemies.js`) that import from each other.

---

## 🛠 Troubleshooting

| Symptom                                             | Likely cause                                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Blank white/black page, nothing renders             | Check the browser console (F12) for errors — often a typo in an import, or `scene.add()` called on something that doesn't exist yet. |
| Objects appear pure black                           | You're using `MeshStandardMaterial` (or similar) without any lights in the scene — see Chapter 4.                                    |
| Object looks like it's cut in half by the floor     | Meshes are positioned by their center — lift them by half their height (`position.y = height / 2`).                                  |
| Movement feels frame-rate dependent / jerky         | Make sure you're multiplying by `delta` from `clock.getDelta()`, not a flat number per frame — see Chapter 5.                        |
| Removing items from `enemies` skips some collisions | Make sure the collision loop counts *backwards* (`for (let i = enemies.length - 1; i >= 0; i--)`) — see Chapter 9.                   |
| Page keeps hot-reloading in a loop / feels laggy    | Make sure `animate()` is only ever called once at the bottom of the file — calling it twice runs two overlapping loops.              |

---

## 📖 Glossary

- **Scene** — the container for all 3D objects, lights, and cameras.
- **Mesh** — a visible 3D object; a Geometry (shape) + a Material (appearance).
- **Geometry** — the raw shape data (vertices/triangles) of a mesh.
- **Material** — how a mesh's surface looks (color, whether it reacts to light, shininess).
- **Camera** — the viewpoint the scene is rendered from.
- **Renderer** — draws the scene from the camera's perspective onto a `<canvas>`.
- **Render loop** — a function that re-runs every animation frame to update and redraw the scene.
- **Delta time** — seconds elapsed since the last frame; used to make movement speed independent of frame rate.
- **Bounding box** — an invisible box approximating an object's shape, used for cheap collision detection.
- **Radians vs. degrees** — Three.js rotations are always in radians. `Math.PI` radians = 180°.

---

## Where to go next

- [Three.js official docs](https://threejs.org/docs/) — the reference for every class used here, and hundreds more.
- [Three.js examples](https://threejs.org/examples/) and [Three.js Journey](https://threejs-journey.com/) for inspiration.
- [Discover three.js](https://discoverthreejs.com/) — a free, beginner-friendly book.
- Try adding [`OrbitControls`](https://threejs.org/docs/#examples/en/controls/OrbitControls) so you can drag to rotate the camera around the scene while debugging.

Have fun, and don't be afraid to break things — that's the fastest way to learn. 🚀
