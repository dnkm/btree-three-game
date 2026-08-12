# Dark Halls — Game Design Document

## 1. Overview

| | |
|---|---|
| **Title** | Dark Halls |
| **Genre** | First-person horror maze / survival-exploration |
| **Engine** | Three.js (WebGL), vanilla JS, built with Vite |
| **Platform** | Browser (desktop, mouse + keyboard, pointer-lock) |
| **Perspective** | First-person |
| **Session length** | ~3–8 minutes per run |
| **Tagline** | *"Something is in the maze with you."* |

**Premise:** The player wakes in a procedurally generated labyrinth. Scattered through it are five pages; something else — a silent, red-eyed stalker — is loose in the same halls and is always vaguely aware of where the player is. The player must collect all five pages and reach the exit before the stalker closes the distance to zero.

**Core fantasy:** Tense, resource-managed evasion — you are not a fighter, you are a rat in a maze with a flashlight, a dwindling battery, and one panic button (a wall-breaching gun) that turns the maze itself into your escape route.

---

## 2. Core Loop

1. Spawn at a fixed corner of a freshly generated maze.
2. Explore corridors (walk/sprint) using a battery-limited flashlight to see.
3. Locate and collect 5 glowing pages hidden at maze dead ends.
4. Avoid / evade the stalker, which paths toward the player's last-known position.
5. Once 5/5 pages are collected, the exit portal (opposite corner, farthest cell) activates.
6. Reach the exit and press **E** to win — or get caught and lose.
7. On win or death, restart generates an entirely new maze layout.

```
 Explore → Manage resources (stamina/battery) → Collect pages → Evade monster → Reach exit → Win/Lose → Restart
```

---

## 3. Win / Lose Conditions

- **Win:** Collect all 5 pages, then reach the exit cell and press **E**.
- **Lose:** The stalker closes to within 1.0m of the player ("It found you.").
- There is no health bar or partial damage — contact is instant death, which keeps tension binary and pressure constant.

---

## 4. Player Systems

### 4.1 Movement
- **WASD / Arrow keys** — walk (3.2 m/s).
- **Shift** — sprint (5.4 m/s), consumes stamina.
- Mouse-look via Pointer Lock; player collides with maze walls (capsule-vs-box resolution) so navigation is a real obstacle, not just a visual one.

### 4.2 Stamina
- Drains at 28/s while sprinting, regenerates at 16/s while not.
- Sprinting is blocked once stamina hits 0 — forces the player to walk (and be quieter/slower) after a chase, adding a natural cooldown/tension beat.

### 4.3 Flashlight (Battery)
- Toggled with **F**.
- Drains battery at 1%/s while on, regenerates at 3%/s while off.
- Below 15% battery, the light flickers randomly (8% chance per frame to cut out) — an early-warning signal to the player before it fully dies.
- At 0% battery the flashlight forcibly switches off and cannot be re-enabled until it recharges.
- Design intent: light is safety but not free — players must ration it, occasionally choosing to move in near-total darkness (a faint personal glow around the player is the only fallback) to save charge for when it matters.

### 4.4 Wall-Breach Gun
- **Left click** fires a hitscan ray (range 12m, 0.4s cooldown) at screen center.
- On hit, it destroys the targeted maze wall segment (with a debris-particle burst and sound), permanently opening a shortcut.
- This is the player's only offensive/proactive tool — it can't hurt the monster, but it can rewrite the maze topology to create a shortcut to the exit, cut off a corridor, or open an escape route when cornered.
- Strategic tension: firing is loud (draws attention conceptually) and finite-feeling due to cooldown, so it's best saved for real emergencies or route-optimization, not spammed.

### 4.5 HUD
- Page counter (`Pages: n / 5`).
- Battery meter (yellow, turns red under 20%).
- Stamina meter.
- Contextual prompt near the exit ("Press E to leave" / "Find n more page(s) first").
- Minimap (top-down, shows explored maze, page locations, exit, player facing).
- Full-screen red vignette that intensifies as the monster gets closer (danger radius ~11m) — the primary "how close is it" feedback since the player can't always see or hear it coming.

