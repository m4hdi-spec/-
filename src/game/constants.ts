// ============================================================================
// ثابت‌های فیزیک و تنظیمات اصلی بازی دایناسور فراری
// ============================================================================

/** شتاب جاذبه زمین (پیکسل بر مجذور ثانیه) برای فرود طبیعی دایناسور */
export const GRAVITY = 2750;

/** سرعت اولیه پرش اول به سمت بالا (منفی یعنی رو به بالا در مختصات Canvas) */
export const JUMP_VELOCITY = -940;

/** سرعت پرش دوم (دابل‌جامپ) در هوا */
export const DOUBLE_JUMP_VELOCITY = -880;

/** ضریب کاهش سرعت بالا رفتن وقتی بازیکن دکمه پرش را زود رها می‌کند (پرش کوتاه‌تر) */
export const VARIABLE_JUMP_CUT = 0.45;

/** زمان ارفاق (Coyote Time): اگر بازیکن کمی پس از لبه بپرد هم پرش حساب می‌شود */
export const COYOTE_TIME = 0.1;

/** زمان بافر ورودی: اگر کمی قبل از رسیدن به زمین دکمه پرش زده شود، لحظه فرود اجرا می‌شود */
export const JUMP_BUFFER_TIME = 0.12;

/** حداکثر تعداد پرش در هوا (۲ یعنی پرش + دابل‌جامپ) */
export const MAX_JUMPS = 2;

/** حداکثر خون (جان) دایناسور؛ با ۳ بار برخورد به موانع، مرغ او را می‌گیرد */
export const MAX_HP = 3;

/** مدت زمان ضدضربه بودن (ثانیه) پس از هر برخورد تا دو بار پشت سر هم آسیب نبیند */
export const INVULN_DURATION = 1.25;

// --- ابعاد و موقعیت افقی دایناسور ---
export const DINO_STAND_WIDTH = 54;   // عرض دایناسور در حالت ایستاده
export const DINO_STAND_HEIGHT = 72;  // قد دایناسور در حالت ایستاده
export const DINO_DUCK_WIDTH = 74;    // عرض دایناسور در حالت خمیده (برای رد شدن از زیر پرنده)
export const DINO_DUCK_HEIGHT = 38;   // ارتفاع دایناسور در حالت خمیده
export const DINO_X_RATIO = 0.28;     // نسبت فاصله دایناسور از لبه چپ صفحه
export const DINO_MIN_X = 175;        // حداقل فاصله افقی دایناسور از چپ (برای جا شدن مرغ پشت سرش)
export const DINO_MAX_X = 400;        // حداکثر فاصله افقی دایناسور از چپ در صفحه‌های بزرگ

/** مقیاس بزرگ‌نمایی مرغ خشمگین (نصف اندازه قبلی = ۲ برابر اندازه پایه) */
export const CHICKEN_SCALE = 2;

// --- سرعت دویدن و افزایش تدریجی سختی ---
export const BASE_SPEED = 430;        // سرعت شروع بازی (پیکسل بر ثانیه)
export const MAX_SPEED_BONUS = 500;   // حداکثر سرعتی که با گذشت زمان اضافه می‌شود
export const SPEED_RAMP_PER_SEC = 2.9; // میزان افزایش سرعت در هر ثانیه

// --- زمان‌بندی مراحل روز، شب و صخره غول‌پیکر ---
export const NIGHT_TRIGGER_TIME_SEC = 120;      // پس از ۲ دقیقه (۱۲۰ ثانیه)...
export const NIGHT_TRIGGER_SCORE = 2000;        // ...و رسیدن به امتیاز ۲۰۰۰ مرحله شب شروع می‌شود
export const BOULDER_DELAY_AFTER_NIGHT_SEC = 60; // ۱ دقیقه پس از شروع شب، صخره غول‌پیکر می‌آید
export const BOULDER_WARNING_LEAD_SEC = 3.5;    // اخطار و لرزش زمین ۳.۵ ثانیه قبل از آمدن صخره

/** حداقل اندازه صخره غول‌پیکر؛ بلندتر از اوج دابل‌جامپ تا هیچ پرشی از آن رد نشود */
export const MIN_BOULDER_SIZE = 560;

/** ظرفیت استخر ذرات (Particle Pool) برای جلوگیری از کند شدن حافظه */
export const PARTICLE_POOL_SIZE = 160;

/** کلیدهای ذخیره‌سازی رکورد و وضعیت صدا در localStorage مرورگر */
export const STORAGE_KEYS = {
  BEST_SCORE: 'dino_farari_best_score_v1',
  MUTED: 'dino_farari_muted_v1',
} as const;
