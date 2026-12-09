// ============================================================================
// کامپوننت پنجره‌ها و صفحات وضعیت بازی (صفحه عنوان، توقف موقت و پایان بازی)
// ============================================================================

import type { GameStatus, RunStats } from '../game/types';

interface GameModalsProps {
  status: GameStatus;
  bestScore: number;
  runStats: RunStats | null;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

/** تبدیل ثانیه به فرمت ساعت دیجیتالی MM:SS (مثلاً ۰۲:۰۵) */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function GameModals({
  status,
  bestScore,
  runStats,
  onStart,
  onResume,
  onRestart,
  onBackToTitle,
}: GameModalsProps) {
  // هنگام بازی فعال، هیچ پنجره مزاحمی روی صفحه نمایش داده نمی‌شود
  if (status === 'playing') return null;

  // ۱. صفحه شروع (Title Screen): عنوان و دکمه شروع در بخش بالای آسمان تا دایناسور در پایین دیده شود
  if (status === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-8 sm:py-12">
        <div className="pointer-events-auto mt-2 flex max-w-lg flex-col items-center text-center sm:mt-4">
          {/* نشان وکتور دایناسور و کاکتوس */}
          <div className="mb-3 flex items-center justify-center">
            <svg
              viewBox="0 0 120 84"
              className="h-20 w-28 drop-shadow-md sm:h-24 sm:w-32"
              aria-hidden="true"
            >
              <ellipse cx="60" cy="76" rx="34" ry="6" fill="rgba(15,23,42,0.22)" />
              <path d="M36 46 L14 38 L34 60 Z" fill="#059669" stroke="#064e3b" strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M40 28 L31 32 L40 36 Z" fill="#f97316" />
              <path d="M38 38 L29 42 L38 46 Z" fill="#f97316" />
              <rect x="38" y="34" width="32" height="32" rx="12" fill="#10b981" stroke="#064e3b" strokeWidth="2.5" />
              <ellipse cx="62" cy="50" rx="7" ry="11" fill="#fde68a" />
              <rect x="48" y="10" width="38" height="28" rx="10" fill="#10b981" stroke="#064e3b" strokeWidth="2.5" />
              <circle cx="72" cy="21" r="5" fill="#ffffff" />
              <circle cx="74" cy="21" r="2.5" fill="#0f172a" />
              <path d="M68 30 L82 29" stroke="#064e3b" strokeWidth="2.2" strokeLinecap="round" />
              <rect x="44" y="62" width="10" height="13" rx="4" fill="#047857" stroke="#064e3b" strokeWidth="2" />
              <rect x="57" y="60" width="10" height="15" rx="4" fill="#10b981" stroke="#064e3b" strokeWidth="2" />
              <rect x="94" y="42" width="11" height="28" rx="5" fill="#15803d" stroke="#052e16" strokeWidth="2" />
              <circle cx="99.5" cy="41" r="4.5" fill="#f43f5e" />
            </svg>
          </div>

          <h1
            className="hud-text-shadow text-4xl font-black tracking-tight text-white sm:text-6xl"
            style={{ textWrap: 'balance' }}
          >
            دایناسور فراری
          </h1>

          <p className="hud-text-shadow mt-2 text-sm font-semibold text-amber-50 sm:text-base">
            با دابل‌جامپ از روی خارها بپرید و نگذارید مرغ خشمگین به شما برسد
          </p>

          {bestScore > 0 && (
            <div className="hud-text-shadow mt-3 flex items-center gap-2 text-sm font-bold text-amber-100">
              <span>بالاترین امتیاز ذخیره شده:</span>
              <span className="font-num text-base font-extrabold text-amber-300">
                {bestScore}
              </span>
            </div>
          )}

          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="mt-6 min-h-[48px] min-w-[190px] cursor-pointer rounded-xl px-8 py-3.5 text-lg font-extrabold text-white shadow-xl transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            style={{
              backgroundColor: '#059669',
              border: '2px solid #a7f3d0',
              boxShadow: '0 10px 25px rgba(6, 78, 59, 0.45)',
            }}
          >
            شروع بازی
          </button>
        </div>

