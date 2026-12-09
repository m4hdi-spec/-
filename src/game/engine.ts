// ============================================================================
// موتور فیزیک و منطق اصلی بازی دایناسور فراری (جدا از لایه نمایش React)
// این فایل تمام محاسبات حرکت، پرش، برخورد موانع، مراحل شب/صخره و تعقیب مرغ را انجام می‌دهد
// ============================================================================

import {
  BASE_SPEED,
  BOULDER_DELAY_AFTER_NIGHT_SEC,
  BOULDER_WARNING_LEAD_SEC,
  CHICKEN_SCALE,
  COYOTE_TIME,
  DINO_DUCK_HEIGHT,
  DINO_DUCK_WIDTH,
  DINO_MAX_X,
  DINO_MIN_X,
  DINO_STAND_HEIGHT,
  DINO_STAND_WIDTH,
  DINO_X_RATIO,
  DOUBLE_JUMP_VELOCITY,
  GRAVITY,
  INVULN_DURATION,
  JUMP_BUFFER_TIME,
  JUMP_VELOCITY,
  MAX_HP,
  MAX_JUMPS,
  MAX_SPEED_BONUS,
  MIN_BOULDER_SIZE,
  NIGHT_TRIGGER_SCORE,
  NIGHT_TRIGGER_TIME_SEC,
  PARTICLE_POOL_SIZE,
  SPEED_RAMP_PER_SEC,
  VARIABLE_JUMP_CUT,
} from './constants';
import type {
  GameStatus,
  Obstacle,
  ObstacleKind,
  Particle,
  RunStats,
  WorldState,
} from './types';

/** پارامترهای اختیاری برای شروع بازی از زمان یا امتیاز دلخواه (مثلاً در تست‌ها) */
export interface StartOverrides {
  startTime?: number;
  startScore?: number;
  startNightElapsed?: number;
}

/** محاسبه ارتفاع خط زمین بر اساس ارتفاع صفحه نمایش */
export function computeGroundY(viewportHeight: number): number {
  return Math.round(Math.max(320, viewportHeight * 0.78));
}

/** محاسبه موقعیت افقی دایناسور (جلوتر از لبه چپ تا جای تعقیب مرغ خشمگین باشد) */
export function computeDinoX(viewportWidth: number): number {
  return Math.round(
    Math.min(DINO_MAX_X, Math.max(DINO_MIN_X, viewportWidth * DINO_X_RATIO)),
  );
}

/**
 * محاسبه موقعیت هدف مرغ خشمگین پشت سر دایناسور.
 * هر بار که دایناسور جان (HP) از دست می‌دهد، فاصله مرغ کمتر می‌شود و نزدیک‌تر می‌دود.
 */
export function computeChickenTargetX(
  dinoX: number,
  hp: number,
  maxHp: number,
): number {
  const lostHits = Math.max(0, maxHp - hp);
  // با مقیاس ۲ برابر مرغ، نوک آن حدود ۸۴ پیکسل جلوتر از مرکز بدنش است
  // در حالت ۳ جان فاصله ۱۹۰، در ۲ جان ۱۴۸ و در ۱ جان ۱۰۶ پیکسل حفظ می‌شود
  const gap = Math.max(106, 190 - lostHits * 42);
  return Math.max(20, dinoX - gap);
}

/**
 * محاسبه مختصات جهانی نوک مرغ با توجه به زاویه خم شدن سر (peckAngle) و مقیاس بلعیدن.
 * این تابع باعث می‌شود هنگام خوردن دایناسور، بدن کوچک‌شده دقیقاً داخل نوک مرغ بیفتد.
 */
export function computeChickenBeakWorld(
  chickenX: number,
  chickenY: number,
  peckAngle: number,
  gulpScale: number,
): { x: number; y: number } {
  const sx = 32 * CHICKEN_SCALE * gulpScale;
  const sy = -41 * CHICKEN_SCALE * gulpScale;
  const cos = Math.cos(peckAngle);
  const sin = Math.sin(peckAngle);
  return {
    x: chickenX + sx * cos - sy * sin,
    y: chickenY + sx * sin + sy * cos,
  };
}

/** محاسبه حداکثر ارتفاع یک پرش ساده با فرمول فیزیکی h = v^2 / (2g) */
export function computeMaxSingleJumpHeight(): number {
  return (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);
}

/** محاسبه حداکثر ارتفاع ممکن با دابل‌جامپ (پرش اول + پرش دوم در اوج) */
export function computeMaxDoubleJumpHeight(): number {
  return (
    computeMaxSingleJumpHeight() +
    (DOUBLE_JUMP_VELOCITY * DOUBLE_JUMP_VELOCITY) / (2 * GRAVITY)
  );
}

/**
 * محاسبه ارتفاع صخره غول‌پیکر پایانی.
 * ارتفاع آن همیشه از اوج دابل‌جامپ + قد دایناسور بیشتر است تا عبور از روی آن غیرممکن باشد.
 */
export function computeBoulderHeight(viewportHeight: number): number {
  const unreachableMinimum =
    computeMaxDoubleJumpHeight() + DINO_STAND_HEIGHT + 180;
  return Math.round(
    Math.max(MIN_BOULDER_SIZE, unreachableMinimum, viewportHeight * 0.74),
  );
}

