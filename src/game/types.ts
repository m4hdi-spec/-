// ============================================================================
// تعریف ساختارهای داده و تایپ‌های TypeScript بازی
// ============================================================================

/** وضعیت کلی ماشین حالت بازی: منوی شروع، در حال بازی، توقف یا پایان بازی */
export type GameStatus = 'title' | 'playing' | 'paused' | 'gameover';

/** فاز نوری محیط: روز یا شب */
export type DayNightPhase = 'day' | 'night';

/** علت باخت بازیکن: خورده شدن توسط مرغ خشمگین یا له شدن زیر صخره غول‌پیکر */
export type DeathCause = 'chicken' | 'boulder' | null;

/** رویدادهای صوتی که موتور فیزیک در صف قرار می‌دهد تا موتور صدا پخش کند */
export type SoundEvent =
  | 'jump'
  | 'double_jump'
  | 'land'
  | 'duck'
  | 'step'
  | 'hurt'
  | 'chicken_eat'
  | 'milestone'
  | 'night_start'
  | 'bird_spawn'
  | 'boulder_warning'
  | 'boulder_crush';

/** انواع موانع داخل مسیر: خار تکی، خار دوتایی، خار بلند، پرنده و صخره غول‌پیکر */
export type ObstacleKind =
  | 'spike_single'
  | 'spike_double'
  | 'spike_tall'
  | 'bird'
  | 'boulder';

/** مشخصات یک مانع در صفحه بازی */
export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  /** مختصات عمودی لبه بالایی مانع */
  y: number;
  width: number;
  height: number;
  /** برای حرکت موجی پرنده‌ها و چرخش صخره غول‌پیکر */
  phaseOffset: number;
  baseY: number;
  wingTime: number;
  rotation: number;
  /** آیا دایناسور از این مانع عبور کرده تا امتیاز جایزه بگیرد؟ */
  passed: boolean;
  colorVariant: number;
}

/** مشخصات یک ذره (گرد و خاک، جرقه دابل‌جامپ، قطره خون یا پر مرغ) */
export interface Particle {
  active: boolean;
  kind: 'dust' | 'spark' | 'blood' | 'leaf' | 'feather';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

/** لکه‌های ماندگار خون روی زمین یا روی بدنه صخره پس از له شدن دایناسور */
export interface BloodDecal {
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  color: string;
  onBoulder: boolean;
  boulderOffsetX: number;
  boulderOffsetY: number;
}

/** وضعیت لحظه‌ای دایناسور (موقعیت، سرعت، پرش‌ها، خون و انیمیشن‌ها) */
export interface DinoState {
  x: number;
  /** مختصات عمودی کف پای دایناسور (روی زمین برابر groundY است) */
  y: number;
  vy: number;
  width: number;
  height: number;
  isGrounded: boolean;
  isDucking: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHeld: boolean;
  jumpsUsed: number;
  maxJumps: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  scaleX: number;
  scaleY: number;
  strideDistance: number;
  lastStepHalfCycle: number;
  blinkTimer: number;
  squished: boolean;
  squishProgress: number;
  eatenProgress: number;
  hitFlashTimer: number;
}

/** وضعیت مرغ خشمگینی که پشت سر دایناسور می‌دود و در برخورد سوم او را می‌خورد */
export interface ChickenState {
  x: number;
  y: number;
  strideDistance: number;
  eating: boolean;
  eatTimer: number;
  /** پیشرفت انیمیشن نوک زدن و بلعیدن دایناسور (از ۰ تا ۱) */
  eatProgress: number;
  /** زاویه خم شدن بدن/سر به سمت زمین هنگام نوک زدن با منقار (بر حسب رادیان) */
  peckAngle: number;
  /** مختصات جهانی داخل منقار مرغ در حین قورت دادن دایناسور */
  beakX: number;
  beakY: number;
  /** مقیاس پف کردن شکم مرغ هنگام قورت دادن */
  gulpScale: number;
}

/** خلاصه آمار انتهای یک دور بازی برای نمایش در پنجره پایان بازی */
export interface RunStats {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  elapsedTime: number;
  phase: DayNightPhase;
  deathCause: DeathCause;
  obstaclesCleared: number;
}

/** بنر اعلان روی بوم بازی (مثل شروع مرحله شب یا خطر صخره) */
export interface BannerEvent {
  text: string;
  subtext: string;
  timer: number;
  tone: 'night' | 'danger' | 'milestone';
}

/** وضعیت کامل کل جهان بازی در هر فریم */
export interface WorldState {
  status: GameStatus;
  viewportWidth: number;
  viewportHeight: number;
  groundY: number;
  elapsedTime: number;
  nightElapsed: number;
  phase: DayNightPhase;
  /** مقدار نرم تبدیل روز (۰) به شب (۱) برای تغییر تدریجی رنگ آسمان */
  nightBlend: number;
  speed: number;
  distance: number;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  lastMilestone: number;
  obstaclesCleared: number;
  nextObstacleId: number;
  spawnTimer: number;
  boulderSpawned: boolean;
  boulderWarningTriggered: boolean;
  dying: boolean;
  aftermathTimer: number;
  deathCause: DeathCause;
  hitstopTimer: number;
  trauma: number;
  redFlash: number;
  banner: BannerEvent | null;
  dino: DinoState;
  chicken: ChickenState;
  obstacles: Obstacle[];
  particles: Particle[];
  particleCursor: number;
  bloodDecals: BloodDecal[];
  soundQueue: SoundEvent[];
}
