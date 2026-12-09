// ============================================================================
// کامپوننت ریشه برنامه (App): اتصال حلقه اصلی بازی (60FPS)، بوم Canvas، ورودی کیبورد/لمسی و صدا
// ============================================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { formatClock, GameModals } from './components/GameModals';
import { SoundEngine } from './game/audio';
import { BASE_SPEED, MAX_HP } from './game/constants';
import {
  createWorld,
  extractRunStats,
  releaseJump,
  resizeWorld,
  setDucking,
  stepWorld,
  triggerJump,
  type StartOverrides,
} from './game/engine';
import { renderWorld } from './game/renderer';
import {
  loadBestScore,
  loadMuted,
  saveBestScore,
  saveMuted,
} from './game/storage';
import type {
  DayNightPhase,
  GameStatus,
  RunStats,
  WorldState,
} from './game/types';

/** خواندن پارامترهای اختیاری آدرس URL (برای شروع مستقیم یا تست مراحل شب و صخره) */
function readQueryOverrides(): {
  autostart: boolean;
  overrides?: StartOverrides;
} {
  if (typeof window === 'undefined') return { autostart: false };
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const startTimeRaw = params.get('startTime');
  const startScoreRaw = params.get('startScore');
  const startNightRaw = params.get('startNightElapsed');

  const startTime = startTimeRaw ? Number.parseFloat(startTimeRaw) : undefined;
  const startScore = startScoreRaw ? Number.parseFloat(startScoreRaw) : undefined;
  const startNightElapsed = startNightRaw
    ? Number.parseFloat(startNightRaw)
    : undefined;

  const hasOverrides =
    Number.isFinite(startTime) ||
    Number.isFinite(startScore) ||
    Number.isFinite(startNightElapsed);

  return {
    autostart,
    overrides: hasOverrides
      ? {
          startTime: Number.isFinite(startTime) ? startTime : undefined,
          startScore: Number.isFinite(startScore) ? startScore : undefined,
          startNightElapsed: Number.isFinite(startNightElapsed)
            ? startNightElapsed
            : undefined,
        }
      : undefined,
  };
}