/** ساخت استخر ذرات از پیش آماده‌شده (Object Pool) برای جلوگیری از ساخت اشیاء تکراری در حافظه */
function createParticlePool(): Particle[] {
  const pool: Particle[] = new Array(PARTICLE_POOL_SIZE);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    pool[i] = {
      active: false,
      kind: 'dust',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 3,
      alpha: 1,
      life: 0,
      maxLife: 0.4,
      color: '#ffffff',
      gravity: 0,
    };
  }
  return pool;
}

/** ساخت وضعیت اولیه دنیای بازی در شروع برنامه یا هنگام شروع مجدد */
export function createWorld(
  viewportWidth: number,
  viewportHeight: number,
  bestScore: number,
  status: GameStatus = 'title',
  overrides?: StartOverrides,
): WorldState {
  const groundY = computeGroundY(viewportHeight);
  const dinoX = computeDinoX(viewportWidth);
  const startTime = Math.max(0, overrides?.startTime ?? 0);
  const startScore = Math.max(0, overrides?.startScore ?? 0);
  const isNightAlready =
    startTime >= NIGHT_TRIGGER_TIME_SEC && startScore >= NIGHT_TRIGGER_SCORE;
  const startNightElapsed = isNightAlready
    ? Math.max(0, overrides?.startNightElapsed ?? startTime - NIGHT_TRIGGER_TIME_SEC)
    : 0;

  const initialChickenX = computeChickenTargetX(dinoX, MAX_HP, MAX_HP);
  const initialBeak = computeChickenBeakWorld(initialChickenX, groundY, 0, 1);

  return {
    status,
    viewportWidth,
    viewportHeight,
    groundY,
    elapsedTime: startTime,
    nightElapsed: startNightElapsed,
    phase: isNightAlready ? 'night' : 'day',
    nightBlend: isNightAlready ? 1 : 0,
    speed: computeSpeed(startTime),
    distance: 0,
    score: startScore,
    bestScore,
    isNewBest: false,
    lastMilestone: Math.floor(startScore / 500) * 500,
    obstaclesCleared: 0,
    nextObstacleId: 1,
    spawnTimer: 1.0,
    boulderSpawned: false,
    boulderWarningTriggered: false,
    dying: false,
    aftermathTimer: 0,
    deathCause: null,
    hitstopTimer: 0,
    trauma: 0,
    redFlash: 0,
    banner: null,
    dino: {
      x: dinoX,
      y: groundY,
      vy: 0,
      width: DINO_STAND_WIDTH,
      height: DINO_STAND_HEIGHT,
      isGrounded: true,
      isDucking: false,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      jumpHeld: false,
      jumpsUsed: 0,
      maxJumps: MAX_JUMPS,
      hp: MAX_HP,
      maxHp: MAX_HP,
      invulnTimer: 0,
      scaleX: 1,
      scaleY: 1,
      strideDistance: 0,
      lastStepHalfCycle: 0,
      blinkTimer: 2.5,
      squished: false,
      squishProgress: 0,
      eatenProgress: 0,
      hitFlashTimer: 0,
    },
    chicken: {
      x: initialChickenX,
      y: groundY,
      strideDistance: 0,
      eating: false,
      eatTimer: 0,
      eatProgress: 0,
      peckAngle: 0,
      beakX: initialBeak.x,
      beakY: initialBeak.y,
      gulpScale: 1,
    },
    obstacles: [],
    particles: createParticlePool(),
    particleCursor: 0,
    bloodDecals: [],
    soundQueue: [],
  };
}

/** تنظیم مجدد مختصات تمام موجودات و موانع هنگام تغییر اندازه پنجره مرورگر */
export function resizeWorld(
  world: WorldState,
  viewportWidth: number,
  viewportHeight: number,
): void {
  const prevGroundY = world.groundY;
  const nextGroundY = computeGroundY(viewportHeight);
  const dy = nextGroundY - prevGroundY;
  const prevDinoX = world.dino.x;
  const nextDinoX = computeDinoX(viewportWidth);

  world.viewportWidth = viewportWidth;
  world.viewportHeight = viewportHeight;
  world.groundY = nextGroundY;
  world.dino.x = nextDinoX;
  world.dino.y += dy;
  world.chicken.x += nextDinoX - prevDinoX;
  world.chicken.y += dy;

  for (const obs of world.obstacles) {
    obs.y += dy;
    obs.baseY += dy;
    if (obs.kind === 'boulder') {
      const nextSize = computeBoulderHeight(viewportHeight);
      obs.width = nextSize;
      obs.height = nextSize;
      obs.y = nextGroundY - nextSize;
      obs.baseY = obs.y;
    }
  }
  for (const decal of world.bloodDecals) {
    decal.y += dy;
  }
}

/** محاسبه سرعت دویدن دایناسور که با گذشت زمان به تدریج تا سقف مشخصی زیاد می‌شود */
export function computeSpeed(elapsedTime: number): number {
  return BASE_SPEED + Math.min(MAX_SPEED_BONUS, elapsedTime * SPEED_RAMP_PER_SEC);
}

