// ============================================================================
// کامپوننت نمایش اطلاعات حین بازی (HUD)
// شامل نوار قلب‌های جان (۳ جان)، امتیاز لحظه‌ای، رکورد، زمان، دکمه‌های صدا/توقف و کنترل لمسی موبایل
// ============================================================================

import React from 'react';
import type { DayNightPhase } from '../game/types';

interface GameHUDProps {
  visible: boolean;
  muted: boolean;
  phase: DayNightPhase;
  hp: number;
  maxHp: number;
  /** رفرنس‌های مستقیم DOM برای به‌روزرسانی ۶۰ فریم بدون رندر مجدد کل کامپوننت React */
  scoreRef: React.RefObject<HTMLSpanElement | null>;
  bestRef: React.RefObject<HTMLSpanElement | null>;
  timeRef: React.RefObject<HTMLSpanElement | null>;
  speedRef: React.RefObject<HTMLSpanElement | null>;
  onToggleMute: () => void;
  onPause: () => void;
  onJumpPress: () => void;
  onJumpRelease: () => void;
  onDuckPress: () => void;
  onDuckRelease: () => void;
}

export function GameHUD({
  visible,
  muted,
  phase,
  hp,
  maxHp,
  scoreRef,
  bestRef,
  timeRef,
  speedRef,
  onToggleMute,
  onPause,
  onJumpPress,
  onJumpRelease,
  onDuckPress,
  onDuckRelease,
}: GameHUDProps) {
  if (!visible) return null;

  const isNight = phase === 'night';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6"
      aria-label="اطلاعات بازی"
    >
      {/* ردیف بالای صفحه: پنل آمار (سمت راست) و دکمه‌های کنترلی (سمت چپ) */}
      <div className="flex items-start justify-between gap-4">
        {/* پنل جان، امتیاز، رکورد، زمان و مرحله فعلی (تغییر رنگ خودکار در شب و روز) */}
        <div
          className="pointer-events-auto flex flex-wrap items-center gap-4 rounded-xl px-4 py-2.5 shadow-lg sm:gap-5"
          style={{
            backgroundColor: isNight
              ? 'rgba(15, 23, 42, 0.86)'
              : 'rgba(255, 251, 235, 0.92)',
            border: isNight
              ? '1px solid rgba(148, 163, 184, 0.25)'
              : '1px solid rgba(217, 119, 6, 0.25)',
            color: isNight ? '#f8fafc' : '#1c1917',
          }}
        >
          {/* نمایش ۳ قلب جان (خون) دایناسور */}
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold opacity-70">خون</span>
            <div
              data-testid="hud-hp"
              aria-label={`خون باقیمانده ${hp} از ${maxHp}`}
              className="mt-0.5 flex items-center gap-1"
            >
              {Array.from({ length: maxHp }, (_, idx) => {
                const filled = idx < hp;
                return (
                  <svg
                    key={idx}
                    viewBox="0 0 24 24"
                    className="h-5 w-5 sm:h-6 sm:w-6"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                      fill={
                        filled
                          ? '#ef4444'
                          : isNight
                            ? 'rgba(148, 163, 184, 0.2)'
                            : 'rgba(120, 53, 15, 0.14)'
                      }
                      stroke={
                        filled
                          ? '#991b1b'
                          : isNight
                            ? 'rgba(148, 163, 184, 0.45)'
                            : 'rgba(120, 53, 15, 0.35)'
                      }
                      strokeWidth="1.8"
                    />
                  </svg>
                );
              })}
            </div>
          </div>

          <div
            className="h-8 w-px opacity-20"
            style={{ backgroundColor: isNight ? '#cbd5e1' : '#78350f' }}
            aria-hidden="true"
          />

          {/* امتیاز فعلی */}
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold opacity-70">امتیاز</span>
            <span
              ref={scoreRef}
              data-testid="hud-score"
              className="font-num text-2xl font-extrabold leading-none tracking-tight sm:text-3xl"
            >
              0
            </span>
          </div>

          <div
            className="h-8 w-px opacity-20"
            style={{ backgroundColor: isNight ? '#cbd5e1' : '#78350f' }}
            aria-hidden="true"
          />

          {/* بالاترین امتیاز ثبت‌شده */}
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold opacity-70">رکورد</span>
            <span
              ref={bestRef}
              data-testid="hud-best"
              className="font-num text-lg font-bold leading-none sm:text-xl"
            >
              0
            </span>
          </div>

          <div
            className="h-8 w-px opacity-20"
            style={{ backgroundColor: isNight ? '#cbd5e1' : '#78350f' }}
            aria-hidden="true"
          />

          {/* تایمر زمان سپری‌شده */}
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold opacity-70">زمان</span>
            <span
              ref={timeRef}
              data-testid="hud-time"
              className="font-num text-lg font-bold leading-none sm:text-xl"
            >
              00:00
            </span>
          </div>

          <div
            className="hidden h-8 w-px opacity-20 sm:block"
            style={{ backgroundColor: isNight ? '#cbd5e1' : '#78350f' }}
            aria-hidden="true"
          />

          {/* نمایش مرحله روز/شب و ضریب سرعت */}
          <div className="hidden items-center gap-2 text-xs font-bold sm:flex">
            <span data-testid="hud-phase">
              {isNight ? 'مرحله شب' : 'مرحله روز'}
            </span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span ref={speedRef} className="font-num opacity-80">
              1.0x
            </span>
          </div>
        </div>

        {/* دکمه‌های قطع/وصل صدا (M) و توقف موقت بازی (P) */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'فعال کردن صدا' : 'بی‌صدا کردن'}
            title={muted ? 'فعال کردن صدا (M)' : 'بی‌صدا (M)'}
            className="flex h-11 w-11 items-center justify-center rounded-xl shadow-md transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400"
            style={{
              backgroundColor: isNight
                ? 'rgba(15, 23, 42, 0.88)'
                : 'rgba(255, 251, 235, 0.92)',
              border: isNight
                ? '1px solid rgba(148, 163, 184, 0.28)'
                : '1px solid rgba(217, 119, 6, 0.25)',
              color: isNight ? '#f8fafc' : '#1c1917',
            }}
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="توقف بازی"
            title="توقف بازی (P)"
            className="flex h-11 w-11 items-center justify-center rounded-xl shadow-md transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400"
            style={{
              backgroundColor: isNight
                ? 'rgba(15, 23, 42, 0.88)'
                : 'rgba(255, 251, 235, 0.92)',
              border: isNight
                ? '1px solid rgba(148, 163, 184, 0.28)'
                : '1px solid rgba(217, 119, 6, 0.25)',
              color: isNight ? '#f8fafc' : '#1c1917',
            }}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1.2" />
              <rect x="14" y="5" width="4" height="14" rx="1.2" />
            </svg>
          </button>
        </div>
      </div>

      {/* دکمه‌های لمسی پایین صفحه مخصوص گوشی و تبلت */}
      <div className="flex items-end justify-between md:hidden">
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={(e) => {
            e.preventDefault();
            onJumpPress();
          }}
          onPointerUp={onJumpRelease}
          onPointerCancel={onJumpRelease}
          className="pointer-events-auto min-h-[52px] min-w-[96px] rounded-xl px-5 py-3 text-base font-bold text-white shadow-lg active:scale-95"
          style={{
            backgroundColor: 'rgba(16, 185, 129, 0.92)',
            border: '2px solid rgba(255, 255, 255, 0.35)',
          }}
        >
          پرش
        </button>

        <button
          type="button"
          tabIndex={-1}
          onPointerDown={(e) => {
            e.preventDefault();
            onDuckPress();
          }}
          onPointerUp={onDuckRelease}
          onPointerCancel={onDuckRelease}
          onPointerLeave={onDuckRelease}
          className="pointer-events-auto min-h-[52px] min-w-[96px] rounded-xl px-5 py-3 text-base font-bold text-white shadow-lg active:scale-95"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.92)',
            border: '2px solid rgba(255, 255, 255, 0.35)',
          }}
        >
          خم شدن
        </button>
      </div>
    </div>
  );
}