export default function App() {
  // رفرنس‌ها (Ref) برای دسترسی مستقیم بدون ایجاد رندر اضافه در React
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<WorldState | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  // رفرنس اعداد HUD که ۶۰ بار در ثانیه مستقیم آپدیت می‌شوند
  const scoreHudRef = useRef<HTMLSpanElement | null>(null);
  const bestHudRef = useRef<HTMLSpanElement | null>(null);
  const timeHudRef = useRef<HTMLSpanElement | null>(null);
  const speedHudRef = useRef<HTMLSpanElement | null>(null);

  const [initialConfig] = useState(() => readQueryOverrides());
  const [status, setStatus] = useState<GameStatus>(
    initialConfig.autostart ? 'playing' : 'title',
  );
  const [phase, setPhase] = useState<DayNightPhase>('day');
  const [hp, setHp] = useState<number>(MAX_HP);
  const [bestScore, setBestScore] = useState<number>(() => loadBestScore());
  const [muted, setMuted] = useState<boolean>(() => loadMuted());
  const [runStats, setRunStats] = useState<RunStats | null>(null);

  // همگام‌سازی صفت data-state روی body با وضعیت فعلی بازی
  useEffect(() => {
    document.body.dataset.state = status;
  }, [status]);

  // ساخت موتور صدا فقط یک بار
  if (!soundRef.current) {
    soundRef.current = new SoundEngine(muted);
  }

  /** به‌روزرسانی مستقیم متن امتیاز، رکورد، زمان و سرعت در نوار HUD */
  const syncHudRefs = useCallback((world: WorldState) => {
    if (scoreHudRef.current) {
      scoreHudRef.current.textContent = String(Math.floor(world.score));
    }
    if (bestHudRef.current) {
      bestHudRef.current.textContent = String(Math.floor(world.bestScore));
    }
    if (timeHudRef.current) {
      timeHudRef.current.textContent = formatClock(world.elapsedTime);
    }
    if (speedHudRef.current) {
      speedHudRef.current.textContent = `${(world.speed / BASE_SPEED).toFixed(1)}x`;
    }
  }, []);

  /** شروع یک دست جدید بازی و ریست کردن تمام وضعیت‌ها و جان دایناسور */
  const startFreshRun = useCallback(
    (useUrlOverrides = false) => {
      const container = containerRef.current;
      const w = container?.clientWidth || window.innerWidth || 1280;
      const h = container?.clientHeight || window.innerHeight || 720;
      const storedBest = Math.max(loadBestScore(), bestScore);

      const newWorld = createWorld(
        w,
        h,
        storedBest,
        'playing',
        useUrlOverrides ? initialConfig.overrides : undefined,
      );
      worldRef.current = newWorld;
      setRunStats(null);
      setPhase(newWorld.phase);
      setHp(newWorld.dino.hp);
      setStatus('playing');
      document.body.dataset.state = 'playing';

      soundRef.current?.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      canvasRef.current?.focus();
      syncHudRefs(newWorld);
    },
    [bestScore, initialConfig.overrides, syncHudRefs],
  );

  /** جابه‌جایی بین حالت در حال بازی و توقف موقت (Pause) */
  const handleTogglePause = useCallback(() => {
    const world = worldRef.current;
    if (!world || world.dying) return;
    if (world.status === 'playing') {
      world.status = 'paused';
      setStatus('paused');
    } else if (world.status === 'paused') {
      world.status = 'playing';
      setStatus('playing');
      canvasRef.current?.focus();
    }
  }, []);

  /** بازگشت به صفحه عنوان اصلی */
  const handleBackToTitle = useCallback(() => {
    const container = containerRef.current;
    const w = container?.clientWidth || window.innerWidth || 1280;
    const h = container?.clientHeight || window.innerHeight || 720;
    const storedBest = Math.max(loadBestScore(), bestScore);
    const titleWorld = createWorld(w, h, storedBest, 'title');
    worldRef.current = titleWorld;
    setPhase('day');
    setHp(MAX_HP);
    setRunStats(null);
    setStatus('title');
  }, [bestScore]);

  /** قطع یا وصل کردن صدای بازی و ذخیره در localStorage */
  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      saveMuted(next);
      soundRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // راه‌اندازی Canvas و حلقه انیمیشن با requestAnimationFrame
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    /** تنظیم وضوح بوم با توجه به Device Pixel Ratio صفحه برای گرافیک تیز */
    const updateCanvasResolution = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (worldRef.current) {
        resizeWorld(worldRef.current, width, height);
      }
    };

    const initialW = container.clientWidth || window.innerWidth;
    const initialH = container.clientHeight || window.innerHeight;
    const storedBest = loadBestScore();
    const initialWorld = createWorld(
      initialW,
      initialH,
      storedBest,
      initialConfig.autostart ? 'playing' : 'title',
      initialConfig.autostart ? initialConfig.overrides : undefined,
    );
    worldRef.current = initialWorld;
    setPhase(initialWorld.phase);
    syncHudRefs(initialWorld);
    updateCanvasResolution();

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasResolution();
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let prevPhase: DayNightPhase = initialWorld.phase;
    let prevStatus: GameStatus = initialWorld.status;
    let prevHp: number = initialWorld.dino.hp;
    let lastSavedBest = storedBest;

    /** حلقه اصلی اجرای فیزیک، رسم صحنه، پخش صداها و همگام‌سازی وضعیت با React */
    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;

      const world = worldRef.current;
      if (world) {
        const wasActive =
          world.status === 'playing' ||
          world.status === 'title' ||
          world.dying;
        stepWorld(world, rawDt);
        const statusChanged = world.status !== prevStatus;
        // فقط وقتی بازی فعال است یا وضعیت تازه تغییر کرده بوم را دوباره رسم می‌کنیم
        if (wasActive || statusChanged) {
          renderWorld(ctx, world);
        }

        if (world.soundQueue.length > 0) {
          soundRef.current?.playEvents(world.soundQueue);
        }

        if (world.status === 'playing') {
          syncHudRefs(world);
        }

        if (world.dino.hp !== prevHp) {
          prevHp = world.dino.hp;
          setHp(world.dino.hp);
        }

        if (world.bestScore > lastSavedBest) {
          lastSavedBest = Math.floor(world.bestScore);
          saveBestScore(lastSavedBest);
          setBestScore(lastSavedBest);
        }

        if (world.phase !== prevPhase) {
          prevPhase = world.phase;
          setPhase(world.phase);
        }

        if (world.status !== prevStatus) {
          prevStatus = world.status;
          if (world.status === 'gameover') {
            const stats = extractRunStats(world);
            if (stats.bestScore > lastSavedBest) {
              lastSavedBest = stats.bestScore;
              saveBestScore(lastSavedBest);
              setBestScore(lastSavedBest);
            }
            setRunStats(stats);
          }
          setStatus(world.status);
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [initialConfig, syncHudRefs]);

  // مدیریت کامل ورودی کیبورد (پرش، دابل‌جامپ، خم شدن، توقف، صدا و ریست کلیدها هنگام خروج فوکوس)
  useEffect(() => {
    const keysDown = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      const world = worldRef.current;
      if (!world) return;

      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (world.status === 'playing' || world.status === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (world.status === 'title') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          startFreshRun(false);
        }
        return;
      }

      if (world.status === 'gameover') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          startFreshRun(false);
        }
        return;
      }

      if (world.status !== 'playing') return;

      // جلوگیری از تکرار خودکار کلید هنگام نگه داشتن (e.repeat) تا دابل‌جامپ ناخواسته فعال نشود
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!keysDown.has(e.code)) {
          keysDown.add(e.code);
          soundRef.current?.unlock();
          triggerJump(world);
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        if (!keysDown.has(e.code)) {
          keysDown.add(e.code);
          soundRef.current?.unlock();
          setDucking(world, true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
      const world = worldRef.current;
      if (!world) return;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        releaseJump(world);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (!keysDown.has('ArrowDown') && !keysDown.has('KeyS')) {
          setDucking(world, false);
        }
      }
    };

    /** پاک‌سازی وضعیت کلیدهای فشرده در صورت تغییر تب یا خارج شدن پنجره از فوکوس */
    const clearInputs = () => {
      keysDown.clear();
      if (worldRef.current) {
        releaseJump(worldRef.current);
        setDucking(worldRef.current, false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
    };
  }, [handleToggleMute, handleTogglePause, startFreshRun]);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {/* بوم اصلی گرافیکی بازی */}
      <div ref={containerRef} className="h-full w-full">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          tabIndex={0}
          onPointerDown={(e) => {
            const world = worldRef.current;
            if (!world || world.status !== 'playing') return;
            e.preventDefault();
            soundRef.current?.unlock();
            triggerJump(world);
          }}
          onPointerUp={() => {
            if (worldRef.current) releaseJump(worldRef.current);
          }}
          className="block h-full w-full cursor-pointer outline-none"
        />
      </div>

      {/* لایه نمایش امتیاز، خون و دکمه‌های لمسی */}
      <GameHUD
        visible={status === 'playing'}
        muted={muted}
        phase={phase}
        hp={hp}
        maxHp={MAX_HP}
        scoreRef={scoreHudRef}
        bestRef={bestHudRef}
        timeRef={timeHudRef}
        speedRef={speedHudRef}
        onToggleMute={handleToggleMute}
        onPause={handleTogglePause}
        onJumpPress={() => {
          if (worldRef.current) {
            soundRef.current?.unlock();
            triggerJump(worldRef.current);
          }
        }}
        onJumpRelease={() => {
          if (worldRef.current) releaseJump(worldRef.current);
        }}
        onDuckPress={() => {
          if (worldRef.current) {
            soundRef.current?.unlock();
            setDucking(worldRef.current, true);
          }
        }}
        onDuckRelease={() => {
          if (worldRef.current) setDucking(worldRef.current, false);
        }}
      />

      {/* صفحات عنوان، توقف و پایان بازی */}
      <GameModals
        status={status}
        bestScore={bestScore}
        runStats={runStats}
        onStart={() => startFreshRun(false)}
        onResume={handleTogglePause}
        onRestart={() => startFreshRun(false)}
        onBackToTitle={handleBackToTitle}
      />
    </main>
  );
}