/** فعال‌سازی یک ذره جدید از استخر ذرات به روش چرخشی (Ring Buffer) */
export function spawnParticle(
  world: WorldState,
  opts: Omit<Particle, 'active' | 'life'>,
): void {
  const p = world.particles[world.particleCursor];
  world.particleCursor = (world.particleCursor + 1) % PARTICLE_POOL_SIZE;
  p.active = true;
  p.kind = opts.kind;
  p.x = opts.x;
  p.y = opts.y;
  p.vx = opts.vx;
  p.vy = opts.vy;
  p.radius = opts.radius;
  p.alpha = opts.alpha;
  p.life = 0;
  p.maxLife = opts.maxLife;
  p.color = opts.color;
  p.gravity = opts.gravity;
}

/** تولید گرد و خاک هنگام پرش، فرود و دویدن */
function emitDustBurst(
  world: WorldState,
  x: number,
  y: number,
  count: number,
  spreadVy = -80,
): void {
  const dustColors =
    world.phase === 'night'
      ? ['#64748b', '#94a3b8', '#475569']
      : ['#e6c79c', '#d4a373', '#f5deb3'];
  for (let i = 0; i < count; i++) {
    spawnParticle(world, {
      kind: 'dust',
      x: x + (Math.random() - 0.5) * 26,
      y: y - Math.random() * 6,
      vx: -world.speed * 0.25 + (Math.random() - 0.5) * 140,
      vy: spreadVy * (0.4 + Math.random() * 0.9),
      radius: 3 + Math.random() * 4.5,
      alpha: 0.85,
      maxLife: 0.28 + Math.random() * 0.24,
      color: dustColors[i % dustColors.length],
      gravity: 260,
    });
  }
}

/** تولید جرقه‌های انرژی زیر پای دایناسور هنگام اجرای دابل‌جامپ در هوا */
function emitAirJumpBurst(world: WorldState, x: number, y: number): void {
  const colors = ['#fef08a', '#34d399', '#ffffff'];
  for (let i = 0; i < 8; i++) {
    spawnParticle(world, {
      kind: 'spark',
      x: x + (Math.random() - 0.5) * 32,
      y: y - 4,
      vx: (Math.random() - 0.5) * 190 - world.speed * 0.15,
      vy: 40 + Math.random() * 90,
      radius: 2.8 + Math.random() * 3.5,
      alpha: 0.95,
      maxLife: 0.24 + Math.random() * 0.16,
      color: colors[i % colors.length],
      gravity: 120,
    });
  }
}

/** پخش شدن پرهای مرغ در هوا هنگام ضربه یا حمله نهایی */
function emitFeatherBurst(world: WorldState, x: number, y: number, count: number): void {
  const colors = ['#ffffff', '#fef3c7', '#ef4444', '#fca5a5'];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 110 + Math.random() * 260;
    spawnParticle(world, {
      kind: 'feather',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: -Math.abs(Math.sin(angle) * speed) - 60,
      radius: 3.5 + Math.random() * 4,
      alpha: 1,
      maxLife: 0.45 + Math.random() * 0.35,
      color: colors[i % colors.length],
      gravity: 420,
    });
  }
}

/** پاشیدن شدید خون در هوا و ایجاد لکه‌های ماندگار روی زمین و صخره هنگام له شدن */
function emitBloodSplatter(
  world: WorldState,
  impactX: number,
  impactY: number,
  boulder?: Obstacle,
): void {
  const bloodColors = ['#dc2626', '#b91c1c', '#ef4444', '#991b1b', '#7f1d1d'];
  for (let i = 0; i < 48; i++) {
    const angle = Math.PI * 0.55 + (Math.random() - 0.5) * Math.PI * 1.1;
    const speed = 160 + Math.random() * 520;
    spawnParticle(world, {
      kind: 'blood',
      x: impactX + (Math.random() - 0.5) * 20,
      y: impactY - Math.random() * 24,
      vx: Math.cos(angle) * speed * (Math.random() > 0.25 ? -1 : 0.6),
      vy: -Math.abs(Math.sin(angle) * speed) - 90,
      radius: 3.5 + Math.random() * 7.5,
      alpha: 1,
      maxLife: 0.55 + Math.random() * 0.65,
      color: bloodColors[i % bloodColors.length],
      gravity: 1450,
    });
  }

  // لکه‌های خون روی زمین اطراف دایناسور له شده
  for (let i = 0; i < 10; i++) {
    world.bloodDecals.push({
      x: impactX + (Math.random() - 0.5) * 140,
      y: world.groundY + (Math.random() - 0.3) * 8,
      radiusX: 14 + Math.random() * 28,
      radiusY: 4 + Math.random() * 6,
      color: i % 2 === 0 ? '#991b1b' : '#dc2626',
      onBoulder: false,
      boulderOffsetX: 0,
      boulderOffsetY: 0,
    });
  }

  // لکه‌های خون چسبیده به دیواره جلویی صخره غول‌پیکر
  if (boulder) {
    for (let i = 0; i < 7; i++) {
      world.bloodDecals.push({
        x: boulder.x,
        y: world.groundY,
        radiusX: 8 + Math.random() * 14,
        radiusY: 7 + Math.random() * 13,
        color: i % 2 === 0 ? '#b91c1c' : '#dc2626',
        onBoulder: true,
        boulderOffsetX: boulder.width * 0.12 + Math.random() * 64,
        boulderOffsetY: boulder.height - 26 - Math.random() * 96,
      });
    }
  }
}

