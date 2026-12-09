import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBoulderHeight,
  computeMaxDoubleJumpHeight,
  computeSpeed,
  createWorld,
  getDinoHitbox,
  releaseJump,
  setDucking,
  spawnGiantBoulder,
  stepWorld,
  triggerJump,
} from './engine';
import {
  BASE_SPEED,
  BOULDER_DELAY_AFTER_NIGHT_SEC,
  MAX_HP,
  NIGHT_TRIGGER_SCORE,
  NIGHT_TRIGGER_TIME_SEC,
} from './constants';

test('dino double-jumps mid-air, cannot triple jump, and resets jumps on landing', () => {
  const world = createWorld(1280, 720, 0, 'playing');
  assert.equal(world.dino.isGrounded, true);
  assert.equal(world.dino.jumpsUsed, 0);

  // First jump
  triggerJump(world);
  stepWorld(world, 0.016);
  assert.equal(world.dino.isGrounded, false);
  assert.equal(world.dino.jumpsUsed, 1);
  assert.ok(world.soundQueue.includes('jump'));

  // Advance until descending, then trigger double jump
  for (let i = 0; i < 18; i++) {
    stepWorld(world, 0.016);
  }
  const yBeforeSecond = world.dino.y;
  triggerJump(world);
  assert.equal(world.dino.jumpsUsed, 2);
  assert.ok(world.soundQueue.includes('double_jump'));
  stepWorld(world, 0.016);
  assert.ok(world.dino.y < yBeforeSecond, 'double jump should propel dino upward again');

  // Third jump in mid-air must NOT add another jump
  const vyBeforeThird = world.dino.vy;
  triggerJump(world);
  assert.equal(world.dino.jumpsUsed, 2);
  assert.equal(world.dino.vy, vyBeforeThird);

  // Simulate until landing
  for (let i = 0; i < 120; i++) {
    stepWorld(world, 0.016);
    if (world.dino.isGrounded) break;
  }
  assert.equal(world.dino.isGrounded, true);
  assert.equal(world.dino.jumpsUsed, 0);
});

test('dino is positioned forward with chasing chicken trailing behind it', () => {
  const world = createWorld(1280, 720, 0, 'playing');
  assert.ok(world.dino.x >= 200, 'dino should be moved forward for chasing room');
  assert.ok(world.chicken.x < world.dino.x, 'angry chicken should chase behind dino');
});

test('variable jump cut reduces upward velocity on early release', () => {
  const world = createWorld(1280, 720, 0, 'playing');
  triggerJump(world);
  stepWorld(world, 0.016);
  const vyBefore = world.dino.vy;
  releaseJump(world);
  assert.ok(world.dino.vy > vyBefore, 'releasing jump early should soften upward velocity');
});

test('ducking lowers hitbox so high flying birds can be dodged', () => {
  const world = createWorld(1280, 720, 0, 'playing');
  const standingBox = getDinoHitbox(world);

  setDucking(world, true);
  stepWorld(world, 0.016);
  const duckingBox = getDinoHitbox(world);

  assert.ok(duckingBox.height < standingBox.height);
  assert.ok(duckingBox.y > standingBox.y);
});

test('3 hits on obstacles deplete HP and let angry chicken catch and eat the dino', () => {
  const world = createWorld(1280, 720, 0, 'playing');
  assert.equal(world.dino.hp, MAX_HP);

  const spawnSpikeAtDino = () => {
    world.obstacles.length = 0;
    world.obstacles.push({
      id: world.nextObstacleId++,
      kind: 'spike_single',
      x: world.dino.x + 12,
      y: world.groundY - 54,
      width: 34,
      height: 54,
      phaseOffset: 0,
      baseY: world.groundY - 54,
      wingTime: 0,
      rotation: 0,
      passed: false,
      colorVariant: 0,
    });
  };

  // Hit 1 -> 2 HP
  spawnSpikeAtDino();
  stepWorld(world, 0.016);
  assert.equal(world.dino.hp, 2);
  assert.equal(world.dying, false);
  assert.ok(world.soundQueue.includes('hurt'));

  // Wait for invulnerability to expire, chicken closes in
  const chickenXFullHp = world.chicken.x;
  for (let i = 0; i < 40; i++) {
    stepWorld(world, 0.05);
  }
  assert.ok(world.chicken.x > chickenXFullHp, 'chicken should surge closer after dino loses HP');

  // Hit 2 -> 1 HP
  spawnSpikeAtDino();
  stepWorld(world, 0.016);
  assert.equal(world.dino.hp, 1);
  assert.equal(world.dying, false);

  for (let i = 0; i < 40; i++) {
    stepWorld(world, 0.05);
  }

  // Hit 3 -> 0 HP -> Angry Chicken eats Dino like a seed!
  spawnSpikeAtDino();
  stepWorld(world, 0.016);
  assert.equal(world.dino.hp, 0);
  assert.equal(world.dying, true);
  assert.equal(world.deathCause, 'chicken');
  assert.equal(world.chicken.eating, true);
  assert.ok(world.soundQueue.includes('chicken_eat'));

  // Advance into peck-down phase and verify chicken bends beak forward onto Dino
  for (let i = 0; i < 8; i++) {
    stepWorld(world, 0.05);
  }
  assert.ok(world.chicken.peckAngle > 0.3, 'chicken should bend beak down to peck dino like a seed');

  // Advance remaining aftermath until gameover
  for (let i = 0; i < 40; i++) {
    stepWorld(world, 0.05);
  }
  assert.equal(world.status, 'gameover');
});