---

## 5. The Monster (Stalker)

- Low-poly capsule figure, matte black, with two glowing red eyes and a red point-light that pulses.
- **AI behavior:** Every ~0.45–0.6s it re-paths via BFS pathfinding directly to the player's *current* position — it always "knows" roughly where the player is (classic horror-game omniscience) but must physically walk the maze corridors to close the distance; it cannot cut through walls.
- **"Losing the scent":** ~6% chance per repath cycle to pause for 0.6–1.8s instead of continuing — a deliberate mercy mechanic that gives the player breathing room and makes the monster feel organic rather than a perfect homing missile.
- **Speed scaling:** Base speed 2.5 m/s, increasing by 0.12 m/s per page the player has collected (up to +0.6 m/s at 5/5) — the closer the player gets to winning, the more dangerous the endgame becomes.
- **Flashlight aggro:** If the player shines the flashlight directly at the monster within 10m, it gets a temporary +0.4 m/s speed boost — punishes staring it down and rewards looking away / going dark when it's near.
- **Death distance:** Contact within 1.0m ends the game instantly.

Design intent: the monster is unbeatable in a fight and (mostly) inevitable in the open — the player's real tools against it are the maze layout, darkness discipline, stamina management, and the wall-breach gun to create alternate routes.

---

## 6. Level Generation

- Maze: 13×13 grid of cells (4m cell size), procedurally generated per playthrough (perfect maze — guaranteed solvable, no loops by default, though the gun can create them).
- **Start:** fixed corner cell `(0,0)`.
- **Exit:** the cell *farthest* from start by BFS distance — guarantees a minimum traversal length every run.
- **Monster spawn:** a cell roughly 40–70% of the max BFS distance from the start — close enough to become a threat, far enough that the player gets an initial grace period to orient themselves.
- **Pages:** placed at 5 randomly chosen dead-end cells (excluding start/exit), so exploration is pushed to the fringes of the maze rather than along the critical path.
- Every restart regenerates start→exit distance, monster position, and page placement, so no two runs are identical.

---

## 7. Audio & Atmosphere

- Dynamic horror audio system (`HorrorAudio`) reacts continuously to monster proximity ("danger" value 0–1 based on distance), presumably driving ambient tension layers/heartbeat-style cues.
- Discrete stingers for: gunshot, wall break, page pickup, footsteps (faster cadence while sprinting), and a death stinger.
- Visual atmosphere: near-black fog (`FogExp2`), dim ambient light, and a tight flashlight cone — visibility is deliberately short-range to keep the monster's approach uncertain until it's close.

---

## 8. Controls Summary

| Input | Action |
|---|---|
| Mouse | Look |
| W/A/S/D or Arrows | Move |
| Shift (hold) | Sprint |
| F | Toggle flashlight |
| Left Click | Fire gun (breach wall) |
| E | Exit (when near portal with all pages) |

---

## 9. Scope & Constraints

This is a small, self-contained browser build (single `src/main.js` entry, ~600 lines, plus `maze.js`, `monster.js`, `audio.js`, `minimap.js` modules). It intentionally has:
- No inventory, no combat against the monster, no multiple levels/chapters — one procedurally fresh maze per run is the entire game.
- No save/load — a run is won, lost, or abandoned; "restart" always means a new maze.
- No difficulty settings; difficulty instead scales dynamically within a run via monster speed-per-page.

## 10. Possible Future Directions

*(not implemented — ideas only, for future iteration)*
- Multiple monster types/behaviors, or a second stalker as pages are collected.
- Sound-based stealth (footstep noise attracting the monster, crouch mechanic).
- Persistent meta-progression (best times, maze seeds/leaderboards).
- Limited ammo for the wall-breach gun to sharpen the resource-management theme.
- Additional flashlight upgrades (batteries as pickups) or a lantern alternative with different tradeoffs.