/** فرمان پرش از ورودی بازیکن (پشتیبانی از پرش زمینی، بافر و دابل‌جامپ در هوا) */
export function triggerJump(world: WorldState): void {
  if (world.status !== 'playing' || world.dying) return;
  const dino = world.dino;
  dino.jumpHeld = true;

  // اگر روی زمین یا در زمان ارفاق (Coyote Time) باشد، پرش اول در بافر ثبت می‌شود
  if (dino.isGrounded || dino.coyoteTimer > 0) {
    dino.jumpBufferTimer = JUMP_BUFFER_TIME;
    return;
  }

  // اگر در هوا باشد و هنوز دابل‌جامپ استفاده نشده باشد، پرش دوم بلافاصله اجرا می‌شود
  if (dino.jumpsUsed < dino.maxJumps) {
    executeDoubleJump(world);
  } else {
    // در غیر این صورت برای فرودِ قریب‌الوقوع در بافر نگه داشته می‌شود
    dino.jumpBufferTimer = JUMP_BUFFER_TIME;
  }
}

/** رها کردن دکمه پرش؛ اگر دایناسور در حال صعود باشد سرعت بالا رفتن را کم می‌کند (پرش متغیر) */
export function releaseJump(world: WorldState): void {
  world.dino.jumpHeld = false;
  if (world.status !== 'playing' || world.dying) return;
  if (world.dino.vy < 0) {
    world.dino.vy *= VARIABLE_JUMP_CUT;
  }
}

/** تنظیم حالت خمیده (Duck) برای رد شدن از زیر پرنده‌ها و فرود سریع‌تر در هوا */
export function setDucking(world: WorldState, ducking: boolean): void {
  if (world.status !== 'playing' || world.dying) {
    world.dino.isDucking = false;
    return;
  }
  if (ducking && !world.dino.isDucking) {
    world.soundQueue.push('duck');
  }
  world.dino.isDucking = ducking;
  // اگر در هوا دکمه پایین زده شود، دایناسور سریع‌تر به سمت زمین برمی‌گردد
  if (ducking && !world.dino.isGrounded && world.dino.vy < 450) {
    world.dino.vy = Math.max(world.dino.vy, 450);
  }
}

/** اجرای فیزیکی پرش اول */
function executeJump(world: WorldState): void {
  const dino = world.dino;
  dino.vy = JUMP_VELOCITY;
  dino.isGrounded = false;
  dino.isDucking = false;
  dino.coyoteTimer = 0;
  dino.jumpBufferTimer = 0;
  dino.jumpsUsed = 1;
  // کشیدگی عمودی هنگام جهش (Squash & Stretch)
  dino.scaleX = 0.82;
  dino.scaleY = 1.22;
  world.soundQueue.push('jump');
  emitDustBurst(world, dino.x + dino.width * 0.45, world.groundY, 6, -90);
}

/** اجرای فیزیکی پرش دوم (دابل‌جامپ) در هوا */
function executeDoubleJump(world: WorldState): void {
  const dino = world.dino;
  dino.vy = DOUBLE_JUMP_VELOCITY;
  dino.isGrounded = false;
  dino.isDucking = false;
  dino.coyoteTimer = 0;
  dino.jumpBufferTimer = 0;
  dino.jumpsUsed = Math.min(dino.maxJumps, dino.jumpsUsed + 1);
  dino.scaleX = 0.8;
  dino.scaleY = 1.24;
  world.soundQueue.push('double_jump');
  emitAirJumpBurst(world, dino.x + dino.width * 0.5, dino.y);
}

/** محاسبه جعبه برخورد (Hitbox) دایناسور با حاشیه امن برای بازی منصفانه */
export function getDinoHitbox(world: WorldState): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const dino = world.dino;
  const crouching = dino.isDucking && dino.isGrounded;
  const w = crouching ? DINO_DUCK_WIDTH : DINO_STAND_WIDTH;
  const h = crouching ? DINO_DUCK_HEIGHT : DINO_STAND_HEIGHT;
  const insetX = 10;
  const insetY = 8;
  return {
    x: dino.x + insetX,
    y: dino.y - h + insetY,
    width: Math.max(12, w - insetX * 2),
    height: Math.max(12, h - insetY * 2),
  };
}

/** محاسبه جعبه برخورد هر مانع (خار، پرنده یا صخره غول‌پیکر) */
export function getObstacleHitbox(obs: Obstacle): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (obs.kind === 'boulder') {
    return {
      x: obs.x + obs.width * 0.09,
      y: obs.y + 18,
      width: obs.width * 0.82,
      height: obs.height - 20,
    };
  }
  if (obs.kind === 'bird') {
    return {
      x: obs.x + 10,
      y: obs.y + 10,
      width: obs.width - 20,
      height: obs.height - 18,
    };
  }
  return {
    x: obs.x + 7,
    y: obs.y + 8,
    width: obs.width - 14,
    height: obs.height - 10,
  };
}