test('speed increases progressively over time', () => {
  const speed0 = computeSpeed(0);
  const speed60 = computeSpeed(60);
  const speed120 = computeSpeed(120);

  assert.equal(speed0, BASE_SPEED);
  assert.ok(speed60 > speed0);
  assert.ok(speed120 > speed60);
});

test('night phase requires BOTH 2 minutes (120s) and 2000 score', () => {
  const w1 = createWorld(1280, 720, 0, 'playing', {
    startTime: 119,
    startScore: 2500,
  });
  stepWorld(w1, 0.016);
  assert.equal(w1.phase, 'day');

  const w2 = createWorld(1280, 720, 0, 'playing', {
    startTime: 125,
    startScore: 1500,
  });
  stepWorld(w2, 0.016);
  assert.equal(w2.phase, 'day');

  const w3 = createWorld(1280, 720, 0, 'playing', {
    startTime: NIGHT_TRIGGER_TIME_SEC - 0.01,
    startScore: NIGHT_TRIGGER_SCORE,
  });
  stepWorld(w3, 0.02);
  assert.equal(w3.phase, 'night');
  assert.ok(w3.soundQueue.includes('night_start'));
});

test('giant boulder spawns 60s after night starts and is taller than max double-jump apex', () => {
  const world = createWorld(1280, 720, 0, 'playing', {
    startTime: NIGHT_TRIGGER_TIME_SEC + BOULDER_DELAY_AFTER_NIGHT_SEC - 0.1,
    startScore: 2500,
    startNightElapsed: BOULDER_DELAY_AFTER_NIGHT_SEC - 0.1,
  });

  stepWorld(world, 0.04);
  stepWorld(world, 0.04);
  stepWorld(world, 0.04);

  assert.equal(world.boulderSpawned, true);
  const boulder = world.obstacles.find((o) => o.kind === 'boulder');
  assert.ok(boulder, 'boulder obstacle should be spawned');

  const maxDoubleApex = computeMaxDoubleJumpHeight();
  const boulderHeight = computeBoulderHeight(720);
  assert.ok(
    boulderHeight > maxDoubleApex + 150,
    `boulder height (${boulderHeight}) must exceed max double-jump height (${maxDoubleApex})`,
  );
});

test('colliding with giant boulder squishes dino, spawns blood splatters, and ends game', () => {
  const world = createWorld(1280, 720, 0, 'playing', {
    startTime: 185,
    startScore: 3400,
    startNightElapsed: 65,
  });
  const boulder = spawnGiantBoulder(world);
  boulder.x = world.dino.x;

  stepWorld(world, 0.016);

  assert.equal(world.dying, true);
  assert.equal(world.deathCause, 'boulder');
  assert.equal(world.dino.squished, true);
  assert.ok(world.soundQueue.includes('boulder_crush'));
  assert.ok(world.bloodDecals.length > 0, 'blood decals should spawn on boulder crush');
  assert.ok(
    world.particles.some((p) => p.active && p.kind === 'blood'),
    'blood particles should be active',
  );

  for (let i = 0; i < 40; i++) {
    stepWorld(world, 0.05);
  }
  assert.equal(world.status, 'gameover');
});