        {/* راهنمای یک‌خطی کلیدهای کنترل در پایین صفحه */}
        <p className="hud-text-shadow text-center text-xs font-semibold text-white/95 sm:text-sm">
          Space / ↑ پرش و دابل‌جامپ · ↓ خم شدن · P توقف · M صدا
        </p>
      </div>
    );
  }

  // ۲. پنجره توقف موقت بازی (Pause)
  if (status === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
          className="w-full max-w-sm rounded-2xl p-6 text-center shadow-2xl"
          style={{
            backgroundColor: '#0f172a',
            border: '1px solid rgba(148, 163, 184, 0.28)',
            color: '#f8fafc',
          }}
        >
          <h2 id="pause-title" className="text-2xl font-extrabold">
            توقف بازی
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            برای ادامه مسیر آماده‌اید؟
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={onResume}
              className="min-h-[46px] w-full cursor-pointer rounded-xl bg-emerald-600 px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-emerald-300"
            >
              ادامه بازی
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] w-full cursor-pointer rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-bold text-slate-100 transition-colors hover:bg-slate-700"
            >
              شروع مجدد
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="min-h-[44px] w-full cursor-pointer rounded-xl px-5 py-2 text-sm font-semibold text-slate-300 transition-colors hover:text-white"
            >
              بازگشت به صفحه اصلی
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ۳. پنجره پایان بازی (Game Over): متن متناسب با علت باخت (صخره یا خورده شدن توسط مرغ)
  const isBoulderDeath = runStats?.deathCause === 'boulder';
  const isChickenDeath = runStats?.deathCause === 'chicken';
  const headline = isBoulderDeath
    ? 'له شدی زیر صخره غول‌پیکر!'
    : isChickenDeath
      ? 'مرغ خشمگین مثل دونه خوردت!'
      : 'پایان مسیر!';

  const subline = isBoulderDeath
    ? 'آن سنگ غول‌پیکر از هر پرشی بلندتر بود و دایناسور را کامل له کرد.'
    : isChickenDeath
      ? 'پس از ۳ برخورد با موانع، مرغ خشمگین به دایناسور رسید و قورتش داد!'
      : runStats?.isNewBest
        ? 'تبریک! رکورد جدیدی در بازی ثبت کردید.'
        : 'دوباره تلاش کنید و رکورد بالاتری بزنید.';

  return (
    <div
      className={`fixed inset-0 z-30 flex items-center justify-center p-4 ${
        isBoulderDeath || isChickenDeath
          ? 'bg-slate-950/20 sm:items-start sm:pt-16'
          : 'bg-slate-950/45'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gameover-title"
        className="w-full max-w-md rounded-2xl p-6 text-center shadow-2xl sm:p-7"
        style={{
          backgroundColor: isBoulderDeath ? '#1c0f13' : '#0f172a',
          border: isBoulderDeath
            ? '1px solid rgba(248, 113, 113, 0.45)'
            : '1px solid rgba(148, 163, 184, 0.28)',
          color: '#f8fafc',
        }}
      >
        <h2
          id="gameover-title"
          className={`text-2xl font-black sm:text-3xl ${
            isBoulderDeath ? 'text-red-400' : 'text-white'
          }`}
        >
          {headline}
        </h2>
        <p className="mt-2 text-sm text-slate-300">{subline}</p>

        {/* نمایش خلاصه ۳ آمار کلیدی در پایان بازی */}
        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-900/80 p-3">
            <div className="text-[11px] font-semibold text-slate-400">
              امتیاز نهایی
            </div>
            <div
              data-testid="final-score"
              className="font-num mt-1 text-xl font-extrabold text-white"
            >
              {runStats?.score ?? 0}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/80 p-3">
            <div className="text-[11px] font-semibold text-slate-400">
              بهترین رکورد
            </div>
            <div
              data-testid="final-best"
              className="font-num mt-1 text-xl font-extrabold text-amber-400"
            >
              {runStats?.bestScore ?? bestScore}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/80 p-3">
            <div className="text-[11px] font-semibold text-slate-400">
              زمان بقا
            </div>
            <div
              data-testid="final-time"
              className="font-num mt-1 text-xl font-extrabold text-emerald-400"
            >
              {formatClock(runStats?.elapsedTime ?? 0)}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2 text-xs font-semibold text-slate-400">
          <span>
            مرحله: {runStats?.phase === 'night' ? 'شب' : 'روز'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            موانع رد شده: <span className="font-num">{runStats?.obstaclesCleared ?? 0}</span>
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="min-h-[48px] w-full cursor-pointer rounded-xl px-6 py-3 text-base font-extrabold text-white shadow-lg transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-white"
            style={{
              backgroundColor: isBoulderDeath ? '#dc2626' : '#059669',
            }}
          >
            بازی دوباره
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="min-h-[42px] w-full cursor-pointer rounded-xl px-5 py-2 text-sm font-semibold text-slate-300 transition-colors hover:text-white"
          >
            بازگشت به صفحه اصلی
          </button>
        </div>
      </div>
    </div>
  );
}