/** بررسی هم‌پوشانی دو مستطیل هم‌راستا با محورها (الگوریتم تشخیص برخورد AABB) */
export function checkAABBOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** تولید تصادفی موانع عادی (خار تکی، دوتایی، بلند یا پرنده پروازی) در سمت راست صفحه */
function spawnRegularObstacle(world: WorldState): void {
  const spawnX = world.viewportWidth + 60;
  const allowBirds = world.elapsedTime >= 6;
  const roll = Math.random();

  let kind: ObstacleKind = 'spike_single';
  if (allowBirds && roll < 0.35) {
    kind = 'bird';
  } else if (roll < 0.58) {
    kind = 'spike_single';
  } else if (roll < 0.8) {
    kind = 'spike_double';
  } else {
    kind = 'spike_tall';
  }

  let width = 34;
  let height = 54;
  let y = world.groundY - height;

  if (kind === 'spike_double') {
    width = 64;
    height = 52;
    y = world.groundY - height;
  } else if (kind === 'spike_tall') {
    width = 44;
    height = 72;
    y = world.groundY - height;
  } else if (kind === 'bird') {
    width = 58;
    height = 36;
    // پرنده‌ها یا در ارتفاع بالا می‌آیند (برای خم شدن) یا کمی پایین‌تر (برای پرش)
    const highLane = Math.random() < 0.65;
    const clearance = highLane ? 46 + Math.random() * 12 : 16 + Math.random() * 14;
    y = world.groundY - height - clearance;
    world.soundQueue.push('bird_spawn');
  }

  world.obstacles.push({
    id: world.nextObstacleId++,
    kind,
    x: spawnX,
    y,
    width,
    height,
    phaseOffset: Math.random() * Math.PI * 2,
    baseY: y,
    wingTime: 0,
    rotation: 0,
    passed: false,
    colorVariant: Math.floor(Math.random() * 3),
  });
}

/** ظاهر کردن صخره غول‌پیکر و غیرقابل عبور ۱ دقیقه بعد از شروع مرحله شب */
export function spawnGiantBoulder(world: WorldState): Obstacle {
  const size = computeBoulderHeight(world.viewportHeight);
  const boulder: Obstacle = {
    id: world.nextObstacleId++,
    kind: 'boulder',
    x: world.viewportWidth + 80,
    y: world.groundY - size,
    width: size,
    height: size,
    phaseOffset: 0,
    baseY: world.groundY - size,
    wingTime: 0,
    rotation: 0,
    passed: false,
    colorVariant: 0,
  };
  world.obstacles.push(boulder);
  world.boulderSpawned = true;
  return boulder;
}

/** مدیریت برخورد دایناسور با مانع (کاهش جان یا شروع مرگ در ضربه سوم یا برخورد با صخره) */
function handleObstacleHit(world: WorldState, obs: Obstacle): void {
  if (obs.kind === 'boulder') {
    triggerBoulderDeath(world, obs);
    return;
  }

  // اگر هنوز در زمان ضدضربه پس از آسیب قبلی باشد، این برخورد نادیده گرفته می‌شود
  if (world.dino.invulnTimer > 0) return;

  world.dino.hp = Math.max(0, world.dino.hp - 1);
  world.dino.hitFlashTimer = 0.1;
  world.trauma = Math.max(world.trauma, 0.5);
  world.redFlash = Math.max(world.redFlash, 0.42);
  world.hitstopTimer = 0.04;

  if (world.dino.hp > 0) {
    // هنوز جان دارد: ضدضربه فعال می‌شود و مرغ خشمگین یک پله نزدیک‌تر می‌دود
    world.dino.invulnTimer = INVULN_DURATION;
    world.dino.scaleX = 1.24;
    world.dino.scaleY = 0.78;
    world.soundQueue.push('hurt');
    emitDustBurst(
      world,
      world.dino.x + world.dino.width * 0.5,
      world.dino.y - 16,
      10,
      -170,
    );
    emitFeatherBurst(world, world.chicken.x + 28, world.chicken.y - 36, 5);
    return;
  }

  // برخورد سوم (جان صفر شد): مرغ خشمگین به دایناسور می‌رسد و مثل یک دونه می‌خوردش
  triggerChickenEatDeath(world);
}

