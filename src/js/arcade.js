/**
 * The arcade game.
 *
 * Two cartridges, one cabinet. The game is a small canvas shooter whose
 * objects are drawn from the project's own description: a stack of prize bonds
 * for Prizebond, and a defensive grid for Fintracker.
 *
 * The canvas is 320 × 240 and the pixels are drawn by hand — no library, no
 * sprite sheet. The point is that the cabinet works, not that the game is
 * deep.
 */

import { arcade } from '../content.js';

const WIDTH = 320;
const HEIGHT = 240;

/** How long a full round lasts, in milliseconds, before the wave resets. */
const ROUND_MS = 45_000;

/** The player ship's speed, in pixels per second. */
const SHIP_SPEED = 132;

/** The player's shot speed, in pixels per second. */
const SHOT_SPEED = 260;

/** How many lives the player starts with. */
const START_LIVES = 3;

const PALETTE = {
  ink: '#f4f0d8',
  tone: '#ffe600',
  dim: '#7a6f00',
  danger: '#ff5b5b',
  bond: '#8fd0ff',
  grid: '#7fd39a',
};

/* ---------- Drawing helpers ---------- */

function fillRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function fillText(ctx, text, x, y, color, size = 8) {
  ctx.fillStyle = color;
  ctx.font = `${size}px "Courier Prime", "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(text, Math.round(x), Math.round(y));
}

/* ---------- The game ---------- */

export function createArcade({ canvas, overlay, startButton, scoreEl, highEl, levelEl, livesEl }) {
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  let raf = 0;
  let running = false;
  let paused = false;
  let score = 0;
  let lives = START_LIVES;
  let level = 1;
  let high = 0;
  let startedAt = 0;
  let last = 0;
  let cartridge = arcade.cartridges[0];

  // The ship, the shots and the enemies are plain objects rather than classes,
  // because there is only one of each kind of thing on screen at a time.
  let ship = { x: WIDTH / 2, y: HEIGHT - 34, cooldown: 0 };
  let shots = [];
  let enemies = [];
  let stars = [];
  let flash = 0;

  // --- Input ---

  const keys = new Set();

  function onKeyDown(event) {
    if (!running) return;
    const key = event.key;
    if (key === ' ' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight' || key === 'p' || key === 'P') {
      event.preventDefault();
    }
    keys.add(key.toLowerCase());
    if (key === ' ') fire();
    if (key.toLowerCase() === 'p') paused = !paused;
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  /* --- Touch steering: the phone has no arrow keys. --- */
  const touch = { active: false, x: 0, y: 0 };

  function onPointerMove(event) {
    if (!running || event.pointerType === 'mouse') return;
    touch.active = true;
    const rect = canvas.getBoundingClientRect();
    touch.x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    touch.y = ((event.clientY - rect.top) / rect.height) * HEIGHT;
  }

  function onPointerDown(event) {
    if (!running) return;
    if (event.pointerType === 'mouse') return;
    event.preventDefault();
    onPointerMove(event);
  }

  /* --- State --- */

  function reset() {
    score = 0;
    lives = START_LIVES;
    level = 1;
    shots = [];
    enemies = [];
    ship = { x: WIDTH / 2, y: HEIGHT - 34, cooldown: 0 };
    stars = Array.from({ length: 40 }, () => ({
      x: Math.random() * WIDTH,
      y: Math.random() * HEIGHT,
      s: Math.random() * 0.6 + 0.2,
    }));
  }

  function spawnWave() {
    // Prizebond drops bonds from the top. Fintracker marches a grid of
    // ledgers down the screen.
    enemies = [];
    if (cartridge.kind === 'shooter') {
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 6; col += 1) {
          enemies.push({
            x: 26 + col * 54 + (row % 2 ? 18 : 0),
            y: 24 + row * 22,
            w: 16,
            h: 8,
            kind: 'bond',
            hp: 1,
            drift: 0.6,
          });
        }
      }
    } else {
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 7; col += 1) {
          enemies.push({
            x: 18 + col * 42,
            y: 20 + row * 20,
            w: 14,
            h: 10,
            kind: 'ledger',
            hp: 1,
            drift: 1,
          });
        }
      }
    }
  }

  function fire() {
    if (ship.cooldown > 0) return;
    ship.cooldown = 0.22;
    shots.push({ x: ship.x, y: ship.y - 8 });
  }

  /* --- Update --- */

  function update(dt) {
    if (paused) return;

    // Move the ship.
    const left = keys.has('arrowleft');
    const right = keys.has('arrowright');
    if (left) ship.x -= SHIP_SPEED * dt;
    if (right) ship.x += SHIP_SPEED * dt;
    if (touch.active) {
      ship.x += (touch.x - ship.x) * Math.min(1, dt * 9);
      ship.y += (touch.y + 16 - ship.y) * Math.min(1, dt * 9);
    }
    ship.x = Math.max(10, Math.min(WIDTH - 10, ship.x));
    ship.y = Math.max(60, Math.min(HEIGHT - 14, ship.y));

    if (ship.cooldown > 0) ship.cooldown -= dt;

    // Move the shots.
    shots = shots.filter((shot) => {
      shot.y -= SHOT_SPEED * dt;
      return shot.y > -4;
    });

    // Move the enemies.
    let edge = false;
    for (const enemy of enemies) {
      if (enemy.kind === 'bond') {
        enemy.y += 26 * dt;
        enemy.x += Math.sin((enemy.y + enemy.x) / 26) * 14 * dt;
        if (enemy.y > HEIGHT - 46) enemy.y = 12;
      } else {
        enemy.x += enemy.drift * 26 * dt;
        if (enemy.x < 6 || enemy.x > WIDTH - enemy.w - 6) {
          enemy.drift *= -1;
          edge = true;
        }
      }
    }
    if (edge) for (const enemy of enemies) enemy.y += 6 * dt;

    // Collisions.
    for (const shot of shots) {
      for (const enemy of enemies) {
        if (enemy.hp < 0) continue;
        if (
          shot.x >= enemy.x - 1 &&
          shot.x <= enemy.x + enemy.w + 1 &&
          shot.y >= enemy.y - 1 &&
          shot.y <= enemy.y + enemy.h + 1
        ) {
          enemy.hp -= 1;
          shot.dead = true;
          score += 100;
          flash = 0.12;
          if (enemy.hp < 0) score += 50;
          break;
        }
      }
    }
    shots = shots.filter((shot) => !shot.dead);

    // The enemies reached the bottom.
    if (enemies.some((enemy) => enemy.y > HEIGHT - 24)) {
      loseLife();
      return;
    }

    // The stars drift down.
    for (const star of stars) {
      star.y += star.s * 26 * dt;
      if (star.y > HEIGHT) star.y = 0;
    }

    if (flash > 0) flash -= dt;

    // The round ended.
    if (performance.now() - startedAt > ROUND_MS) {
      level += 1;
      spawnWave();
      startedAt = performance.now();
    }
  }

  function loseLife() {
    lives -= 1;
    flash = 0.3;
    if (lives <= 0) {
      gameOver();
      return;
    }
    // Clear the field and start the wave again.
    enemies = [];
    spawnWave();
    ship.y = HEIGHT - 34;
  }

  /* --- Draw --- */

  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#05050a';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // The starfield.
    for (const star of stars) {
      ctx.fillStyle = '#2a2f45';
      ctx.fillRect(Math.round(star.x), Math.round(star.y), 1, 1);
    }

    // The horizon line, the same place the cabinet's floor is.
    fillRect(ctx, 0, HEIGHT - 22, WIDTH, 1, '#23283d');

    // The enemies.
    for (const enemy of enemies) {
      if (enemy.hp < 0) continue;
      if (enemy.kind === 'bond') {
        fillRect(ctx, enemy.x, enemy.y, enemy.w, enemy.h, PALETTE.bond);
        fillRect(ctx, enemy.x, enemy.y, 2, enemy.h, '#ffffff');
        fillRect(ctx, enemy.x + enemy.w - 2, enemy.y, 2, enemy.h, '#ffffff');
      } else {
        fillRect(ctx, enemy.x, enemy.y, enemy.w, enemy.h, PALETTE.grid);
        fillRect(ctx, enemy.x + 2, enemy.y + 3, enemy.w - 4, 1, '#04110f');
        fillRect(ctx, enemy.x + 2, enemy.y + 6, enemy.w - 4, 1, '#04110f');
      }
    }

    // The shots.
    for (const shot of shots) {
      fillRect(ctx, shot.x - 1, shot.y, 2, 6, PALETTE.tone);
    }

    // The ship.
    fillRect(ctx, ship.x - 7, ship.y, 14, 6, PALETTE.tone);
    fillRect(ctx, ship.x - 3, ship.y + 6, 6, 4, '#c9b400');
    fillRect(ctx, ship.x - 1, ship.y - 3, 2, 3, '#ffffff');

    // The flash when something is hit.
    if (flash > 0) {
      ctx.globalAlpha = Math.min(0.35, flash);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.globalAlpha = 1;
    }

    if (paused) {
      fillRect(ctx, 0, 0, WIDTH, HEIGHT, '#05050acc');
      fillText(ctx, 'PAUSED', WIDTH / 2, HEIGHT / 2 - 8, PALETTE.tone, 12);
    }
  }

  /* --- HUD --- */

  function paintHud() {
    if (scoreEl) scoreEl.textContent = String(score).padStart(4, '0');
    if (highEl) highEl.textContent = String(Math.max(high, score)).padStart(4, '0');
    if (levelEl) levelEl.textContent = String(level);
    if (livesEl) livesEl.textContent = '♥'.repeat(Math.max(0, lives)) || '—';
  }

  /* --- Loop --- */

  function frame(now) {
    if (!running) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    update(dt);
    draw();
    paintHud();
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    paused = false;
    last = 0;
    reset();
    spawnWave();
    startedAt = performance.now();
    if (overlay) overlay.hidden = true;
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    raf = requestAnimationFrame(frame);
  }

  function gameOver() {
    running = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onPointerDown);
    if (score > high) high = score;
    paintHud();
    if (overlay) {
      overlay.hidden = false;
      const ready = overlay.querySelector('.crt__ready');
      if (ready) ready.textContent = `${arcade.overText} — ${score}`;
    }
  }

  if (startButton) startButton.addEventListener('click', start);

  // The cartridge buttons choose which game the cabinet loads.
  const cartButtons = document.querySelectorAll('[data-cart]');
  for (const button of cartButtons) {
    button.addEventListener('click', () => {
      const next = arcade.cartridges.find((item) => item.id === button.dataset.cart);
      if (!next) return;
      cartridge = next;
      for (const other of cartButtons) {
        other.setAttribute('aria-pressed', String(other === button));
      }
      if (running) {
        // Reload the cabinet with the other cartridge.
        running = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerdown', onPointerDown);
        if (overlay) overlay.hidden = false;
        start();
      }
    });
  }
  if (cartButtons[0]) cartButtons[0].setAttribute('aria-pressed', 'true');

  // Draw the idle cabinet so the screen is never blank.
  reset();
  draw();
  paintHud();

  return { start, stop: gameOver };
}