/** شروع انیمیشن خورده شدن دایناسور با منقار مرغ خشمگین */
function triggerChickenEatDeath(world: WorldState): void {
  world.dying = true;
  world.deathCause = 'chicken';
  world.aftermathTimer = 1.95;
  world.hitstopTimer = 0.06;
  world.trauma = 0.65;
  world.redFlash = 0.5;
  world.dino.y = world.groundY;
  world.dino.vy = 0;
  world.dino.isDucking = false;
  world.dino.eatenProgress = 0;
  world.chicken.eating = true;
  world.chicken.eatTimer = 0;
  world.chicken.eatProgress = 0;
  world.chicken.peckAngle = 0;
  const beak = computeChickenBeakWorld(
    world.chicken.x,
    world.chicken.y,
    0,
    1,
  );
  world.chicken.beakX = beak.x;
  world.chicken.beakY = beak.y;
  world.soundQueue.push('chicken_eat');

  const finalScore = Math.floor(world.score);
  if (finalScore > world.bestScore) {
    world.bestScore = finalScore;
    world.isNewBest = true;
  }

  emitFeatherBurst(world, world.dino.x + 24, world.groundY - 36, 18);
}

/** شروع صحنه له شدن دایناسور زیر صخره غول‌پیکر همراه با پاشیدن خون */
function triggerBoulderDeath(world: WorldState, boulder: Obstacle): void {
  world.dying = true;
  world.deathCause = 'boulder';
  world.dino.hp = 0;
  world.dino.hitFlashTimer = 0.08;
  world.hitstopTimer = 0.07;
  world.trauma = 1.0;
  world.redFlash = 0.85;
  world.dino.squished = true;
  world.dino.squishProgress = 0;
  world.dino.y = world.groundY;
  world.dino.vy = 0;
  world.aftermathTimer = 1.6;
  world.soundQueue.push('boulder_crush');

  const finalScore = Math.floor(world.score);
  if (finalScore > world.bestScore) {
    world.bestScore = finalScore;
    world.isNewBest = true;
  }

  emitBloodSplatter(
    world,
    world.dino.x + world.dino.width * 0.6,
    world.groundY - 12,
    boulder,
  );
}

/** به‌روزرسانی موقعیت و عمر تمام ذرات فعال در هر فریم */
function updateParticles(world: WorldState, dt: number): void {
  for (const p of world.particles) {
    if (!p.active) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = false;
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // برخورد ذرات با زمین و جهش کوچک
    if (p.y >= world.groundY && p.vy > 0) {
      p.y = world.groundY;
      p.vy *= -0.25;
      p.vx *= 0.65;
    }
    p.alpha = Math.max(0, 1 - p.life / p.maxLife);
  }
}

/**
 * گام اصلی شبیه‌سازی دنیای بازی در هر فریم (Fixed/Delta Step).
 * تمام حرکت‌ها، امتیازگیری، ورود به شب، صخره غول‌پیکر، فیزیک پرش، تعقیب مرغ و برخوردها اینجاست.
 */
export function stepWorld(world: WorldState, rawDt: number): void {
  // محدود کردن dt تا در صورت افت فریم، دایناسور از روی موانع تلپورت نشود
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  world.trauma = Math.max(0, world.trauma - dt * 1.45);
  world.redFlash = Math.max(0, world.redFlash - dt * 1.6);

  if (world.banner) {
    world.banner.timer -= dt;
    if (world.banner.timer <= 0) {
      world.banner = null;
    }
  }

  // در صفحه عنوان، دایناسور و مرغ به‌صورت نمایشی می‌دوند
  if (world.status === 'title') {
    const idleSpeed = 135;
    world.distance += idleSpeed * dt;
    world.dino.strideDistance += idleSpeed * dt;
    world.chicken.strideDistance += idleSpeed * dt;
    world.dino.blinkTimer -= dt;
    if (world.dino.blinkTimer < -0.14) {
      world.dino.blinkTimer = 2.4 + Math.random() * 2.2;
    }
    updateParticles(world, dt);
    return;
  }

  if (world.status === 'paused' || world.status === 'gameover') {
    return;
  }

  // مکث لحظه‌ای (Hitstop) برای القای سنگینی ضربه
  if (world.hitstopTimer > 0) {
    world.hitstopTimer = Math.max(0, world.hitstopTimer - dt);
    return;
  }

  // اجرای صحنه پایانی مرگ (له شدن زیر صخره یا خورده شدن با منقار مرغ)
  if (world.dying) {
    updateParticles(world, dt);
    world.dino.hitFlashTimer = Math.max(0, world.dino.hitFlashTimer - dt);

    if (world.dino.squished) {
      world.dino.squishProgress = Math.min(1, world.dino.squishProgress + dt * 10);
      if (world.aftermathTimer > 0.7) {
        world.trauma = Math.max(world.trauma, 0.35);
      }
    }

    if (world.chicken.eating) {
      world.chicken.eatTimer += dt;
      const ep = Math.min(1, world.chicken.eatTimer / 1.65);
      world.chicken.eatProgress = ep;

      // مرغ ۲ برابری به جلو می‌جهد تا هنگام خم شدن (+0.82 رادیان)، نوکش دقیقاً روی دایناسور فرود آید
      const targetX = world.dino.x - 78;
      world.chicken.x += (targetX - world.chicken.x) * Math.min(1, dt * 11);
      world.chicken.y = world.groundY;

      // طراحی ۳ مرحله‌ای حرکت منقار مرغ برای خوردن دانه:
      // ۰.۰۰ تا ۰.۳۶: خم شدن رو به پایین به سمت دایناسور روی زمین
      // ۰.۳۶ تا ۰.۶۸: بالا انداختن سر و قاپیدن دایناسور کوچک‌شده با نوک
      // ۰.۶۸ تا ۱.۰۰: برگشتن سر به حالت صاف و قورت دادن (Gulp)
      if (ep < 0.36) {
        const t = ep / 0.36;
        world.chicken.peckAngle = Math.sin(t * Math.PI * 0.5) * 0.82;
      } else if (ep < 0.68) {
        const t = (ep - 0.36) / 0.32;
        world.chicken.peckAngle = 0.82 + (-0.18 - 0.82) * t;
      } else {
        const t = (ep - 0.68) / 0.32;
        world.chicken.peckAngle = -0.18 * (1 - t);
      }

      if (ep > 0.68 && ep < 0.94) {
        world.chicken.gulpScale =
          1 + Math.sin(((ep - 0.68) / 0.26) * Math.PI) * 0.18;
      } else {
        world.chicken.gulpScale = 1;
      }

      const beak = computeChickenBeakWorld(
        world.chicken.x,
        world.chicken.y,
        world.chicken.peckAngle,
        world.chicken.gulpScale,
      );
      world.chicken.beakX = beak.x;
      world.chicken.beakY = beak.y;

      // دایناسور به اندازه یک دانه کوچک می‌شود و داخل نوک مرغ بالا می‌رود
      world.dino.eatenProgress = Math.max(0, Math.min(1, (ep - 0.08) / 0.64));
    }

    world.aftermathTimer -= dt;
    if (world.aftermathTimer <= 0) {
      world.status = 'gameover';
    }
    return;
  }

  // --- شبیه‌سازی عادی هنگام بازی ---
  world.elapsedTime += dt;
  world.speed = computeSpeed(world.elapsedTime);
  world.distance += world.speed * dt;

  // محاسبه امتیاز بر اساس زمان و سرعت حرکت
  const scoreRate = 18 + (world.speed - BASE_SPEED) * 0.032;
  world.score += scoreRate * dt;

  const roundedScore = Math.floor(world.score);
  if (roundedScore > world.bestScore) {
    world.bestScore = roundedScore;
    world.isNewBest = true;
  }

  // پخش صدای تشویق در هر ۵۰۰ امتیاز
  const milestoneBucket = Math.floor(roundedScore / 500) * 500;
  if (milestoneBucket > 0 && milestoneBucket > world.lastMilestone) {
    world.lastMilestone = milestoneBucket;
    if (world.phase === 'day' || milestoneBucket !== 2000) {
      world.soundQueue.push('milestone');
    }
  }

  // بررسی شرط ورود به مرحله شب: هم ۲ دقیقه گذشته باشد و هم امتیاز >= ۲۰۰۰ باشد
  if (
    world.phase === 'day' &&
    world.elapsedTime >= NIGHT_TRIGGER_TIME_SEC &&
    world.score >= NIGHT_TRIGGER_SCORE
  ) {
    world.phase = 'night';
    world.nightElapsed = 0;
    world.soundQueue.push('night_start');
    world.banner = {
      text: 'مرحله شب فرا رسید!',
      subtext: 'مواظب پرنده‌های شب‌رو و سرعت بیشتر باشید',
      timer: 3.4,
      tone: 'night',
    };
  }

  // تغییر نرم روشنایی آسمان از روز به شب
  if (world.phase === 'night') {
    world.nightElapsed += dt;
    world.nightBlend = Math.min(1, world.nightBlend + dt * 0.42);
  } else {
    world.nightBlend = Math.max(0, world.nightBlend - dt * 0.5);
  }

  // شمارش معکوس تا آمدن صخره غول‌پیکر (۱ دقیقه پس از شروع شب)
  const boulderTimeRemaining =
    BOULDER_DELAY_AFTER_NIGHT_SEC - world.nightElapsed;

  if (
    world.phase === 'night' &&
    !world.boulderWarningTriggered &&
    boulderTimeRemaining <= BOULDER_WARNING_LEAD_SEC
  ) {
    world.boulderWarningTriggered = true;
    world.soundQueue.push('boulder_warning');
    world.banner = {
      text: 'خطر! صخره غول‌پیکر نزدیک می‌شود!',
      subtext: 'لرزش زمین را حس می‌کنید...',
      timer: 3.2,
      tone: 'danger',
    };
  }

  if (
    world.phase === 'night' &&
    world.boulderWarningTriggered &&
    !world.boulderSpawned
  ) {
    world.trauma = Math.max(world.trauma, 0.24);
  }

  if (
    world.phase === 'night' &&
    !world.boulderSpawned &&
    world.nightElapsed >= BOULDER_DELAY_AFTER_NIGHT_SEC
  ) {
    spawnGiantBoulder(world);
  }

  // --- فیزیک دایناسور، ضدضربه، خم شدن و دابل‌جامپ ---
  const dino = world.dino;
  dino.invulnTimer = Math.max(0, dino.invulnTimer - dt);
  dino.hitFlashTimer = Math.max(0, dino.hitFlashTimer - dt);

  const crouching = dino.isDucking && dino.isGrounded;
  dino.width = crouching ? DINO_DUCK_WIDTH : DINO_STAND_WIDTH;
  dino.height = crouching ? DINO_DUCK_HEIGHT : DINO_STAND_HEIGHT;

  if (dino.isGrounded) {
    dino.coyoteTimer = COYOTE_TIME;
    dino.jumpsUsed = 0;
    dino.strideDistance += world.speed * dt;
    const halfCycle = Math.floor(dino.strideDistance / 52);
    if (halfCycle !== dino.lastStepHalfCycle) {
      dino.lastStepHalfCycle = halfCycle;
      world.soundQueue.push('step');
    }
  } else {
    dino.coyoteTimer = Math.max(0, dino.coyoteTimer - dt);
  }

  if (dino.jumpBufferTimer > 0) {
    dino.jumpBufferTimer = Math.max(0, dino.jumpBufferTimer - dt);
    if (dino.coyoteTimer > 0) {
      executeJump(world);
    }
  }

  if (!dino.isGrounded) {
    dino.vy += GRAVITY * dt;
    dino.y += dino.vy * dt;
    if (dino.y >= world.groundY) {
      dino.y = world.groundY;
      dino.vy = 0;
      dino.isGrounded = true;
      dino.jumpsUsed = 0;
      dino.scaleX = 1.22;
      dino.scaleY = 0.78;
      world.soundQueue.push('land');
      emitDustBurst(world, dino.x + dino.width * 0.5, world.groundY, 5, -60);
    }
  }

  // بازگشت نرم کشیدگی بدن دایناسور به حالت عادی
  const damp = 1 - Math.exp(-16 * dt);
  dino.scaleX += (1 - dino.scaleX) * damp;
  dino.scaleY += (1 - dino.scaleY) * damp;

  dino.blinkTimer -= dt;
  if (dino.blinkTimer < -0.14) {
    dino.blinkTimer = 2.2 + Math.random() * 2.5;
  }

  // --- تعقیب مرغ خشمگین پشت سر دایناسور ---
  const chicken = world.chicken;
  chicken.strideDistance += world.speed * 1.15 * dt;
  const targetChickenX = computeChickenTargetX(dino.x, dino.hp, dino.maxHp);
  chicken.x += (targetChickenX - chicken.x) * Math.min(1, dt * 6);
  chicken.y = world.groundY;
  if (Math.random() < 0.22) {
    emitDustBurst(world, chicken.x + 12, world.groundY, 1, -45);
  }

  // --- تولید موانع جدید (متوقف می‌شود وقتی صخره غول‌پیکر در راه است) ---
  const stopRegularSpawns =
    world.phase === 'night' &&
    world.nightElapsed >= BOULDER_DELAY_AFTER_NIGHT_SEC - BOULDER_WARNING_LEAD_SEC;

  if (!stopRegularSpawns) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      spawnRegularObstacle(world);
      const speedFactor = BASE_SPEED / world.speed;
      const minGap = Math.max(0.58, 1.08 * speedFactor);
      const maxGap = Math.max(1.05, 1.85 * speedFactor);
      world.spawnTimer = minGap + Math.random() * (maxGap - minGap);
    }
  }

  // --- حرکت موانع، امتیاز رد کردن و بررسی برخورد با دایناسور ---
  const dinoBox = getDinoHitbox(world);

  for (let i = world.obstacles.length - 1; i >= 0; i--) {
    const obs = world.obstacles[i];
    if (obs.kind === 'boulder') {
      const boulderSpeed = world.speed * 0.92;
      obs.x -= boulderSpeed * dt;
      obs.rotation -= (boulderSpeed * dt) / (obs.width * 0.45);
      world.trauma = Math.max(world.trauma, 0.28);
      if (Math.random() < 0.65) {
        emitDustBurst(world, obs.x + 28, world.groundY, 1, -130);
      }
    } else if (obs.kind === 'bird') {
      const birdSpeed = world.speed * 1.14;
      obs.x -= birdSpeed * dt;
      obs.wingTime += dt * 11;
      obs.y = obs.baseY + Math.sin(world.elapsedTime * 5 + obs.phaseOffset) * 10;
    } else {
      obs.x -= world.speed * dt;
    }

    if (!obs.passed && obs.x + obs.width < dino.x) {
      obs.passed = true;
      world.obstaclesCleared += 1;
      world.score += 15;
    }

    const obsBox = getObstacleHitbox(obs);
    if (checkAABBOverlap(dinoBox, obsBox)) {
      handleObstacleHit(world, obs);
      if (world.dying) break;
    }

    if (obs.x + obs.width < -140) {
      world.obstacles.splice(i, 1);
    }
  }

  updateParticles(world, dt);
}

/** استخراج خلاصه آمار نهایی بازی برای نمایش در پنجره پایان بازی */
export function extractRunStats(world: WorldState): RunStats {
  return {
    score: Math.floor(world.score),
    bestScore: Math.floor(world.bestScore),
    isNewBest: world.isNewBest,
    elapsedTime: world.elapsedTime,
    phase: world.phase,
    deathCause: world.deathCause,
    obstaclesCleared: world.obstaclesCleared,
  };
}
